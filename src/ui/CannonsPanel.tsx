import type { CannonResult } from '@/game/runtime/Cannons';
import { targetsOf, useCannons } from '@/state/cannons';
import { useSessionStore } from '@/state/sessionStore';
import './crashPanel.css';

const digits = (value: number, most = 0) =>
  value.toLocaleString('es', { maximumFractionDigits: most, minimumFractionDigits: most });
const WHICH = { both: 'Los dos cañones', rail: 'Cañón de raíl', coil: 'Cañón de bobinas' } as const;
const [WIDTH, HEIGHT] = [260, 110];
const [LEFT, RIGHT, TOP, BOTTOM] = [44, 8, 8, 18];

/** La velocidad a lo largo del cañón: el raíl empuja siempre; las bobinas, a tirones. */
function Speeds({ results }: { results: readonly CannonResult[] }) {
  const most = Math.max(...results.flatMap(({ speeds }) => speeds), 1);
  const x = (share: number) => LEFT + (WIDTH - LEFT - RIGHT) * share;
  const y = (speed: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - speed / most);
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Velocidad a lo largo del cañón: hasta ${digits(most)} m/s`}
    >
      {[0, most].map((speed) => (
        <g key={speed} className="crash__grid">
          <line x1={LEFT} x2={WIDTH - RIGHT} y1={y(speed)} y2={y(speed)} />
          <text x={LEFT - 4} y={y(speed) + 3} textAnchor="end">
            {digits(speed)} m/s
          </text>
        </g>
      ))}
      {[0, 2, 4].map((metres) => (
        <text
          key={metres}
          className="crash__tick"
          x={x(metres / 4)}
          y={HEIGHT - 5}
          textAnchor={metres === 4 ? 'end' : 'middle'}
        >
          {metres} m
        </text>
      ))}
      {results.map(({ kind, speeds }) => (
        <polyline
          key={kind}
          className={`crash__line crash__line--${kind === 'rail' ? 'chest' : 'head'}`}
          points={speeds
            .map((speed, i) => `${x(i / 40).toFixed(1)},${y(speed).toFixed(1)}`)
            .join(' ')}
        />
      ))}
    </svg>
  );
}

/** Junto a los cañones: la carga del banco y lo que ha dado cada uno. */
export function CannonsPanel() {
  const { isNear, which, energy, stored, rail, coil, targets, custom } = useCannons();
  const riding = useSessionStore((state) => state.dash !== null);
  if (!isNear || riding) return null;
  const results = [rail, coil].filter((one) => one !== null);
  const rows: readonly [string, (one: CannonResult) => string][] = [
    ['Energía', (one) => `${one.energy / 1000} kJ`],
    ['Sale a', (one) => (one.speed > 0 ? `${digits(one.speed)} m/s` : '—')],
    ['Aprovecha', (one) => `${digits(one.share * 100, 1)} %`],
    ['Corriente', (one) => `${digits(one.current / 1000, one.current < 1e4 ? 1 : 0)} kA`],
    ['Empuja hasta', (one) => `${digits(one.force / 1000, 1)} kN`],
  ];
  return (
    <section className="sprint crash" aria-label="Cañones eléctricos">
      <p>
        <strong>{WHICH[which]}</strong>, con {energy / 1000} kJ
        {stored > 0 && ` · cargando, ${digits((stored / energy) * 100)} %`}
      </p>
      {results.length > 0 && (
        <>
          <ul className="crash__legend">
            {results.map(({ kind }) => (
              <li key={kind}>
                <span className={`crash__key crash__key--${kind === 'rail' ? 'chest' : 'head'}`} />{' '}
                {kind === 'rail' ? 'Raíl' : 'Bobinas'}
              </li>
            ))}
          </ul>
          <Speeds results={results} />
          <table>
            <thead>
              <tr>
                <td />
                {results.map(({ kind }) => (
                  <th key={kind} scope="col">
                    {kind === 'rail' ? 'Raíl' : 'Bobinas'}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, read]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  {results.map((one) => (
                    <td key={one.kind}>{read(one)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {results.map(
            ({ kind, end }) =>
              end && (
                <p key={kind}>
                  {kind === 'rail' ? 'Raíl' : 'Bobinas'}: {end}.
                </p>
              ),
          )}
        </>
      )}
      <p className="crash__note">
        {rail?.speed === 0
          ? 'Con tan poca corriente, el raíl no vence al roce. Su empuje crece con el cuadrado de la corriente: dale más energía.'
          : `Dianas: ${targetsOf({ targets, custom }).name.toLowerCase()}. El hierro de las bobinas se satura; el raíl, no.`}
      </p>
    </section>
  );
}
