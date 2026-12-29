import { useRecordStore } from '@/state/recordStore';
import { useSessionStore } from '@/state/sessionStore';
import type { RingsReading } from '@/systems/vehicles/Rings';

const decimal = (value: number, digits: number) =>
  value.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** m de desvío por debajo de los que ya se va bien. */
const CLOSE = 4;

/** Hacia dónde hay que ir para acertar con el siguiente aro. */
function wayTo({ away, above, aside }: RingsReading): string {
  const parts = [`a ${decimal(away, 0)} m`];
  if (Math.abs(above) > CLOSE)
    parts.push(`${decimal(Math.abs(above), 0)} m más ${above > 0 ? 'arriba' : 'abajo'}`);
  if (Math.abs(aside) > CLOSE)
    parts.push(`${decimal(Math.abs(aside), 0)} m a la ${aside > 0 ? 'derecha' : 'izquierda'}`);
  return parts.join(', ');
}

/** Circuito de aros: el reloj, el siguiente aro y la mejor vuelta. */
export function RingsPanel() {
  const rings = useSessionStore((state) => state.rings);
  const best = useRecordStore(({ cars }) => (rings ? cars[rings.craft]?.rings : undefined));
  if (!rings) return null;
  const { state, next, total, time } = rings;
  const isRecord = state === 'done' && best === time;
  return (
    <section className="sprint" aria-label="Circuito de aros" data-done={state === 'done'}>
      {state === 'ready' ? (
        <p>Circuito de aros. El primero, {wayTo(rings)}.</p>
      ) : (
        <>
          <p className="sprint__time">
            <strong>{decimal(time, 2)}</strong> s
          </p>
          <p>
            {state === 'done'
              ? isRecord
                ? '¡Tu mejor vuelta!'
                : 'Vuelta completa.'
              : `Aro ${next + 1} de ${total}: ${wayTo(rings)}.`}
          </p>
        </>
      )}
      {best !== undefined && !isRecord && <p>Tu mejor vuelta: {decimal(best, 2)} s</p>}
    </section>
  );
}
