import { useSessionStore } from '@/state/sessionStore';
import { useTesla } from '@/state/tesla';
import './crashPanel.css';

const digits = (value: number, most = 0) =>
  value.toLocaleString('es', { maximumFractionDigits: most, minimumFractionDigits: most });
const TARGETS: Readonly<Record<string, string>> = {
  rod: 'en la varilla',
  cage: 'en la jaula',
  '@player': 'en ti',
};

/** Junto a la bobina: lo que da, y el campo eléctrico donde está quien mira. */
export function TeslaPanel() {
  const { isNear, isOn, hasMusic, power, reach, volts, gap, field, isSafe, last } = useTesla();
  const riding = useSessionStore((state) => state.dash !== null);
  if (!isNear || riding) return null;
  const rows: [string, string][] = [
    ['Potencia', `${power} kW`],
    ['Chispas de hasta', isOn ? `${digits(reach, 1)} m` : '—'],
    ['Tensión en el anillo', isOn ? `${digits(volts / 1000)} kV` : '—'],
    ['Varilla', `a ${digits(gap, 1)} m`],
    ['Campo donde estás', `${digits(field / 1000, field < 1e4 ? 1 : 0)} kV/m`],
    ['Ahora da', isOn ? (last ? (TARGETS[last] ?? 'en una pieza tuya') : 'al aire') : '—'],
  ];
  return (
    <section className="sprint crash" aria-label="Alta tensión">
      <p>
        <strong>Bobina de Tesla</strong>,{' '}
        {isOn ? (hasMusic ? 'con música' : 'encendida') : 'apagada'}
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
      <p className="crash__note">
        {isSafe
          ? 'Dentro de la jaula el campo es cero: la carga se queda por fuera del metal.'
          : 'La chispa va a lo metálico que tenga más cerca. Para el doble de chispa hace falta cuatro veces más potencia.'}
      </p>
    </section>
  );
}
