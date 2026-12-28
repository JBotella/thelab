import type { Passing, SprintReading } from '@/systems/vehicles/Sprint';

const decimal = (value: number, digits: number) =>
  value.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const seconds = (value: number, digits = 2) => `${decimal(value, digits)} s`;
const kmh = (value: number) => `${decimal(value * 3.6, 0)} km/h`;
const passing = (at: Passing | null) => (at ? `${seconds(at.time)} a ${kmh(at.speed)}` : '—');

/** Qué hacer antes de que corra el tiempo. */
const invite = (distance: number) =>
  distance < 0
    ? `Salida a ${decimal(-distance, 0)} m. Párate antes de la línea para medir desde cero.`
    : 'Para otra tanda, vuelve detrás de la salida.';

/** Cronómetro de la recta: arranca solo en la salida y se para en la meta. */
export function SprintPanel({ sprint }: { sprint: SprintReading }) {
  const { state, time, top, standing, hundred, split, finish, distance } = sprint;
  if (state === 'ready') {
    return (
      <section className="sprint" aria-label="Cronómetro">
        <p>{invite(distance)}</p>
      </section>
    );
  }
  const rows = [
    ...(standing ? [['0 a 100 km/h', hundred === null ? '—' : seconds(hundred)]] : []),
    ['400 m', passing(split)],
    ['1 km', passing(finish)],
    ['Velocidad punta', kmh(top)],
  ];
  return (
    <section className="sprint" aria-label="Cronómetro" data-done={state === 'done'}>
      <p className="sprint__time">
        <strong>{decimal(time, finish ? 2 : 1)}</strong> s
      </p>
      <p>{standing ? 'Salida parada' : 'Salida lanzada'}</p>
      <dl>
        {rows.map(([label, text]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      {finish && <p>Frena: queda casi un kilómetro. {invite(0)}</p>}
    </section>
  );
}
