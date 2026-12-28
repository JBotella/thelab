import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { clamp, snap } from '@/core/math';
import {
  curve,
  outlineArea,
  signedArea,
  span,
  turnedVolume,
  type Corner,
  type Outline,
  type Point2,
} from '@/core/outline';
import { isTyping } from '@/game/input/isTyping';
import { getPart } from '@/entities/registry';
import {
  holeOutline,
  MAX_BULGE,
  MAX_HOLES,
  MAX_POINTS,
  MIN_SIZE,
  outlineBounds,
  sketchFlaw,
  sketchOf,
  type Sketch,
  type SketchHole,
  type SketchKind,
} from '@/entities/sketch';
import type { EntityRecord } from '@/entities/types';
import { useEditorStore } from '@/state/editorStore';
import { closeSketch, finishSketch } from '@/state/sketch';
import { useWorldStore } from '@/state/worldStore';
import { Icon } from './icons';
import { NumberField } from './NumberField';
import { PRESETS, presetAt } from './sketchPresets';

/** Cuadros de la hoja, a lo ancho y a lo alto. */
const [COLUMNS, ROWS] = [32, 22];
/** m por cuadro. */
const STEPS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.25, 0.5];

/** Cuadros a la izquierda del cero: en el torno solo se dibuja a un lado del eje. */
const LEFT: Readonly<Record<SketchKind, number>> = { profile: COLUMNS / 2, turned: 6 };

interface Drawing extends Sketch {
  /** Hasta que se cierra, solo es una línea. */
  readonly closed: boolean;
}

type Handle = { readonly kind: 'point' | 'hole' | 'side'; readonly index: number };
type Mode = 'outline' | 'bend' | 'hole';

const EMPTY: Drawing = { corners: [], holes: [], hub: false, closed: false };
const MODES: readonly (readonly [Mode, string])[] = [
  ['outline', 'Contorno'],
  ['bend', 'Curvar'],
  ['hole', 'Agujero'],
];
const HINTS: Readonly<Record<Mode, string>> = {
  outline:
    'Arrastra los puntos, o los pequeños para añadir más. Con el botón derecho se quitan. Mayús afina.',
  bend: 'Arrastra el punto de un lado para curvarlo. Con el botón derecho vuelve a ser recto.',
  hole: 'Pulsa donde va el agujero y arrastra para darle tamaño. Con el botón derecho se quita.',
};

const replaceAt = <T,>(list: readonly T[], index: number, item: T) =>
  list.map((old, i) => (i === index ? item : old));
const removeAt = <T,>(list: readonly T[], index: number) => list.filter((_, i) => i !== index);

const measure = (meters: number) =>
  meters < 1
    ? `${(meters * 100).toLocaleString('es', { maximumFractionDigits: 1 })} cm`
    : `${meters.toLocaleString('es', { maximumFractionDigits: 2 })} m`;

const pathOf = (outline: Outline, closed = true) =>
  outline.map(([x, z], i) => `${i ? 'L' : 'M'}${x} ${z}`).join('') + (closed ? 'Z' : '');

/** El cuadro más pequeño en el que cabe el dibujo con sitio alrededor. */
const stepFor = (sketch: Sketch) => {
  const { size } = outlineBounds(curve(sketch.corners));
  return (
    STEPS.find((step) => size[0] <= step * (COLUMNS - 8) && size[1] <= step * (ROWS - 4)) ??
    STEPS.at(-1)!
  );
};

const lengthOf = (path: Outline) =>
  path.slice(1).reduce((sum, point, i) => sum + span(path[i]!, point), 0);

/** m de grosor hasta los que una pieza nueva se dibuja en cuadros de medio centímetro. */
const SMALL = 0.05;

