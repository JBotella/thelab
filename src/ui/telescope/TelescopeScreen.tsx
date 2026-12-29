import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { changeSky, goNow, PACES, screenLines, usePlanetarium } from '@/state/planetariumStore';
import { bodiesOf, findBodies, PLUTO, WANDERERS, whereIs, type SkyBody } from '@/state/skySearch';
import { noteOf, SHOWPIECES } from '@/state/telescopeNotes';
import {
  aimTelescope,
  centerTelescope,
  choosePower,
  closeTelescope,
  fieldNow,
  nextNight,
  nudgeTelescope,
  stepPower,
  toggleClose,
  useTelescope,
} from '@/state/telescopeStore';
import { lookThroughMine, useRig } from '@/state/rigStore';
import { opticsOf } from '@/systems/astronomy/optics';
import { altitudeOf, horizonAt } from '@/systems/astronomy/ephemeris';
import { loadSky, type SkyData } from '@/systems/astronomy/skyCatalog';
import {
  ARCSECOND,
  fieldOf,
  isGlobe,
  PLUTO_MAGNITUDE,
  POWERS,
  ringTilt,
  sightOf,
} from '@/systems/astronomy/telescope';
import { isTyping } from '@/game/input/isTyping';
import { LessonPanel } from '@/ui/lessons/LessonPanel';
import { EyepieceView, type EyepieceLabel } from './EyepieceView';
import { OpticsFields } from './OpticsFields';
import './telescope.css';

/** Ritmos que tienen sentido con tanto aumento. */
const RHYTHMS = [0, 1, 2, 3, 4];
/** ° de campo aparente que ya llenan la pantalla. */
const WIDEST = 68;
/** Parte del campo que se mueve con cada flecha. */
const STEP = 0.12;

const decimal = (value: number, digits: number) =>
  value.toLocaleString('es', { maximumFractionDigits: digits, useGrouping: 'always' });

function angle(rad: number): string {
  const seconds = rad / ARCSECOND;
  if (seconds < 90) return `${decimal(seconds, 1)} segundos de arco`;
  return seconds < 5400
    ? `${decimal(seconds / 60, 1)} minutos de arco`
    : `${decimal(seconds / 3600, 1)}°`;
}

function facts(
  { name, far, ...body }: SkyBody,
  days: number,
  place: Parameters<typeof whereIs>[2],
) {
  const rows: [string, string][] = [];
  if (isGlobe(name)) {
    const { distance, size, lit } = sightOf(name, days, place);
    const km = distance / 1000;
    rows.push([
      'Distancia',
      km < 1e6 ? `${decimal(km, 0)} km` : `${decimal(km / 1e6, 1)} millones de km`,
    ]);
    rows.push(['Tamaño en el cielo', angle(size * 2)]);
    if (name !== 'Sol') rows.push(['Parte iluminada', `${decimal(lit * 100, 0)} %`]);
    if (name === 'Saturno')
      rows.push(['Anillos inclinados', `${decimal(Math.abs(ringTilt(days, place)), 1)}°`]);
  }
  if (far) rows.push(['Distancia', far]);
  rows.push(['En el cielo', whereIs({ name, ...body }, days, place)]);
  return rows;
}

function Targets({ data }: { data: SkyData }) {
  const target = useTelescope((state) => state.target);
  const [query, setQuery] = useState('');
  const bodies = [...bodiesOf(data), PLUTO].filter(({ kind }) => kind !== 'Constelación');
  const best = SHOWPIECES.map((name) => bodies.find((body) => body.name === name)!);
  const found = findBodies(bodies, query);
  const choose = (body: SkyBody | undefined) => {
    if (!body) return;
    aimTelescope(body);
    setQuery('');
  };
  return (
    <div className="settings__field">
      <label className="settings__label" htmlFor="telescope-target">
        Apuntar a
      </label>
      <input
        id="telescope-target"
        type="search"
        autoComplete="off"
        placeholder="Un planeta, una estrella, una galaxia…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && choose(found[0])}
      />
      {query.trim() && (
        <ul className="settings__cities">
          {found.map((body) => (
            <li key={`${body.kind} ${body.name}`}>
              <button type="button" onClick={() => choose(body)}>
                {body.name} <small>{`${body.kind}${body.far ? ` a ${body.far}` : ''}`}</small>
              </button>
            </li>
          ))}
          {found.length === 0 && <li>No lo encuentro.</li>}
        </ul>
      )}
      <div className="settings__places" role="group" aria-label="Lo que más merece la pena">
        {[...WANDERERS, PLUTO, ...best].map((body) => (
          <button
            key={body.name}
            type="button"
            aria-pressed={body.name === target.name}
            onClick={() => choose(body)}
          >
            {body.name.replace(/^(Galaxia|Nebulosa|Cúmulo) (de la|del|de) /, '')}
          </button>
        ))}
      </div>
    </div>
  );
}

