import { useKeyNames } from '@/state/keys';
import { useRecordStore, type SledBest } from '@/state/recordStore';
import { useSessionStore } from '@/state/sessionStore';
import type { Mark, Sample } from '@/systems/vehicles/Sled';
import { Rows, type Row } from './Dashboard';

const decimal = (value: number, digits: number) =>
  value.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const kmh = (value: number) => `${decimal(value * 3.6, 0)} km/h`;
const force = (value: number) => `${decimal(value, 1)} g`;
const seconds = (value: number) => `${decimal(value, 2)} s`;
const metres = (value: number) => (value < 1000 ? `${value} m` : `${value / 1000} km`);

/** Lo mejor de una vagoneta, para leerlo. */
export const describeSled = ({ top, push, splits }: SledBest): [string, string][] => [
  ['Velocidad punta', kmh(top)],
  ['Máxima al acelerar', force(push)],
  ...Object.entries(splits).map(([at, value]): [string, string] => [
    metres(Number(at)),
    seconds(value),
  ]),
];

/** En el panel no caben todas: la punta, las g y el paso más largo. Las demás, en el inspector. */
const brief = (rows: readonly [string, string][]) => [
  ...rows.slice(0, 2),
  ...rows.slice(2).slice(-1),
];

const [WIDE, HIGH] = [240, 56];

/** Una medida a lo largo de la prueba, con su cero y su máximo. */
function Curve({
  curve,
  of,
  label,
  shown,
}: {
  readonly curve: readonly Sample[];
  readonly of: 1 | 2;
  readonly label: string;
  readonly shown: (value: number) => string;
}) {
  const values = curve.map((sample) => sample[of]);
  const [low, high] = [Math.min(0, ...values), Math.max(0, ...values)];
  const span = Math.max(high - low, 1e-6);
  const total = curve.at(-1)![0];
  const y = (value: number) => HIGH - ((value - low) / span) * HIGH;
  const points = curve.map((one) => `${(one[0] / total) * WIDE},${y(one[of])}`).join(' ');
  return (
    <figure className="sled__curve">
      <figcaption>
        {label}: de {shown(low)} a {shown(high)}, en {decimal(total, 1)} s
      </figcaption>
      <svg viewBox={`0 -2 ${WIDE} ${HIGH + 4}`} role="img" aria-label={label}>
        <line x1={0} x2={WIDE} y1={y(0)} y2={y(0)} />
        <polyline points={points} />
      </svg>
    </figure>
  );
}

/** Prueba de la vagoneta de cohetes: tiempos, velocidad, aceleración y mejores marcas. */
export function SledPanel() {
  const sled = useSessionStore((state) => state.sled);
  const best = useRecordStore(({ cars }) => (sled ? cars[sled.sled]?.sled : undefined));
  const chasing = useSessionStore((state) => state.chasing !== null);
  const keyOf = useKeyNames();
  if (!sled) return null;
  const { state, onRails, aboard, speed, mach, top, push, braking, pull, slowing, time } = sled;
  const { covered, burn, paces, splits, curve } = sled;
  if (!onRails) {
    return (
      <section className="sprint" aria-label="Vagoneta">
        <p>No está en la vía: al construir, suéltala encima de los raíles y encaja sola.</p>
      </section>
    );
  }
  const isDone = state === 'done';
  const marks = (
    list: readonly Mark[],
    name: (at: number) => string,
    tell: (mark: Mark) => string,
  ) => list.map((mark): Row => [name(mark.at), tell(mark)]);
  const rows: Row[] = [
    ...(isDone
      ? []
      : ([
          ['Velocidad', mach < 0.8 ? kmh(speed) : `${kmh(speed)} · Mach ${decimal(mach, 2)}`],
          ['Aceleración', force(pull)],
        ] as const)),
    // Si hay muchas, las últimas.
    ...marks(
      paces.slice(isDone ? -2 : -4),
      (at) => `0 a ${at} km/h`,
      (mark) => seconds(mark.time),
    ),
    ...marks(splits, metres, (mark) => `${seconds(mark.time)} a ${kmh(mark.speed)}`),
    ['Velocidad punta', kmh(top)],
    ['Máxima al acelerar', force(push)],
    ['Máxima al frenar', force(braking)],
    ['Empuje de los motores', seconds(burn)],
    ['Recorrido', `${decimal(covered, 0)} m`],
  ];
  return (
    <section className="sprint" aria-label="Vagoneta" data-done={isDone}>
      {state === 'ready' ? (
        <p>
          Lista. <kbd>{keyOf('rockets')}</kbd> enciende los motores una vez. Se apagan con el freno
          o al llegar a la zona roja. El reloj empieza solo.
        </p>
      ) : (
        <>
          <p className="sprint__time">
            <strong>{decimal(time, isDone ? 2 : 1)}</strong> s
          </p>
          {isDone && (aboard || chasing) && (
            <p className="sled__back">
              <kbd>{keyOf('rewind')}</kbd>{' '}
              {aboard ? 'volver los dos a la salida' : 'traerla a la salida'}
            </p>
          )}
          {!aboard && !isDone && (
            <p>
              <kbd>{keyOf('chase')}</kbd> {chasing ? 'volver a tu sitio' : 'verla desde fuera'}
            </p>
          )}
          {!(isDone && (aboard || chasing)) && (
            <p>
              {isDone
                ? 'Prueba terminada: recógela en el poste.'
                : slowing
                  ? 'La vía la está frenando.'
                  : 'En marcha.'}
            </p>
          )}
          <Rows rows={rows} />
          {isDone && curve.length > 1 && (
            <>
              <Curve curve={curve} of={1} label="Velocidad" shown={kmh} />
              <Curve curve={curve} of={2} label="Aceleración" shown={force} />
            </>
          )}
        </>
      )}
      {best && (
        <div className="sprint__best sled__best">
          <p>Tus mejores marcas</p>
          <Rows rows={brief(describeSled(best))} />
        </div>
      )}
    </section>
  );
}
