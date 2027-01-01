import type { RigChart } from '@/game/runtime/rigs/Rig';
import { useRigs } from '@/state/rigs';
import { useSessionStore } from '@/state/sessionStore';
import './crashPanel.css';

const [WIDTH, HEIGHT] = [260, 130];
const [LEFT, RIGHT, TOP, BOTTOM] = [40, 8, 8, 18];
const LINES = ['head', 'chest', 'hips'] as const;
/** Un tope redondo por encima. */
const niceOver = (value: number) => {
  const power = 10 ** Math.floor(Math.log10(Math.max(value, 1e-9)));
  return [1, 2, 5, 10].map((n) => n * power).find((n) => n >= value * 0.999)!;
};
const axis = (value: number) => value.toLocaleString('es', { maximumSignificantDigits: 3 });

function Chart({ label, x: across, y: up, lines }: RigChart) {
  const points = lines.flat();
  const wide = niceOver(Math.max(...points.map(([x]) => x)));
  const most = niceOver(Math.max(...points.map(([, y]) => y)));
  const x = (value: number) => LEFT + ((WIDTH - LEFT - RIGHT) * value) / wide;
  const y = (value: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - value / most);
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label}>
      {[0, most / 2, most].map((value) => (
        <g key={value} className="crash__grid">
          <line x1={LEFT} x2={WIDTH - RIGHT} y1={y(value)} y2={y(value)} />
          <text x={LEFT - 4} y={y(value) + 3} textAnchor="end">
            {axis(value)}
          </text>
        </g>
      ))}
      <text className="crash__tick" x={LEFT + 4} y={TOP + 8}>
        {up}
      </text>
      {[0, 0.5, 1].map((share) => (
        <text
          key={share}
          className="crash__tick"
          x={LEFT + (WIDTH - LEFT - RIGHT) * share}
          y={HEIGHT - 5}
          textAnchor={share === 1 ? 'end' : 'middle'}
        >
          {axis(wide * share)}
          {share === 1 && ` ${across}`}
        </text>
      ))}
      {lines.map((line, i) => (
        <polyline
          key={i}
          className={`crash__line crash__line--${LINES[i % LINES.length]}`}
          points={line.map(([a, b]) => `${x(a).toFixed(1)},${y(b).toFixed(1)}`).join(' ')}
        />
      ))}
    </svg>
  );
}

/** Junto a una máquina grande: lo que mide. */
export function RigPanel() {
  const reading = useRigs((state) => state.reading);
  const goals = useRigs((state) => state.goals);
  const riding = useSessionStore((state) => state.dash !== null);
  if (!reading || riding) return null;
  const { title, rows, chart, verdict, note } = reading;
  return (
    <section className="sprint crash" aria-label={title}>
      <p>
        <strong>{title}</strong>
      </p>
      {chart && chart.lines.some((line) => line.length > 1) && <Chart {...chart} />}
      <table>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {verdict && <p className="crash__verdict">{verdict}</p>}
      {goals.length > 0 && (
        <ul className="crash__goals" aria-label="Retos">
          {goals.map(({ text, isDone }) => (
            <li key={text} className={isDone ? 'is-done' : undefined}>
              <span aria-hidden="true">{isDone ? '★' : '☆'}</span> {text}
              {isDone && <span className="visually-hidden"> (conseguido)</span>}
            </li>
          ))}
        </ul>
      )}
      {note && <p className="crash__note">{note}</p>}
    </section>
  );
}
