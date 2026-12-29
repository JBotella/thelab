import { formatCelsius } from '@/engine/rendering/meterScreen';
import { useSessionStore } from '@/state/sessionStore';

/** Con el soplete en la mano, a qué se apunta y a cuántos grados está. */
export function HeatedLabel() {
  const heated = useSessionStore((state) => state.heated);
  if (!heated) return null;
  const { name, celsius, inside, holdsLiquid, burning, melted } = heated;
  return (
    <p className="heated" role="status">
      {name}: <strong>{formatCelsius(celsius)}</strong>
      {inside !== null && (
        <>
          {' '}
          · {holdsLiquid ? 'Líquido' : 'Por dentro'}: <strong>{formatCelsius(inside)}</strong>
        </>
      )}
      {burning && ' · en llamas'}
      {melted && ` · ${melted}`}
    </p>
  );
}
