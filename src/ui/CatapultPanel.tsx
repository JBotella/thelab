import { cargoNow, describeLanding, useCatapult, type CatapultNote } from '@/state/catapult';
import { useSessionStore } from '@/state/sessionStore';
import './crashPanel.css';

const digits = (value: number, most = 0) =>
  value.toLocaleString('es', { maximumFractionDigits: most, minimumFractionDigits: most });

const rowsOf = (note: CatapultNote): [string, string][] => [
  ['Distancia', `${digits(note.distance)} m`],
  ['Altura', `${digits(note.height)} m`],
  ['Al soltarse', `${digits(note.speed * 3.6)} km/h`],
  ['En el aire', `${digits(note.lasts, 1)} s`],
  ['Aprovecha', `${digits(note.share * 100)} %`],
  ['Carga', `${digits(note.kilograms, note.kilograms < 10 ? 1 : 0)} kg`],
  ['Contrapeso', `${digits(note.weight)} kg`],
  ['Honda', `${digits(note.sling, 1)} m`],
  ['Gancho', `${note.release}°`],
  ...(note.rider
    ? ([
        ['En la honda', `${digits(note.rider.peak, 1)} g`],
        ['Al caer', `${digits(note.rider.landing * 3.6)} km/h`],
      ] satisfies [string, string][])
    : []),
];

/** Junto a la catapulta: cómo está puesta, y lo que ha dado el último tiro. */
export function CatapultPanel() {
  const state = useCatapult();
  const { weight, sling, release, last, previous, isNear } = state;
  const riding = useSessionStore((state) => state.dash !== null);
  if (!isNear || riding) return null;
  const [now, before] = [last && rowsOf(last), previous && new Map(rowsOf(previous))];
  return (
    <section className="sprint crash" aria-label="Catapulta">
      <p>
        <strong>{cargoNow(state).name}</strong>, contrapeso de {digits(weight)} kg, honda de{' '}
        {digits(sling, 1)} m y gancho a {release}°
      </p>
      {last && now && (
        <table>
          <thead>
            <tr>
              <td />
              <th scope="col">Último</th>
              {before && <th scope="col">Anterior</th>}
            </tr>
          </thead>
          <tbody>
            {now.map(([name, value]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{value}</td>
                {before && <td>{before.get(name) ?? '–'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {last?.rider && <p className="crash__verdict">{describeLanding(last.rider.landing)}</p>}
      <p className="crash__note">
        «Aprovecha» es la parte de la energía del contrapeso que se lleva la carga.
      </p>
    </section>
  );
}
