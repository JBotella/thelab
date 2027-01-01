import { loadOf } from '@/entities/ballistics/load';
import { useHandGun } from '@/state/handGun';
import { useKeyNames } from '@/state/keys';
import { useSessionStore } from '@/state/sessionStore';
import { energyOf } from '@/systems/ballistics/impact';
import './crashPanel.css';

const digits = (value: number, most = 0) =>
  value.toLocaleString('es', { maximumFractionDigits: most });

/** Con el cañón en la mano: lo que lleva cargado, y lo que ha hecho el último disparo. */
export function HandGunPanel() {
  const gun = useSessionStore((state) => state.gun);
  const { metres, result } = useHandGun();
  const keyOf = useKeyNames();
  const isWalking = useSessionStore(({ mode }) => mode === 'explore');
  if (!gun || !isWalking) return null;
  const { preset, ammo, powder, isChanged } = loadOf(gun);
  const speed = ammo.speed * (gun.charge! / 100);
  const rows: [string, string][] = [
    ['Sale a', `${digits(speed)} m/s`],
    ['Pesa', `${digits(ammo.mass * 1000, 1)} g`],
    ['Energía', `${digits(energyOf(ammo.mass, speed))} J`],
    ['Retroceso', `${digits((ammo.mass + powder / 3) * speed, 1)} N·s`],
    ...(metres === null ? [] : [['Ha dado a', `${digits(metres, 1)} m`] as [string, string]]),
  ];
  return (
    <section className="sprint crash" aria-label="Cañón de mano">
      <p>
        <strong>{preset.name}</strong>
        {isChanged && ' (a medida)'}
      </p>
      <table>
        <tbody>
          {rows.map(([name, value]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {result && <p className="crash__verdict">{result[0]!.toUpperCase() + result.slice(1)}.</p>}
      <p>
        <kbd>Clic</kbd> disparar <kbd>Clic derecho</kbd> ajustes <kbd>{keyOf('swap')}</kbd> otra
        munición <kbd>{keyOf('use')}</kbd> dejarlo
      </p>
      <p className="crash__note">
        La energía crece con el cuadrado de la velocidad; lo que empuja, el retroceso, solo con
        ella.
      </p>
    </section>
  );
}
