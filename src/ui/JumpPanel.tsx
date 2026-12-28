import { useRecordStore, type BestJump } from '@/state/recordStore';
import type { JumpReading } from '@/systems/vehicles/Jump';

const decimal = (value: number, digits: number) =>
  value.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const metres = (value: number) => `${decimal(value, 1)} m`;

/** Un salto, para leerlo. */
export const describeJump = ({ distance, height, time, speed }: BestJump): [string, string][] => [
  ['Distancia', metres(distance)],
  ['Altura', metres(height)],
  ['En el aire', `${decimal(time, 2)} s`],
  ['Al salir', `${decimal(speed * 3.6, 0)} km/h`],
];

const Rows = ({ jump }: { jump: BestJump }) => (
  <dl>
    {describeJump(jump).map(([label, text]) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{text}</dd>
      </div>
    ))}
  </dl>
);

/** Cómo ha caído, y si vale. */
function verdict(jump: JumpReading, winged: boolean, isRecord: boolean): string {
  if (jump.clean === null) return 'Aguanta de pie…';
  if (!jump.clean) return 'Has volcado: este no cuenta.';
  if (winged) return 'Con alas es volar: no cuenta como marca.';
  return isRecord ? '¡Tu mejor salto!' : 'Has caído de pie.';
}

/** Lo que mide la rampa de saltos. */
export function JumpPanel({ jump, winged }: { jump: JumpReading; winged: boolean }) {
  const best = useRecordStore(({ cars, current }) => (current ? cars[current]?.jump : undefined));
  const { state, left, distance } = jump;
  if (state === 'ready') {
    return (
      <section className="sprint" aria-label="Salto">
        <p>
          {left > 0
            ? `Rampa a ${decimal(left, 0)} m. Coge carrera y no gires al llegar.`
            : 'Para otro salto, vuelve detrás de la rampa.'}
        </p>
        {best && (
          <div className="sprint__best">
            <p>Tu mejor salto</p>
            <Rows jump={best} />
          </div>
        )}
      </section>
    );
  }
  const isRecord = state === 'done' && best !== undefined && best.distance === distance;
  return (
    <section className="sprint" aria-label="Salto" data-done={state === 'done'}>
      <p className="sprint__time">
        <strong>{decimal(distance, 1)}</strong> m
      </p>
      {state !== 'air' && <p>{verdict(jump, winged, isRecord)}</p>}
      <Rows jump={jump} />
      {best && !isRecord && <p>Tu mejor salto: {metres(best.distance)}</p>}
    </section>
  );
}
