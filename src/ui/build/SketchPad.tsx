import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { clamp, snap } from '@/core/math';
import { outlineArea, span, type Outline, type Point2 } from '@/core/outline';
import { isTyping } from '@/game/input/isTyping';
import {
  holeOutline,
  MAX_HOLES,
  MAX_POINTS,
  MIN_SIZE,
  sketchBounds,
  sketchFlaw,
  sketchOf,
  type Sketch,
} from '@/entities/sketch';
import type { EntityRecord } from '@/entities/types';
import { useEditorStore } from '@/state/editorStore';
import { closeSketch, finishSketch } from '@/state/sketch';
import { useWorldStore } from '@/state/worldStore';
import { Icon } from './icons';
import { NumberField } from './NumberField';

/** Cuadros de la hoja, a lo ancho y a lo alto. */
const [COLUMNS, ROWS] = [32, 22];
/** m por cuadro. */
const STEPS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.25, 0.5];

const circle = (sides: number, radius: number): Outline =>
  Array.from({ length: sides }, (_, i) => {
    // Con un lado abajo, para que apoye.
    const angle = Math.PI / 2 + ((i + 0.5) / sides) * 2 * Math.PI;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });

/** Contornos para empezar, en cuadros. */
const PRESETS: readonly { name: string; outline: Outline }[] = [
  {
    name: 'Rectángulo',
    outline: [
      [-8, -4],
      [8, -4],
      [8, 4],
      [-8, 4],
    ],
  },
  {
    name: 'Triángulo',
    outline: [
      [-8, 6],
      [0, -6],
      [8, 6],
    ],
  },
  {
    name: 'L',
    outline: [
      [-7, -7],
      [-3, -7],
      [-3, 3],
      [7, 3],
      [7, 7],
      [-7, 7],
    ],
  },
  {
    name: 'T',
    outline: [
      [-8, -7],
      [8, -7],
      [8, -3],
      [2, -3],
      [2, 7],
      [-2, 7],
      [-2, -3],
      [-8, -3],
    ],
  },
  {
    name: 'U',
    outline: [
      [-8, -7],
      [-4, -7],
      [-4, 3],
      [4, 3],
      [4, -7],
      [8, -7],
      [8, 7],
      [-8, 7],
    ],
  },
  { name: 'Hexágono', outline: circle(6, 8) },
  { name: 'Disco', outline: circle(32, 8) },
];

interface Drawing extends Sketch {
  /** Hasta que se cierra, solo es una línea. */
  readonly closed: boolean;
}

type Handle = { readonly kind: 'point' | 'hole'; readonly index: number };
type Mode = 'outline' | 'hole';

const EMPTY: Drawing = { outline: [], holes: [], closed: false };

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
  const { size } = sketchBounds(sketch);
  return (
    STEPS.find((step) => size[0] <= step * (COLUMNS - 6) && size[1] <= step * (ROWS - 4)) ??
    STEPS.at(-1)!
  );
};

