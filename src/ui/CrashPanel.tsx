import { useCrash, type Crash } from '@/state/crash';
import { useSessionStore } from '@/state/sessionStore';
import {
  CHEST_LIMIT,
  HEAD_LIMIT,
  headInjury,
  lengthOf,
  peakOf,
  verdictOf,
  type CrashRecord,
} from '@/systems/ballistics/injury';
import './crashPanel.css';

const whole = (value: number) => value.toLocaleString('es', { maximumFractionDigits: 0 });
const PARTS = [
  { column: 1, name: 'Cabeza', slot: 'head' },
  { column: 2, name: 'Pecho', slot: 'chest' },
  { column: 3, name: 'Cadera', slot: 'hips' },
] as const;

const [WIDTH, HEIGHT] = [260, 120];
const [LEFT, RIGHT, TOP, BOTTOM] = [34, 6, 8, 18];

/** Los g de cada parte, desde un poco antes del golpe. */
function Pulse({ samples }: Pick<CrashRecord, 'samples'>) {
  const [first, last] = [samples[0]![0], samples.at(-1)![0]];
  const peak = Math.max(...PARTS.map(({ column }) => peakOf(samples, column)), 10);
  const power = 10 ** Math.floor(Math.log10(peak));
  const high = Math.ceil(peak / power) * power;
  const x = (time: number) => LEFT + ((WIDTH - LEFT - RIGHT) * (time - first)) / (last - first);
  const y = (g: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - g / high);
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Aceleración en el choque: ${PARTS.map(({ name, column }) => `${name.toLowerCase()}, ${whole(peakOf(samples, column))} g`).join('; ')}`}
    >
      {[0, high / 2, high].map((g) => (
        <g key={g} className="crash__grid">
          <line x1={LEFT} x2={WIDTH - RIGHT} y1={y(g)} y2={y(g)} />
          <text x={LEFT - 4} y={y(g) + 3} textAnchor="end">
            {whole(g)}
          </text>
        </g>
      ))}
      {[0, 0.1, 0.2, 0.3].map((time) => (
        <text key={time} className="crash__tick" x={x(time)} y={HEIGHT - 5} textAnchor="middle">
          {time === 0 ? 'golpe' : `${time * 1000} ms`}
        </text>
      ))}
      {[...PARTS].reverse().map(({ column, slot }) => (
        <polyline
          key={slot}
          className={`crash__line crash__line--${slot}`}
          points={samples
            .map((one) => `${x(one[0]).toFixed(1)},${y(one[column]).toFixed(1)}`)
            .join(' ')}
        />
      ))}
    </svg>
  );
}

const noseOf = ({ dent }: Pick<Crash, 'dent'>) =>
  dent === null ? 'morro rígido' : `morro hundido ${whole(dent * 100)} cm`;

/** Junto a la pista de choques: a cuánto va, y lo que ha notado el maniquí. */
export function CrashPanel() {
  const { speed, last, previous, isNear } = useCrash();
  // Conduciendo, ese sitio es del salpicadero.
  const riding = useSessionStore((state) => state.dash !== null);
  if (!isNear || riding) return null;
  const rows = (record: CrashRecord): [string, string, boolean][] => [
    ['Velocidad', `${whole(record.speed * 3.6)} km/h`, false],
    ...PARTS.map(({ name, column }): [string, string, boolean] => {
      const g = peakOf(record.samples, column);
      return [name, `${whole(g)} g`, column === 2 && g > CHEST_LIMIT];
    }),
    ['Duró', `${whole(lengthOf(record.samples))} ms`, false],
    ['Índice HIC', whole(headInjury(record.samples)), headInjury(record.samples) > HEAD_LIMIT],
  ];
  const [now, before] = [last && rows(last), previous && rows(previous)];
  return (
    <section className="sprint crash" aria-label="Pruebas de choque">
      <p>
        Próximo choque: <strong>{speed} km/h</strong>
      </p>
      {last && now && (
        <>
          <p>
            {last.worn} · {noseOf(last)}
          </p>
          <p className="crash__verdict">{verdictOf(last.samples)}</p>
          <ul className="crash__legend">
            {PARTS.map(({ name, slot }) => (
              <li key={slot}>
                <i className={`crash__key crash__key--${slot}`} /> {name}
              </li>
            ))}
          </ul>
          <Pulse samples={last.samples} />
          <table>
            <thead>
              <tr>
                <td />
                <th scope="col">Este</th>
                {before && <th scope="col">Anterior</th>}
              </tr>
            </thead>
            <tbody>
              {now.map(([name, value, isBad], i) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td data-bad={isBad}>
                    {value}
                    {isBad && ' ⚠'}
                  </td>
                  {before && (
                    <td data-bad={before[i]![2]}>
                      {before[i]![1]}
                      {before[i]![2] && ' ⚠'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {previous && (
            <p className="crash__note">
              Anterior: {previous.worn.toLowerCase()}, {noseOf(previous)}.
            </p>
          )}
          <p className="crash__note">
            El HIC es el daño en la cabeza: más de {whole(HEAD_LIMIT)} es muy grave.
          </p>
        </>
      )}
    </section>
  );
}