function Sheet({ type, old }: { type: string; old: EntityRecord | null }) {
  const { sketch, params } = getPart(type);
  const kind = sketch!;
  const usual = params.find(({ key }) => key === 'height')!.default;
  const makesMould = type !== `custom.${kind}`;
  const [drawing, setDrawing] = useState<Drawing>(() =>
    old ? { ...sketchOf(old.params, kind), closed: true } : EMPTY,
  );
  const [past, setPast] = useState<readonly Drawing[]>([]);
  const [step, setStep] = useState(() => (old ? stepFor(drawing) : usual < SMALL ? 0.005 : 0.05));
  const [mode, setMode] = useState<Mode>('outline');
  const [height, setHeight] = useState(old?.params.height ?? (kind === 'profile' ? usual : 0.1));
  const [chosen, setChosen] = useState<Handle | null>(null);
  const [pointer, setPointer] = useState<Point2 | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ handle: Handle; sizing: boolean } | null>(null);

  const { corners, holes, hub, closed } = drawing;
  const outline = corners.map(({ at }) => at);
  const left = LEFT[kind];
  const flaw = closed ? sketchFlaw(drawing, kind) : 'Cierra el contorno pulsando el primer punto.';
  const remember = () => setPast((all) => [...all.slice(-49), drawing]);
  const change = (next: Partial<Drawing>) => {
    remember();
    setDrawing({ ...drawing, ...next });
  };
  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    setPast(past.slice(0, -1));
    setDrawing(last);
    setChosen(null);
  };
  const remove = (handle: Handle | null) => {
    if (!handle) return;
    if (handle.kind === 'hole') {
      change({ holes: removeAt(holes, handle.index), hub: Boolean(hub) && handle.index > 0 });
    } else if (!closed || corners.length > 3) {
      change({ corners: removeAt(corners, handle.index) });
    }
    setChosen(null);
  };
  const finish = () => {
    if (flaw) return;
    // El alto de una pieza torneada ya está en el dibujo.
    const extra = kind === 'profile' ? { height } : { height: size[1] };
    finishSketch({ corners, holes, hub }, extra);
  };

  // Mientras se dibuja, las teclas son de la hoja: no mueven la cámara ni borran piezas.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event)) return;
      event.stopPropagation();
      const ctrl = event.ctrlKey || event.metaKey;
      if (event.code === 'Escape') closeSketch();
      else if (event.code === 'Delete' || event.code === 'Backspace') remove(chosen);
      else if (ctrl && event.code === 'KeyZ') undo();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  });

  /** Dónde señala el ratón. Con Mayús, entre los cruces de la cuadrícula. */
  const locate = (event: PointerEvent): Point2 => {
    const box = svg.current!.getBoundingClientRect();
    const grid = event.shiftKey ? step / 10 : step;
    const at = (value: number, start: number, length: number, count: number, before: number) => {
      const squares = ((value - start) / length) * count - before;
      return Number(
        clamp(snap(squares * step, grid), -before * step, (count - before) * step).toFixed(5),
      );
    };
    const x = at(event.clientX, box.left, box.width, COLUMNS, left);
    return [
      kind === 'turned' ? Math.max(0, x) : x,
      at(event.clientY, box.top, box.height, ROWS, ROWS / 2),
    ];
  };

  const grab = (event: PointerEvent, handle: Handle) => {
    event.stopPropagation();
    if (event.button === 2) return remove(handle);
    if (event.button !== 0) return;
    if (!closed) {
      if (handle.kind === 'point' && handle.index === 0 && outline.length > 2) {
        change({ closed: true });
        setPointer(null);
      }
      return;
    }
    remember();
    setChosen(handle);
    drag.current = { handle, sizing: false };
    svg.current!.setPointerCapture(event.pointerId);
  };

  /** Un punto nuevo a mitad de un lado, que se puede arrastrar ya; o el lado, para curvarlo. */
  const split = (event: PointerEvent, index: number, middle: Point2) => {
    event.stopPropagation();
    const corner = corners[index]!;
    if (mode === 'bend') {
      if (event.button === 2)
        change({ corners: replaceAt(corners, index, { ...corner, bulge: 0 }) });
      if (event.button !== 0) return;
      remember();
      drag.current = { handle: { kind: 'side', index }, sizing: false };
      svg.current!.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0 || corners.length >= MAX_POINTS) return;
    // Medio arco se separa de su cuerda menos que el entero.
    const bulge = Math.tan(Math.atan(2 * (corner.bulge ?? 0)) / 2) / 2;
    change({
      corners: corners.toSpliced(index, 1, { ...corner, bulge }, { at: middle, bulge }),
    });
    const handle: Handle = { kind: 'point', index: index + 1 };
    setChosen(handle);
    drag.current = { handle, sizing: false };
    svg.current!.setPointerCapture(event.pointerId);
  };

  const press = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const point = locate(event);
    if (!closed) {
      const repeated = outline.some((old) => span(old, point) < 1e-6);
      if (corners.length < MAX_POINTS && !repeated)
        change({ corners: [...corners, { at: point }] });
      return;
    }
    if (mode !== 'hole' || holes.length >= MAX_HOLES) return setChosen(null);
    change({ holes: [...holes, { center: point, radius: step }] });
    const handle: Handle = { kind: 'hole', index: holes.length };
    setChosen(handle);
    drag.current = { handle, sizing: true };
    svg.current!.setPointerCapture(event.pointerId);
  };

  const move = (event: PointerEvent) => {
    const point = locate(event);
    if (!closed) setPointer(point);
    if (!drag.current) return;
    const { handle, sizing } = drag.current;
    const { kind: kindOf, index } = handle;
    if (kindOf === 'point') {
      const moved = { ...corners[index]!, at: point };
      setDrawing({ ...drawing, corners: replaceAt(corners, index, moved) });
      return;
    }
    if (kindOf === 'side') {
      const [a, b] = [outline[index]!, outline[(index + 1) % outline.length]!];
      const length = span(a, b);
      // Cuánto se aparta el ratón de la recta, hacia fuera del contorno.
      const away = ((point[0] - a[0]) * (b[1] - a[1]) - (point[1] - a[1]) * (b[0] - a[0])) / length;
      const bulge = clamp(snap(away, step / 2) / length, -MAX_BULGE, MAX_BULGE);
      setDrawing({ ...drawing, corners: replaceAt(corners, index, { ...corners[index]!, bulge }) });
      return;
    }
    const hole = holes[index];
    if (!hole) return;
    const radius = Math.max(snap(span(hole.center, point), step / 2), step / 2);
    const changed = sizing ? { ...hole, radius } : { ...hole, center: point };
    setDrawing({ ...drawing, holes: replaceAt(holes, index, changed) });
  };

  const unit = step / 10;
  const sides = outline.flatMap((a, i) => {
    const b = outline[i + 1] ?? (closed ? outline[0] : undefined);
    if (!b) return [];
    const path = curve([{ at: a, bulge: corners[i]!.bulge ?? 0 }, { at: b }]);
    const [one, other] = [
      path[Math.floor((path.length - 1) / 2)]!,
      path[Math.ceil((path.length - 1) / 2)]!,
    ];
    const middle: Point2 = [(one[0] + other[0]) / 2, (one[1] + other[1]) / 2];
    return [{ index: i, a, b, middle, length: lengthOf(path) }];
  });
  const shape = closed ? curve(corners) : outline;
  const loose =
    !closed && pointer && outline.length > 0 ? { a: outline.at(-1)!, b: pointer } : null;
  const picked = chosen?.kind === 'point' ? corners[chosen.index] : undefined;
  const pickedHole = chosen?.kind === 'hole' ? holes[chosen.index] : undefined;
  const { size } = outlineBounds(shape.length ? shape : [[0, 0]]);
  const swap = (changed: Corner) => change({ corners: replaceAt(corners, chosen!.index, changed) });
  const resize = (changed: SketchHole) =>
    change({ holes: replaceAt(holes, chosen!.index, changed) });
  const volume =
    kind === 'turned' ? turnedVolume(shape) : outlineArea(shape, holes.map(holeOutline)) * height;
  const label = (a: Point2, b: Point2, key: string | number, middle?: Point2, real?: number) => {
    const length = span(a, b);
    if (length < step * 1.5) return null;
    const [x, z] = middle ?? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // Por fuera del contorno; sin cerrar aún, hacia arriba o a la derecha.
    const [nx, nz] = [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
    const isOut = closed ? signedArea(outline) > 0 : nz < -0.01 || (nz <= 0.01 && nx > 0);
    const side = isOut ? 1 : -1;
    // Un número es más ancho que alto.
    const gap = side * unit * (6 + 12 * Math.abs(nx));
    return (
      <text
        key={key}
        className="sketch__length"
        x={x + nx * gap}
        y={z + nz * gap + unit * 2}
        fontSize={unit * 6}
      >
        {measure(real ?? length)}
      </text>
    );
  };

  return (
    <div className="settings__backdrop">
      <section className="panel sketch" role="dialog" aria-label="Dibujar una pieza">
        <header className="sketch__bar">
          <h2>{makesMould ? 'Molde' : kind === 'turned' ? 'Torno' : 'Perfil'}</h2>
          {MODES.filter(([id]) => kind === 'profile' || id !== 'hole').map(([id, name]) => (
            <button
              key={id}
              type="button"
              className="tool"
              aria-pressed={mode === id}
              disabled={id !== 'outline' && !closed}
              onClick={() => setMode(id)}
            >
              {name}
            </button>
          ))}
          <button type="button" className="tool" disabled={past.length === 0} onClick={undo}>
            <Icon name="undo" />
            Deshacer
          </button>
          <button
            type="button"
            className="tool"
            disabled={corners.length === 0}
            onClick={() => {
              change(EMPTY);
              setMode('outline');
              setChosen(null);
            }}
          >
            Borrar todo
          </button>
          <label className="sketch__step">
            Cuadrícula
            <select value={step} onChange={(event) => setStep(Number(event.target.value))}>
              {STEPS.map((size) => (
                <option key={size} value={size}>
                  {measure(size)}
                </option>
              ))}
            </select>
          </label>
        </header>
        <div className="sketch__presets">
          <span>Empezar con</span>
          {PRESETS[kind].map((preset) => (
            <button
              key={preset.name}
              type="button"
              className="tool"
              onClick={() => {
                change({ hub: false, ...presetAt(preset, step), closed: true });
                setChosen(null);
              }}
            >
              {preset.name}
            </button>
          ))}
        </div>
        <svg
          ref={svg}
          className="sketch__sheet"
          viewBox={`${-left * step} ${(-ROWS / 2) * step} ${COLUMNS * step} ${ROWS * step}`}
          onPointerDown={press}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onPointerLeave={() => setPointer(null)}
          onContextMenu={(event) => event.preventDefault()}
        >
          {Array.from({ length: COLUMNS + 1 }, (_, i) => i - left).map((i) => (
            <line
              key={`x${i}`}
              className={i % 5 ? 'sketch__grid' : 'sketch__grid sketch__grid--bold'}
              x1={i * step}
              x2={i * step}
              y1={(-ROWS / 2) * step}
              y2={(ROWS / 2) * step}
            />
          ))}
          {Array.from({ length: ROWS + 1 }, (_, i) => i - ROWS / 2).map((i) => (
            <line
              key={`z${i}`}
              className={i % 5 ? 'sketch__grid' : 'sketch__grid sketch__grid--bold'}
              y1={i * step}
              y2={i * step}
              x1={-left * step}
              x2={(COLUMNS - left) * step}
            />
          ))}
          {kind === 'turned' && (
            <>
              <line className="sketch__axis" y1={(-ROWS / 2) * step} y2={(ROWS / 2) * step} />
              <path
                className="sketch__outline sketch__outline--loose"
                d={pathOf(
                  shape.map(([x, z]): Point2 => [-x, z]),
                  closed,
                )}
              />
            </>
          )}
          <path
            className={`sketch__outline ${closed ? 'sketch__outline--closed' : ''} ${closed && flaw ? 'sketch__outline--flawed' : ''}`}
            d={
              pathOf(shape, closed) +
              (closed ? holes.map((h) => pathOf(holeOutline(h))).join('') : '')
            }
          />
          {loose && (
            <path
              className="sketch__outline sketch__outline--loose"
              d={pathOf([loose.a, loose.b], false)}
            />
          )}
          {sides.map(({ index, a, b, middle, length }) => label(a, b, index, middle, length))}
          {loose && label(loose.a, loose.b, 'loose')}
          {closed &&
            holes.map((hole, index) => (
              <g key={`h${index}`}>
                <circle
                  className="sketch__hole"
                  data-hub={hub && index === 0}
                  aria-pressed={chosen?.kind === 'hole' && chosen.index === index}
                  cx={hole.center[0]}
                  cy={hole.center[1]}
                  r={hole.radius}
                  onPointerDown={(event) => grab(event, { kind: 'hole', index })}
                />
                <text
                  className="sketch__length"
                  x={hole.center[0]}
                  y={hole.center[1] + unit * 2}
                  fontSize={unit * 6}
                >
                  {hub && index === 0 ? 'eje ' : '⌀ '}
                  {measure(hole.radius * 2)}
                </text>
              </g>
            ))}
          {closed &&
            mode !== 'hole' &&
            sides
              .filter(({ length }) => length > step * 1.5)
              .map(({ index, middle }) => (
                <circle
                  key={`m${index}`}
                  className={`sketch__middle ${mode === 'bend' ? 'sketch__middle--bend' : ''}`}
                  cx={middle[0]}
                  cy={middle[1]}
                  r={unit * (mode === 'bend' ? 3 : 2)}
                  onPointerDown={(event) => split(event, index, middle)}
                >
                  <title>
                    {mode === 'bend'
                      ? 'Arrástralo para curvar el lado'
                      : 'Arrástralo para añadir un punto'}
                  </title>
                </circle>
              ))}
          {(mode === 'outline' || !closed) &&
            outline.map(([x, z], index) => (
              <circle
                key={`p${index}`}
                className={`sketch__point ${!closed && index === 0 && outline.length > 2 ? 'sketch__point--close' : ''}`}
                aria-pressed={chosen?.kind === 'point' && chosen.index === index}
                cx={x}
                cy={z}
                r={unit * 3}
                onPointerDown={(event) => grab(event, { kind: 'point', index })}
              />
            ))}
          {!closed && pointer && (
            <circle className="sketch__cursor" cx={pointer[0]} cy={pointer[1]} r={unit * 1.5} />
          )}
        </svg>
        <div className="sketch__hint">
          <p aria-live="polite">
            {!closed
              ? outline.length === 0
                ? kind === 'turned'
                  ? 'Dibuja media silueta a la derecha del eje, o empieza con una forma ya hecha: dará una vuelta entera.'
                  : 'Pulsa en la hoja para poner la primera esquina, o empieza con una forma ya hecha.'
                : outline.length < 3
                  ? 'Sigue poniendo esquinas.'
                  : 'Pulsa el primer punto, en naranja, para cerrar el contorno.'
              : (flaw ?? HINTS[mode])}
          </p>
          {!flaw && (
            <span className="sketch__size">
              {measure(size[0])} × {measure(size[1])},{' '}
              {(volume * 1000).toLocaleString('es', {
                maximumSignificantDigits: 3,
              })}{' '}
              L
            </span>
          )}
        </div>
        <footer className="sketch__bar sketch__fields">
          {kind === 'profile' && (
            <NumberField
              label="Grosor"
              unit="m"
              min={MIN_SIZE}
              max={20}
              value={height}
              onCommit={(value) => setHeight(clamp(value, MIN_SIZE, 20))}
            />
          )}
          {picked &&
            (['X', 'Y'] as const).map((axis, i) => (
              <NumberField
                key={axis}
                label={axis}
                unit="m"
                // En la hoja, hacia arriba es positivo.
                value={i ? -picked.at[1] : picked.at[0]}
                onCommit={(value) =>
                  swap({ ...picked, at: i ? [picked.at[0], -value] : [value, picked.at[1]] })
                }
              />
            ))}
          {picked && (
            <NumberField
              label="Redondeo"
              unit="m"
              min={0}
              value={picked.round ?? 0}
              onCommit={(value) => swap({ ...picked, round: Math.max(0, value) })}
            />
          )}
          {pickedHole && (
            <>
              <NumberField
                label="Diámetro"
                unit="m"
                min={0.002}
                value={pickedHole.radius * 2}
                onCommit={(value) => resize({ ...pickedHole, radius: Math.max(value, 0.002) / 2 })}
              />
              <button
                type="button"
                className="tool"
                aria-pressed={Boolean(hub) && chosen!.index === 0}
                title="La pieza se montará en ejes y motores por este agujero"
                onClick={() => {
                  const { index } = chosen!;
                  const isHub = hub && index === 0;
                  change({ holes: [pickedHole, ...removeAt(holes, index)], hub: !isHub });
                  setChosen({ kind: 'hole', index: 0 });
                }}
              >
                Es para un eje
              </button>
            </>
          )}
          <button type="button" className="tool sketch__cancel" onClick={closeSketch}>
            Cancelar
          </button>
          <button
            type="button"
            className="tool tool--accent"
            disabled={flaw !== null}
            onClick={finish}
          >
            {old ? 'Aplicar' : makesMould ? 'Hacer el molde' : 'Hacer la pieza'}
          </button>
        </footer>
      </section>
    </div>
  );
}

/** Hoja en la que se dibuja el contorno de una pieza a medida. */
export function SketchPad() {
  const sketching = useEditorStore((state) => state.sketching);
  const old = useWorldStore(({ world }) =>
    sketching?.id ? world.entities[sketching.id] : undefined,
  );
  if (!sketching) return null;
  return <Sheet key={sketching.id ?? sketching.type} type={sketching.type} old={old ?? null} />;
}
