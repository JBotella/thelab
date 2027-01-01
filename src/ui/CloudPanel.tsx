import { COUNTS } from '@/game/runtime/CloudChamber';
import { useCloud } from '@/state/cloud';
import { useSessionStore } from '@/state/sessionStore';
import { SHIELDS, SOURCES } from '@/systems/quantum/radiation';
import './crashPanel.css';

const digits = (value: number, most = 0) =>
  value.toLocaleString('es', { maximumFractionDigits: most, minimumFractionDigits: most });

/** Junto a la cámara de niebla: qué fuente hay, y lo que cuenta el Geiger con cada blindaje. */
export function CloudPanel() {
  const { isNear, source, shield, hasMagnet, elapsed, measured } = useCloud();
  const riding = useSessionStore((state) => state.dash !== null);
  if (!isNear || riding) return null;
  const { name, about } = SOURCES[source]!;
  return (
    <section className="sprint crash" aria-label="Cámara de niebla">
      <p>
        <strong>{name}</strong>
        {hasMagnet && ', con imán'}
      </p>
      <p>{about}</p>
      <table>
        <thead>
          <tr>
            <th scope="col">Delante</th>
            <th scope="col">Golpes por segundo</th>
          </tr>
        </thead>
        <tbody>
          {SHIELDS.map((one, i) => {
            const rate = measured[i];
            const isCounting = i === shield && elapsed < COUNTS;
            return (
              <tr key={one.name}>
                <th scope="row">{i === shield ? <strong>{one.name}</strong> : one.name}</th>
                <td>
                  {isCounting
                    ? `contando, ${Math.ceil(COUNTS - elapsed)} s`
                    : rate === null || rate === undefined
                      ? '—'
                      : digits(rate, 1)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="crash__note">
        {hasMagnet
          ? 'El imán tuerce lo que lleva carga, más cuanto más despacio va: las gammas ni se enteran.'
          : 'Cada golpe del contador suena. Cambia el blindaje y compara lo que pasa.'}
      </p>
    </section>
  );
}
