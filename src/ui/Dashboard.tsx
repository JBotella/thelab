import { useKeyNames } from '@/state/keys';
import { useSessionStore } from '@/state/sessionStore';

const decimal = (value: number, digits: number) =>
  value.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** m a partir de los que tiene sentido una media. */
const ENOUGH = 5;
/** m/s por debajo de los que el consumo se da por hora. */
const SLOW = 1;

/** Lo que marca el coche que se conduce. */
export function Dashboard() {
  const dash = useSessionStore((state) => state.dash);
  const keyOf = useKeyNames();
  if (!dash) return null;
  const { speed, distance, used, fuel, capacity, burning, spin, choked } = dash;
  const now =
    Math.abs(speed) < SLOW
      ? `${decimal(burning * 3600, 2)} L/h`
      : `${decimal((burning / Math.abs(speed)) * 1e5, 1)} L/100 km`;
  const rows = [
    ['Motor', `${decimal((spin * 60) / (2 * Math.PI), 0)} rpm`],
    ['Ahora gasta', now],
    ['De media', distance > ENOUGH ? `${decimal((used / distance) * 1e5, 1)} L/100 km` : '—'],
    ['Gastado', used < 1 ? `${decimal(used * 1000, 1)} mL` : `${decimal(used, 2)} L`],
    [
      'Recorrido',
      distance < 1000 ? `${decimal(distance, 0)} m` : `${decimal(distance / 1000, 2)} km`,
    ],
    ['Gasolina', `${decimal(fuel, 2)} L`],
  ];
  return (
    <section className="dash" aria-label="Cuadro del coche">
      <p className="dash__speed">
        <strong>{decimal(Math.abs(speed) * 3.6, 0)}</strong> km/h{speed < -0.3 && ' atrás'}
      </p>
      <dl>
        {rows.map(([label, text]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <meter min={0} max={capacity} low={capacity * 0.15} value={fuel} aria-label="Gasolina" />
      {fuel <= 0 && <p className="dash__alert">Sin gasolina: baja y acerca un bidón.</p>}
      {choked && <p className="dash__alert">Sin aire no arde la gasolina.</p>}
      <p className="dash__keys">
        <kbd>{keyOf('forward')}</kbd> <kbd>{keyOf('back')}</kbd> acelerar y frenar{' '}
        <kbd>{keyOf('left')}</kbd> <kbd>{keyOf('right')}</kbd> girar <kbd>{keyOf('jump')}</kbd>{' '}
        freno <kbd>{keyOf('use')}</kbd> bajar
      </p>
    </section>
  );
}
