import { CARGOES, useCatapult, type CatapultNote } from '@/state/catapult';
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
];

/** Junto a la catapulta: cómo está puesta, y lo que ha dado el último tiro. */
export function CatapultPanel() {
  const { weight, sling, release, cargo, last, previous, isNear } = useCatapult();
  const riding = useSessionStore((state) => state.dash !== null);
  if (!isNear || riding) return null;
  const [now, before] = [last && rowsOf(last), previous && rowsOf(previous)];
  return (
    <section className="sprint crash" aria-label="Catapulta">
      <p>
        <strong>{CARGOES[cargo]!.name}</strong>, contrapeso de {digits(weight)} kg, honda de{' '}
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
            {now.map(([name, value], i) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{value}</td>
                {before && <td>{before[i]![1]}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="crash__note">
        «Aprovecha» es la parte de la energía del contrapeso que se lleva la carga.
      </p>
    </section>
  );
}
