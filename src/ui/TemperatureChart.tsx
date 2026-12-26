import { useState, type PointerEvent } from 'react';
import { formatCelsius } from '@/engine/rendering/meterScreen';
import type { MeterLog } from '@/systems/thermal/Thermometer';
import './temperatureChart.css';

const [WIDTH, HEIGHT] = [260, 130];
/** Hueco para los números de los ejes. */
const [LEFT, RIGHT, TOP, BOTTOM] = [34, 8, 8, 18];
/** °C que abarca como poco: así, un par de décimas no parecen un cambio. */
const LEAST = 4;

/** Un salto redondo entre marcas: 1, 2 o 5 por una potencia de diez. */
function niceStep(span: number, count: number): number {
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  return power * ([1, 2, 5, 10].find((n) => n * power >= rough) ?? 10);
}

const formatTime = (seconds: number) =>
  seconds < 60
    ? `${Math.round(seconds)} s`
    : `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')} min`;

/** Cómo ha ido cambiando la temperatura desde el principio del experimento. */
export function TemperatureChart({
  log: { samples, every },
  pointable = true,
}: {
  log: MeterLog;
  /** false: a pie no hay cursor con el que señalar un momento. */
  pointable?: boolean;
}) {
  const [pointed, setPointed] = useState<number | null>(null);
  const known = samples.filter((sample) => sample !== null);
  if (known.length < 2) return null;
  const middle = (Math.min(...known) + Math.max(...known)) / 2;
  const half = Math.max(Math.max(...known) - Math.min(...known), LEAST) / 2;
  const step = niceStep(half * 2, 3);
  const low = Math.floor((middle - half) / step) * step;
  const high = Math.ceil((middle + half) / step) * step;
  const last = samples.length - 1;
  const x = (i: number) => LEFT + ((WIDTH - LEFT - RIGHT) * i) / last;
  const y = (celsius: number) =>
    TOP + (HEIGHT - TOP - BOTTOM) * (1 - (celsius - low) / (high - low));
  const ticks = Array.from(
    { length: Math.round((high - low) / step) + 1 },
    (_, i) => low + i * step,
  );
  // Donde se salía de la escala no hay línea.
  const path = samples
    .map((sample, i) =>
      sample === null
        ? ''
        : `${i > 0 && samples[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)} ${y(sample).toFixed(1)}`,
    )
    .join('');
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - left) / width) * WIDTH;
    const index = Math.round(((at - LEFT) / (WIDTH - LEFT - RIGHT)) * last);
    setPointed(Math.min(last, Math.max(0, index)));
  };
  const index = pointed === null ? null : Math.min(pointed, last);
  const value = index === null ? null : (samples[index] ?? null);
  return (
    <figure className="thermo">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Temperatura durante ${formatTime(last * every)}: de ${formatCelsius(known[0]!)} a ${formatCelsius(known.at(-1)!)}`}
        onPointerMove={point}
        onPointerLeave={() => setPointed(null)}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line className="thermo__grid" x1={LEFT} x2={WIDTH - RIGHT} y1={y(tick)} y2={y(tick)} />
            <text className="thermo__tick" x={LEFT - 4} y={y(tick)} dy="0.32em" textAnchor="end">
              {tick.toLocaleString('es', { maximumFractionDigits: 1 })}°
            </text>
          </g>
        ))}
        <text className="thermo__tick" x={LEFT} y={HEIGHT - 4}>
          0
        </text>
        <text className="thermo__tick" x={WIDTH - RIGHT} y={HEIGHT - 4} textAnchor="end">
          {formatTime(last * every)}
        </text>
        <path className="thermo__line" d={path} />
        {index !== null && value !== null && (
          <>
            <line
              className="thermo__cross"
              x1={x(index)}
              x2={x(index)}
              y1={TOP}
              y2={HEIGHT - BOTTOM}
            />
            <circle className="thermo__dot" cx={x(index)} cy={y(value)} r={4} />
          </>
        )}
      </svg>
      {pointable && (
        <figcaption>
          {index === null
            ? 'Pasa el ratón para leer un momento.'
            : `A los ${formatTime(index * every)}: ${value === null ? 'fuera de escala' : formatCelsius(value)}`}
        </figcaption>
      )}
    </figure>
  );
}
