import { useSessionStore } from '@/state/sessionStore';
import { useTunnel, type TunnelNote } from '@/state/tunnel';
import './crashPanel.css';

const GRAVITY = 9.81;
const digits = (value: number, most: number) =>
  value.toLocaleString('es', { maximumFractionDigits: most, minimumFractionDigits: most });
const short = (newtons: number) => `${digits(newtons, Math.abs(newtons) < 10 ? 1 : 0)} N`;
const long = (newtons: number) => `${short(newtons)} (${digits(newtons / GRAVITY, 1)} kg)`;

const rowsOf = (note: TunnelNote, force = short): [string, string][] => [
  ['Viento', `${digits(note.speed, 0)} km/h`],
  ['Mach', digits(note.mach, 2)],
  ['Freno', force(note.drag)],
  ['Sustentación', force(note.lift)],
  ['Cara al viento', `${digits(note.area, 2)} m²`],
  ['Coeficiente', digits(note.coefficient, 2)],
];

/** Junto al túnel de viento: lo que marca su balanza. */
export function TunnelPanel() {
  const { isOn, speed, now, previous, angle, isNear } = useTunnel();
  const riding = useSessionStore((state) => state.dash !== null);
  if (!isNear || riding) return null;
  const [shown, before] = [
    now && rowsOf(now, previous ? short : long),
    previous && rowsOf(previous),
  ];
  return (
    <section className="sprint crash" aria-label="Túnel de viento">
      <p>
        Ventilador: <strong>{isOn ? `${speed} km/h` : `apagado, a ${speed} km/h`}</strong>
      </p>
      {!now && <p>Pon algo en la balanza, o pulsa MODELO.</p>}
      {now && shown && (
        <>
          <p className="crash__verdict">
            {now.name}
            {angle !== 0 && `, a ${angle}°`}
          </p>
          <table>
            <tbody>
              {shown.map(([name, value], i) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{value}</td>
                  {before && <td>{before[i]![1]}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {now.stalled && (
            <p className="crash__verdict">En pérdida: el aire se despega y el ala no sostiene.</p>
          )}
          {now.mach > 0.8 && (
            <p className="crash__note">
              Cerca de la velocidad del sonido: el aire se aprieta y el coeficiente sube de golpe.
            </p>
          )}
          {previous && <p className="crash__note">A la derecha, {previous.name.toLowerCase()}.</p>}
        </>
      )}
      <p className="crash__note">
        En el humo, azul es aire más lento que el viento y naranja, más rápido.
      </p>
    </section>
  );
}
