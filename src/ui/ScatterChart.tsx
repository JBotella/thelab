import { useState } from 'react';
import type { Fit, Point } from '@/systems/notebook/fit';
import type { Column } from '@/systems/notebook/types';

const [WIDTH, HEIGHT] = [360, 220];
const [LEFT, RIGHT, TOP, BOTTOM] = [48, 12, 12, 34];
const CURVE_STEPS = 80;

/** Marcas redondas que cubren un tramo. */
export function ticksFor(low: number, high: number, count = 4): number[] {
  const span = high - low || Math.abs(high) || 1;
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = power * ([1, 2, 5, 10].find((n) => n * power >= rough) ?? 10);
  const from = Math.floor(low / step + 1e-9);
  const to = Math.ceil(high / step - 1e-9);
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
}

const number = (value: number) => value.toLocaleString('es', { maximumSignificantDigits: 4 });
const titleOf = ({ label, unit }: Column) => (unit ? `${label} (${unit})` : label);

/** Las medidas de una página y, si se ha encontrado, la fórmula que siguen. */
export function ScatterChart({
  rows,
  x: xColumn,
  y: yColumn,
  fit,
}: {
  rows: readonly Point[];
  x: Column;
  y: Column;
  fit: Fit | null;
}) {
  const [pointed, setPointed] = useState<number | null>(null);
  if (rows.length === 0) return null;
  const [xs, ys] = [rows.map(([x]) => x), rows.map(([, y]) => y)];
  // Desde cero cuando pilla cerca: se ve si una cosa es proporcional a la otra.
  const near = (values: number[]) => {
    const [low, high] = [Math.min(...values), Math.max(...values)];
    if (low >= 0 && low < high * 0.5) return [0, high];
    if (low === high) return [low - (Math.abs(low) || 1) * 0.1, high + (Math.abs(high) || 1) * 0.1];
    return [low, high];
  };
  const [xTicks, yTicks] = [near(xs), near(ys)].map(([low, high]) => ticksFor(low!, high!)) as [
    number[],
    number[],
  ];
  const [x0, x1, y0, y1] = [xTicks[0]!, xTicks.at(-1)!, yTicks[0]!, yTicks.at(-1)!];
  const px = (x: number) => LEFT + ((WIDTH - LEFT - RIGHT) * (x - x0)) / (x1 - x0);
  const py = (y: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - (y - y0) / (y1 - y0));
  const curve = fit
    ? Array.from({ length: CURVE_STEPS + 1 }, (_, i) => {
        const x = x0 + ((x1 - x0) * i) / CURVE_STEPS;
        return [x, fit.at(x)] as const;
      }).filter(([, y]) => Number.isFinite(y) && y >= y0 && y <= y1)
    : [];
  const shown = pointed === null ? null : rows[pointed];
  return (
    <figure className="scatter">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`${titleOf(yColumn)} según ${titleOf(xColumn)}: ${rows.length} medidas`}
        onPointerLeave={() => setPointed(null)}
      >
        {yTicks.map((tick) => (
          <g key={tick}>
            <line
              className="scatter__grid"
              x1={LEFT}
              x2={WIDTH - RIGHT}
              y1={py(tick)}
              y2={py(tick)}
            />
            <text className="scatter__tick" x={LEFT - 5} y={py(tick)} dy="0.32em" textAnchor="end">
              {number(tick)}
            </text>
          </g>
        ))}
        {xTicks.map((tick) => (
          <text
            key={tick}
            className="scatter__tick"
            x={px(tick)}
            y={HEIGHT - BOTTOM + 13}
            textAnchor="middle"
          >
            {number(tick)}
          </text>
        ))}
        <text className="scatter__title" x={LEFT} y={HEIGHT - 5}>
          {titleOf(xColumn)}
        </text>
        {curve.length > 1 && (
          <path
            className="scatter__fit"
            d={curve
              .map(([x, y], i) => `${i ? 'L' : 'M'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`)
              .join('')}
          />
        )}
        {rows.map(([x, y], i) => (
          <g key={i} onPointerEnter={() => setPointed(i)}>
            <circle className="scatter__hit" cx={px(x)} cy={py(y)} r={11} />
            <circle className="scatter__dot" cx={px(x)} cy={py(y)} r={i === pointed ? 5.5 : 4} />
          </g>
        ))}
      </svg>
      <figcaption>
        {shown
          ? `${number(shown[0])} ${xColumn.unit} → ${number(shown[1])} ${yColumn.unit}`
          : `Vertical: ${titleOf(yColumn)}`}
      </figcaption>
    </figure>
  );
}
