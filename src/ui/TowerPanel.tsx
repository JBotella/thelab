import { rulesOf } from '@/entities/simulation';
import { TOWER } from '@/game/level/dropTower';
import { useSessionStore } from '@/state/sessionStore';
import { TOWER_CARGOES, useTower, type FallNote } from '@/state/tower';
import { useWorldStore } from '@/state/worldStore';
import { airPressure } from '@/systems/gases/pressure';
import './crashPanel.css';

const digits = (value: number, most: number) =>
  value.toLocaleString('es', { maximumFractionDigits: most, minimumFractionDigits: most });
const pressure = (pascals: number) =>
  pascals >= 1000 ? `${digits(pascals / 100, 0)} hPa` : `${digits(pascals, 0)} Pa`;

const Falls = ({ falls, title }: { falls: readonly FallNote[]; title: string }) => (
  <table>
    <thead>
      <tr>
        <th scope="col">
          {title}, {falls[0]!.air < 0.01 ? 'sin aire' : 'con aire'}
        </th>
        <th scope="col">Tiempo</th>
        <th scope="col">Llega a</th>
        <th scope="col">2h/t²</th>
      </tr>
    </thead>
    <tbody>
      {falls.map(({ id, name, lasts, speed, gravity }) => (
        <tr key={id}>
          <th scope="row">{name}</th>
          <td>{digits(lasts, 2)} s</td>
          <td>{digits(speed * 3.6, 0)} km/h</td>
          <td>{digits(gravity, 2)}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

/** Junto a la torre de caída: el aire del tubo, el reloj y lo que ha salido de cada caída. */
export function TowerPanel() {
  const { cargo, falls, previous, isNear, air, time } = useTower();
  const riding = useSessionStore((state) => state.dash !== null);
  const simulation = useWorldStore((state) => state.world.simulation);
  if (!isNear || riding) return null;
  const rules = rulesOf(simulation);
  const g = -rules.gravity[1];
  return (
    <section className="sprint crash" aria-label="Torre de caída">
      <p>
        Arriba: <strong>{TOWER_CARGOES[cargo]!.name.toLowerCase()}</strong>
      </p>
      <p>
        Dentro del tubo, {pressure(airPressure(rules.air) * air)}. Reloj:{' '}
        <strong>{digits(time, 2)} s</strong>
      </p>
      {falls.length > 0 && <Falls falls={falls} title="Ahora" />}
      {previous.length > 0 && <Falls falls={previous} title="Antes" />}
      <p className="crash__note">
        {g > 0.1
          ? `Sin aire, todo tarda ${digits(Math.sqrt((2 * TOWER.drop) / g), 2)} s en caer los ${TOWER.drop} m, y 2h/t² da la gravedad: ${digits(g, 2)} m/s².`
          : 'Sin gravedad no cae nada.'}
      </p>
    </section>
  );
}
