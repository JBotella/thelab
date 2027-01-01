import { usePress } from '@/state/press';
import { yieldForce } from '@/systems/materials/crushing';
import { useSessionStore } from '@/state/sessionStore';
import './crashPanel.css';

const digits = (value: number, most = 0) =>
  value.toLocaleString('es', { maximumFractionDigits: most, minimumFractionDigits: most });
const TONNE = 9810;
/** Con tres cifras, y en las toneladas que pesaría algo que apretase igual. */
const tonnes = (force: number) => {
  const value = force / TONNE;
  return `${digits(value, value === 0 ? 0 : value < 1 ? 2 : value < 100 ? 1 : 0)} t`;
};
const joules = (value: number) =>
  value >= 1e6 ? `${digits(value / 1e6, 1)} MJ` : `${digits(value / 1e3, 1)} kJ`;

const [WIDTH, HEIGHT] = [260, 130];
const [LEFT, RIGHT, TOP, BOTTOM] = [40, 8, 8, 18];
/** Un tope redondo por encima. */
const niceOver = (value: number) => {
  const power = 10 ** Math.floor(Math.log10(Math.max(value, 1e-3)));
  return [1, 2, 5, 10].map((n) => n * power).find((n) => n >= value)!;
};

/** Junto a la prensa: la fuerza según baja el plato, y dónde ha cedido la pieza. */
export function PressPanel() {
  const { isNear, isWaiting, isEmpty, one, record, force, hasMaxed, limit } = usePress();
  const riding = useSessionStore((state) => state.dash !== null);
  if (!isNear || riding) return null;
  if (isWaiting && force === 0)
    return (
      <section className="sprint crash" aria-label="Prensa hidráulica">
        <p>
          <strong>Hay algo tuyo en la bancada</strong>
        </p>
        <p>PRENSAR lo aplasta, con todo lo que lleve unido. Luego, con QUITAR sale entero.</p>
      </section>
    );
  if (isEmpty)
    return (
      <section className="sprint crash" aria-label="Prensa hidráulica">
        <p>
          <strong>La prensa está vacía</strong>
        </p>
        <p>Deja lo tuyo en la bancada y pulsa PRENSAR. Con PIEZA vuelven las de muestra.</p>
      </section>
    );
  const samples = record?.samples ?? [];
  const most = niceOver(Math.max(...samples.map(([, newtons]) => newtons / TONNE), 0.01));
  const long = niceOver(Math.max(record?.strain ?? 0, 0.01) * one.height * 1000);
  const x = (strain: number) => LEFT + ((WIDTH - LEFT - RIGHT) * strain * one.height * 1000) / long;
  const y = (newtons: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - newtons / TONNE / most);
  const yielded = record?.yielded ?? null;
  const gives = samples.find(([, newtons]) => newtons === yielded);
  const needs = yieldForce(one);
  const isTooStrong = yielded === null && needs !== null && needs > limit;
  const axis = (value: number) =>
    digits(value, value === 0 ? 0 : value < 1 ? 2 : value < 10 ? 1 : 0);
  return (
    <section className="sprint crash" aria-label="Prensa hidráulica">
      <p>
        <strong>{one.name}</strong>, de {digits(one.height * 100)} cm de alto
      </p>
      <p>
        Ahora aprieta <strong>{tonnes(force)}</strong>
        {record &&
          record.strain > 0 &&
          `, y mide ${digits(one.height * (1 - record.strain) * 100, 1)} cm`}
      </p>
      {samples.length > 1 && (
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`Fuerza según lo que ha bajado: como mucho, ${tonnes(record!.most)}`}
        >
          {[0, most / 2, most].map((value) => (
            <g key={value} className="crash__grid">
              <line x1={LEFT} x2={WIDTH - RIGHT} y1={y(value * TONNE)} y2={y(value * TONNE)} />
              <text x={LEFT - 4} y={y(value * TONNE) + 3} textAnchor="end">
                {axis(value)} t
              </text>
            </g>
          ))}
          {[0, 0.5, 1].map((share) => (
            <text
              key={share}
              className="crash__tick"
              x={LEFT + (WIDTH - LEFT - RIGHT) * share}
              y={HEIGHT - 5}
              textAnchor={share === 1 ? 'end' : 'middle'}
            >
              {axis(long * share)} mm
            </text>
          ))}
          <polyline
            className="crash__line crash__line--head"
            points={samples.map(([at, n]) => `${x(at).toFixed(1)},${y(n).toFixed(1)}`).join(' ')}
          />
          {gives && <circle cx={x(gives[0])} cy={y(gives[1])} r={4} fill="var(--chest)" />}
        </svg>
      )}
      {yielded !== null && (
        <p className="crash__verdict">
          {one.kind === 'brittle' ? 'Se ha roto' : 'Ha cedido'} con {tonnes(yielded)}
          {one.kind !== 'structure' && ` (${digits(yielded / one.area / 1e6, 1)} MPa)`}
        </p>
      )}
      {isTooStrong && (
        <p className="crash__verdict">
          No puede con ella: para que ceda hacen falta {tonnes(needs)}. Prueba con una más pequeña,
          hueca o de algo más blando.
        </p>
      )}
      {record && (
        <table>
          <tbody>
            {yielded === null && needs !== null && !isTooStrong && (
              <tr>
                <th scope="row">Cederá con unas</th>
                <td>{tonnes(needs)}</td>
              </tr>
            )}
            <tr>
              <th scope="row">Lo máximo</th>
              <td>{tonnes(record.most)}</td>
            </tr>
            <tr>
              <th scope="row">Energía gastada</th>
              <td>{joules(record.energy)}</td>
            </tr>
          </tbody>
        </table>
      )}
      <p className="crash__note">
        {hasMaxed && force === 0
          ? record!.most >= limit
            ? `La prensa ha llegado a sus ${tonnes(limit)} y ha parado.`
            : 'Ya no queda nada que aplastar.'
          : one.kind === 'rubber'
            ? 'La goma no cede: al subir el plato recupera su forma.'
            : 'El punto naranja es donde deja de volver a su forma. MPa es la fuerza entre el área.'}
      </p>
    </section>
  );
}