function Sheet({ old }: { old: EntityRecord | null }) {
  const [drawing, setDrawing] = useState<Drawing>(() =>
    old ? { ...sketchOf(old.params), closed: true } : EMPTY,
  );
  const [past, setPast] = useState<readonly Drawing[]>([]);
  const [step, setStep] = useState(() => (old ? stepFor(drawing) : 0.05));
  const [mode, setMode] = useState<Mode>('outline');
  const [height, setHeight] = useState(old?.params.height ?? 0.1);
  const [chosen, setChosen] = useState<Handle | null>(null);
  const [pointer, setPointer] = useState<Point2 | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ handle: Handle; sizing: boolean } | null>(null);

  const { outline, holes, closed } = drawing;
  const flaw = closed ? sketchFlaw(drawing) : 'Cierra el contorno pulsando el primer punto.';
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
    if (handle.kind === 'hole') change({ holes: removeAt(holes, handle.index) });
    else if (!closed || outline.length > 3) change({ outline: removeAt(outline, handle.index) });
    setChosen(null);
  };
  const finish = () => {
    if (!flaw) finishSketch({ outline, holes }, height);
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
    const at = (value: number, start: number, length: number, count: number) => {
      const meters = ((value - start) / length - 0.5) * count * step;
      const limit = (count / 2) * step;
      return Number(clamp(snap(meters, grid), -limit, limit).toFixed(5));
    };
    return [
      at(event.clientX, box.left, box.width, COLUMNS),
      at(event.clientY, box.top, box.height, ROWS),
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

  /** Un punto nuevo a mitad de un lado, que se puede arrastrar ya. */
  const split = (event: PointerEvent, index: number, middle: Point2) => {
    event.stopPropagation();
    if (event.button !== 0 || outline.length >= MAX_POINTS) return;
    change({ outline: outline.toSpliced(index + 1, 0, middle) });
    const handle: Handle = { kind: 'point', index: index + 1 };
    setChosen(handle);
    drag.current = { handle, sizing: false };
    svg.current!.setPointerCapture(event.pointerId);
  };

  const press = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const point = locate(event);
    if (!closed) {
      if (outline.length < MAX_POINTS) change({ outline: [...outline, point] });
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
    const { kind, index } = handle;
    if (kind === 'point') {
      setDrawing({ ...drawing, outline: replaceAt(outline, index, point) });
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
    return b ? [{ index: i, a, b }] : [];
  });
  const loose =
    !closed && pointer && outline.length > 0 ? { a: outline.at(-1)!, b: pointer } : null;
  const picked = chosen?.kind === 'point' ? outline[chosen.index] : undefined;
  const pickedHole = chosen?.kind === 'hole' ? holes[chosen.index] : undefined;
  const { size } = sketchBounds(outline.length ? drawing : { outline: [[0, 0]], holes: [] });
  const label = (a: Point2, b: Point2, key: string | number) => {
    const length = span(a, b);
    if (length < step * 1.5) return null;
    // Hacia arriba de la línea, o a su derecha.
    const [nx, nz] = [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
    const side = nz < -0.01 || (nz <= 0.01 && nx > 0) ? 1 : -1;
    // Un número es más ancho que alto.
    const gap = side * unit * (6 + 12 * Math.abs(nx));
    return (
      <text
        key={key}
        className="sketch__length"
        x={(a[0] + b[0]) / 2 + nx * gap}
        y={(a[1] + b[1]) / 2 + nz * gap + unit * 2}
        fontSize={unit * 6}
      >
        {measure(length)}
      </text>
    );
  };

  return (
    <div className="settings__backdrop">
      <section className="panel sketch" role="dialog" aria-label="Dibujar una pieza">
        <header className="sketch__bar">
          <h2>{old ? 'Cambia el dibujo' : 'Dibuja tu pieza'}</h2>
          {(
            [
              ['outline', 'Contorno'],
              ['hole', 'Agujero'],
            ] as const
          ).map(([id, name]) => (
            <button
              key={id}
              type="button"
              className="tool"
              aria-pressed={mode === id}
              disabled={id === 'hole' && !closed}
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
            disabled={outline.length === 0}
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
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              className="tool"
              onClick={() => {
                change({
                  outline: preset.outline.map(([x, z]): Point2 => [x * step, z * step]),
                  holes: [],
                  closed: true,
                });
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
          viewBox={`${(-COLUMNS / 2) * step} ${(-ROWS / 2) * step} ${COLUMNS * step} ${ROWS * step}`}
          onPointerDown={press}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onPointerLeave={() => setPointer(null)}
          onContextMenu={(event) => event.preventDefault()}
        >
          {Array.from({ length: COLUMNS + 1 }, (_, i) => i - COLUMNS / 2).map((i) => (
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
              x1={(-COLUMNS / 2) * step}
              x2={(COLUMNS / 2) * step}
            />
          ))}
          <path
            className={`sketch__outline ${closed ? 'sketch__outline--closed' : ''} ${closed && flaw ? 'sketch__outline--flawed' : ''}`}
            d={
              pathOf(outline, closed) +
              (closed ? holes.map((h) => pathOf(holeOutline(h))).join('') : '')
            }
          />
          {loose && (
            <path
              className="sketch__outline sketch__outline--loose"
              d={pathOf([loose.a, loose.b], false)}
            />
          )}
          {sides.map(({ index, a, b }) => label(a, b, index))}
          {loose && label(loose.a, loose.b, 'loose')}
          {closed &&
            holes.map((hole, index) => (
              <g key={`h${index}`}>
                <circle
                  className="sketch__hole"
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
                  ⌀ {measure(hole.radius * 2)}
                </text>
              </g>
            ))}
          {closed &&
            mode === 'outline' &&
            outline.length < MAX_POINTS &&
            sides
              .filter(({ a, b }) => span(a, b) > step * 1.5)
              .map(({ index, a, b }) => {
                const middle: Point2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
                return (
                  <circle
                    key={`m${index}`}
                    className="sketch__middle"
                    cx={middle[0]}
                    cy={middle[1]}
                    r={unit * 2}
                    onPointerDown={(event) => split(event, index, middle)}
                  >
                    <title>Arrástralo para añadir un punto</title>
                  </circle>
                );
              })}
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
                ? 'Pulsa en la hoja para poner la primera esquina, o empieza con una forma ya hecha.'
                : outline.length < 3
                  ? 'Sigue poniendo esquinas.'
                  : 'Pulsa el primer punto, en naranja, para cerrar el contorno.'
              : (flaw ??
                (mode === 'hole'
                  ? 'Pulsa donde va el agujero y arrastra para darle tamaño. Con el botón derecho se quita.'
                  : 'Arrastra los puntos, o los pequeños para añadir más. Con el botón derecho se quitan. Mayús afina.'))}
          </p>
          {!flaw && (
            <span className="sketch__size">
              {measure(size[0])} × {measure(size[1])},{' '}
              {(outlineArea(outline, holes.map(holeOutline)) * height * 1000).toLocaleString('es', {
                maximumSignificantDigits: 3,
              })}{' '}
              L
            </span>
          )}
        </div>
        <footer className="sketch__bar sketch__fields">
          <NumberField
            label="Grosor"
            unit="m"
            min={MIN_SIZE}
            max={20}
            value={height}
            onCommit={(value) => setHeight(clamp(value, MIN_SIZE, 20))}
          />
          {picked &&
            (['X', 'Y'] as const).map((axis, i) => (
              <NumberField
                key={axis}
                label={axis}
                unit="m"
                // En la hoja, hacia arriba es positivo.
                value={i ? -picked[1] : picked[0]}
                onCommit={(value) =>
                  change({
                    outline: replaceAt(
                      outline,
                      chosen!.index,
                      i ? [picked[0], -value] : [value, picked[1]],
                    ),
                  })
                }
              />
            ))}
          {pickedHole && (
            <NumberField
              label="Diámetro"
              unit="m"
              min={0.002}
              value={pickedHole.radius * 2}
              onCommit={(value) =>
                change({
                  holes: replaceAt(holes, chosen!.index, {
                    ...pickedHole,
                    radius: Math.max(value, 0.002) / 2,
                  }),
                })
              }
            />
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
            {old ? 'Aplicar' : 'Hacer la pieza'}
          </button>
        </footer>
      </section>
    </div>
  );
}

/** Hoja en la que se dibuja el contorno de una pieza a medida. */
export function SketchPad() {
  const sketching = useEditorStore((state) => state.sketching);
  const old = useWorldStore(({ world }) => (sketching ? world.entities[sketching] : undefined));
  if (sketching === null) return null;
  return <Sheet key={sketching} old={old ?? null} />;
}