/** El ocular, y al lado los mandos del telescopio. */
export function TelescopeScreen() {
  const { target, power, notice, offset, close } = useTelescope();
  const { days, place, pace, live } = usePlanetarium();
  const [data, setData] = useState<SkyData | null>(null);
  const [labels, setLabels] = useState<readonly EyepieceLabel[]>([]);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const { mine, rig } = useRig();
  const field = mine ? opticsOf(rig).field : fieldOf(POWERS[power]!);

  useEffect(() => {
    let alive = true;
    void loadSky().then((loaded) => alive && setData(loaded));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeTelescope();
        return;
      }
      if (isTyping(event)) return;
      const moves: Record<string, readonly [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, 1],
        ArrowDown: [0, -1],
      };
      const move = moves[event.key];
      const step = fieldNow() * STEP;
      if (move) nudgeTelescope(move[0] * step, move[1] * step);
      if (event.key === '+') stepPower(1);
      if (event.key === '-') stepPower(-1);
      // Las teclas del laboratorio no llegan: se está mirando por el ocular.
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const half = event.currentTarget.clientWidth / 2;
    // Se arrastra lo que se ve, como un mapa.
    nudgeTelescope(
      (-(event.clientX - drag.current.x) / half) * field,
      ((event.clientY - drag.current.y) / half) * field,
    );
    drag.current = { x: event.clientX, y: event.clientY };
  };
  const horizon = horizonAt(days, place.latitude, place.longitude);
  const isDown = altitudeOf(target.way(days, place), horizon) < -0.5;
  const isLost =
    mine && !close && target.name === PLUTO.name && opticsOf(rig).faintest < PLUTO_MAGNITUDE;
  const { title, lines } = screenLines(days, place);

  return (
    <div className="telescope" role="dialog" aria-modal="true" aria-label="Telescopio">
      <div
        className="telescope__field"
        // Un ocular de poco campo se ve como mirar por un tubo.
        style={
          { '--wide': mine && !close ? Math.min(rig.apparent / WIDEST, 1) : 1 } as CSSProperties
        }
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={onMove}
        onPointerUp={() => (drag.current = null)}
        onWheel={(event) => stepPower(event.deltaY < 0 ? 1 : -1)}
      >
        {data && <EyepieceView data={data} onLabels={setLabels} />}
        {!isDown &&
          !close &&
          labels.map(({ name, x, y }) => (
            <span
              key={name}
              className="telescope__name"
              style={{ left: `${50 + x * 50}%`, top: `${50 - y * 50}%` }}
            >
              {name}
            </span>
          ))}
        {isDown && !close && (
          <p className="telescope__down">{target.name}: a esta hora está bajo el horizonte.</p>
        )}
      </div>
      <aside className="telescope__panel">
        <LessonPanel />
        <header className="settings__header">
          <h2>{target.name}</h2>
          <button
            type="button"
            className="settings__close"
            aria-label="Dejar de mirar"
            onClick={closeTelescope}
          >
            ×
          </button>
        </header>
        <div className="settings__body">
          {notice && <p className="settings__reading">{notice}</p>}
          <p>{noteOf(target)}</p>
          {target.name === PLUTO.name && (
            <div className="settings__field">
              <div className="settings__places">
                <button type="button" aria-pressed={close} onClick={toggleClose}>
                  Ver de cerca
                </button>
              </div>
              {close && (
                <small>
                  Desde la Tierra no se ve así. Es el mapa de la sonda New Horizons, que pasó a su
                  lado en 2015. El corazón es una llanura de hielo de nitrógeno. Lo negro del sur no
                  se conoce: allí era de noche.
                </small>
              )}
            </div>
          )}
          <dl className="telescope__facts">
            {facts(target, days, place).map(([label, text]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          {isLost && (
            <p className="settings__reading">
              Con este telescopio no se ve: su luz es demasiado débil. Hace falta más abertura, y un
              cielo oscuro.
            </p>
          )}
          <div className="settings__field">
            <div className="settings__places" role="group" aria-label="Telescopio">
              <button type="button" aria-pressed={!mine} onClick={() => lookThroughMine(false)}>
                Simple
              </button>
              <button type="button" aria-pressed={mine} onClick={() => lookThroughMine(true)}>
                Mi telescopio
              </button>
              {Math.hypot(...offset) > 0 && (
                <button type="button" onClick={centerTelescope}>
                  Centrar
                </button>
              )}
            </div>
          </div>
          {mine ? (
            <OpticsFields />
          ) : (
            <div className="settings__field">
              <span className="settings__label">
                Aumento
                <output>Se abarcan {angle(field * 2)}</output>
              </span>
              <div className="settings__places" role="group" aria-label="Aumento">
                {POWERS.map((times, i) => (
                  <button
                    key={times}
                    type="button"
                    aria-pressed={i === power && !close}
                    onClick={() => choosePower(i)}
                  >
                    {times}×
                  </button>
                ))}
              </div>
              <small>
                {POWERS[power]! > 1000 &&
                  'Con tanto aumento, el aire de verdad lo haría temblar. Aquí está quieto. '}
                También con la rueda. Arrastra la imagen, o usa las flechas, para moverte.
              </small>
            </div>
          )}
          {data && <Targets data={data} />}
          <div className="settings__field">
            <span className="settings__label">
              Pasar el tiempo
              <output>{lines[1]}</output>
            </span>
            <div className="settings__places" role="group" aria-label="Ritmo del tiempo">
              {RHYTHMS.map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={i === pace && !live}
                  onClick={() => changeSky({ pace: i })}
                >
                  {PACES[i]!.name}
                </button>
              ))}
              <button type="button" aria-pressed={live} onClick={goNow}>
                Ahora
              </button>
              <button type="button" onClick={nextNight}>
                Noche siguiente
              </button>
            </div>
            <small>
              Se mira desde {title ?? 'el sitio elegido'}, el mismo del planetario. Allí se cambia.
            </small>
          </div>
        </div>
      </aside>
    </div>
  );
}
