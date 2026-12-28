import { useRecordStore, type CarRecords } from '@/state/recordStore';
import type { Passing, SprintReading } from '@/systems/vehicles/Sprint';
import type { Best } from '@/systems/vehicles/records';

const decimal = (value: number, digits: number) =>
  value.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const seconds = (value: number, digits = 2) => `${decimal(value, digits)} s`;
const kmh = (value: number) => `${decimal(value * 3.6, 0)} km/h`;
const passing = (at: Passing | null) => (at ? `${seconds(at.time)} a ${kmh(at.speed)}` : '—');

/** Lo mejor de un coche, para leerlo. */
export function describeBest({ hundred, split, finish, top }: Best): [string, string][] {
  return [
    ...(hundred === null ? [] : [['0 a 100 km/h', seconds(hundred)] as [string, string]]),
    ...(split === null ? [] : [['400 m', seconds(split)] as [string, string]]),
    ...(finish === null ? [] : [['1 km', seconds(finish)] as [string, string]]),
    ...(top === null ? [] : [['Velocidad punta', kmh(top)] as [string, string]]),
  ];
}

export const KINDS = [
  ['standing', 'Salida parada'],
  ['rolling', 'Salida lanzada'],
] as const satisfies readonly (readonly [keyof CarRecords, string])[];

/** Qué hacer antes de que corra el tiempo. */
const invite = (distance: number) =>
  distance < 0
    ? `Salida a ${decimal(-distance, 0)} m. Párate antes de la línea para medir desde cero.`
    : 'Para otra tanda, vuelve detrás de la salida.';

const Rows = ({ rows }: { rows: readonly (readonly [string, string, string?])[] }) => (
  <dl>
    {rows.map(([label, text, change]) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>
          {text}
          {change && <small>{change}</small>}
        </dd>
      </div>
    ))}
  </dl>
);

/** Cuánto se ha ganado o perdido respecto a la mejor marca de antes. */
function change(now: number | null | undefined, best: number | null | undefined): string {
  if (now == null || best == null) return '';
  const gap = now - best;
  return `${gap <= 0 ? '−' : '+'}${decimal(Math.abs(gap), 2)}`;
}

/** Cronómetro de la recta: arranca solo en la salida y se para en la meta. */
export function SprintPanel({ sprint }: { sprint: SprintReading }) {
  const records = useRecordStore(({ cars, current }) => (current ? cars[current] : undefined));
  const before = useRecordStore((state) => state.before);
  const { state, time, top, standing, hundred, split, finish, distance } = sprint;
  if (state === 'ready') {
    return (
      <section className="sprint" aria-label="Cronómetro">
        <p>{invite(distance)}</p>
        {KINDS.map(([kind, label]) => {
          const best = records?.[kind];
          return (
            best && (
              <div key={kind} className="sprint__best">
                <p>Tus marcas, {label.toLowerCase()}</p>
                <Rows rows={describeBest(best)} />
              </div>
            )
          );
        })}
      </section>
    );
  }
  const isRecord =
    finish !== null && before !== null && (before.finish === null || finish.time < before.finish);
  return (
    <section className="sprint" aria-label="Cronómetro" data-done={state === 'done'}>
      <p className="sprint__time">
        <strong>{decimal(time, finish ? 2 : 1)}</strong> s
        {isRecord && <em>{before.finish === null ? 'Primera marca' : '¡Récord!'}</em>}
      </p>
      <p>{standing ? 'Salida parada' : 'Salida lanzada'}</p>
      <Rows
        rows={[
          ...(standing
            ? [
                [
                  '0 a 100 km/h',
                  hundred === null ? '—' : seconds(hundred),
                  change(hundred, before?.hundred),
                ] as const,
              ]
            : []),
          ['400 m', passing(split), change(split?.time, before?.split)],
          ['1 km', passing(finish), change(finish?.time, before?.finish)],
          ['Velocidad punta', kmh(top)],
        ]}
      />
      {finish && <p>Frena: queda casi un kilómetro. {invite(0)}</p>}
    </section>
  );
}
