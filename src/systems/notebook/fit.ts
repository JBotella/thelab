/** Una fórmula que sigue unas medidas. */
export interface Fit {
  readonly kind: 'proportional' | 'linear' | 'power' | 'quadratic' | 'exponential';
  /** Como se escribiría, con `x` e `y`. */
  readonly formula: string;
  readonly at: (x: number) => number;
  /** Parte de lo que cambia `y` que explica, de 0 a 1. */
  readonly quality: number;
  /** Lo que se aparta de media, en unidades de `y`. */
  readonly error: number;
  readonly params: readonly number[];
}

export type Point = readonly [x: number, y: number];

const SUPERS: Readonly<Record<string, string>> = {
  '2': '²',
  '3': '³',
  '-': '⁻',
  '1': '¹',
  '4': '⁴',
};

const shown = (value: number) =>
  value.toLocaleString('es', { maximumSignificantDigits: 4, useGrouping: false });
const signed = (value: number) => `${value < 0 ? '−' : '+'} ${shown(Math.abs(value))}`;

/** Mínimos cuadrados de `y` con unas funciones de `x`. null si no hay una sola solución. */
function solve(points: readonly Point[], terms: readonly ((x: number) => number)[]) {
  const n = terms.length;
  const rows = terms.map((f) => [
    ...terms.map((g) => points.reduce((sum, [x]) => sum + f(x) * g(x), 0)),
    points.reduce((sum, [x, y]) => sum + f(x) * y, 0),
  ]);
  for (let i = 0; i < n; i++) {
    const best = rows
      .slice(i)
      .reduce((a, b, j) => (Math.abs(b[i]!) > Math.abs(rows[a]![i]!) ? i + j : a), i);
    [rows[i], rows[best]] = [rows[best]!, rows[i]!];
    const pivot = rows[i]![i]!;
    if (!(Math.abs(pivot) > 1e-300)) return null;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const factor = rows[j]![i]! / pivot;
      rows[j] = rows[j]!.map((value, k) => value - factor * rows[i]![k]!);
    }
  }
  const found = rows.map((row, i) => row[n]! / row[i]!);
  return found.every(Number.isFinite) ? found : null;
}

const squares = (points: readonly Point[], at: (x: number) => number) =>
  points.reduce((sum, [x, y]) => sum + (y - at(x)) ** 2, 0);

type Candidate = Omit<Fit, 'quality' | 'error'>;

/** Mejora a y b de y = f(x; a, b) desde un punto de partida, con las medidas y no con su logaritmo. */
function refine(
  points: readonly Point[],
  shape: (x: number, b: number) => number,
  start: number,
): readonly [a: number, b: number] | null {
  const scaleFor = (b: number) => {
    let [top, bottom] = [0, 0];
    for (const [x, y] of points) {
      const f = shape(x, b);
      top += f * y;
      bottom += f * f;
    }
    return top / bottom;
  };
  const cost = (b: number) => {
    const a = scaleFor(b);
    const left = squares(points, (x) => a * shape(x, b));
    return Number.isFinite(left) ? left : Infinity;
  };
  let [best, step] = [start, Math.max(Math.abs(start) * 0.25, 0.05)];
  for (let i = 0; i < 80; i++) {
    const better = [best - step, best + step].find((b) => cost(b) < cost(best));
    if (better === undefined) step /= 2;
    else best = better;
  }
  const a = scaleFor(best);
  return Number.isFinite(a) && Number.isFinite(best) ? [a, best] : null;
}

/** Exponentes que tienen las leyes de verdad: si sale uno casi igual, es ese. */
const NICE = [-3, -2, -1.5, -1, -0.5, 0.5, 1.5, 2, 3, 4];

function powerFormula(a: number, b: number): string {
  if (b === 0.5) return `y = ${shown(a)} · √x`;
  if (b === -1) return `y = ${shown(a)} / x`;
  if (b === -0.5) return `y = ${shown(a)} / √x`;
  if (Number.isInteger(b)) {
    const power = [...String(Math.abs(b))].map((digit) => SUPERS[digit]).join('');
    return b > 0 ? `y = ${shown(a)} · x${power}` : `y = ${shown(a)} / x${power}`;
  }
  return `y = ${shown(a)} · x^${shown(b)}`;
}

function candidates(points: readonly Point[]): Candidate[] {
  const found: Candidate[] = [];
  const one = () => 1;
  const same = (x: number) => x;
  const proportional = solve(points, [same]);
  if (proportional) {
    const [a] = proportional as [number];
    found.push({
      kind: 'proportional',
      formula: `y = ${shown(a)} · x`,
      at: (x) => a * x,
      params: [a],
    });
  }
  const linear = solve(points, [same, one]);
  if (linear) {
    const [a, b] = linear as [number, number];
    found.push({
      kind: 'linear',
      formula: `y = ${shown(a)} · x ${signed(b)}`,
      at: (x) => a * x + b,
      params: [a, b],
    });
  }
  const isPositive = points.every(([x]) => x > 0) && points.every(([, y]) => y > 0);
  if (isPositive) {
    const start = solve(
      points.map(([x, y]) => [Math.log(x), Math.log(y)]),
      [same, one],
    );
    const free = start && refine(points, (x, b) => x ** b, start[0]!);
    if (free) {
      const nice = NICE.find((exponent) => Math.abs(exponent - free[1]) < 0.04);
      const b = nice ?? free[1];
      const fixed = nice === undefined ? null : solve(points, [(x) => x ** b]);
      const a = fixed?.[0] ?? free[0];
      if (Math.abs(b) > 0.05 && Math.abs(b - 1) > 0.04) {
        found.push({
          kind: 'power',
          formula: powerFormula(a, b),
          at: (x) => a * x ** b,
          params: nice === undefined ? [a, b] : [a],
        });
      }
    }
  }
  const sign = Math.sign(points[0]![1]);
  if (sign !== 0 && points.every(([, y]) => Math.sign(y) === sign)) {
    const start = solve(
      points.map(([x, y]) => [x, Math.log(Math.abs(y))]),
      [same, one],
    );
    const grown = start && refine(points, (x, b) => Math.exp(b * x), start[0]!);
    if (grown) {
      const [a, b] = grown;
      found.push({
        kind: 'exponential',
        formula: `y = ${shown(a)} · e^(${shown(b)} · x)`,
        at: (x) => a * Math.exp(b * x),
        params: [a, b],
      });
    }
  }
  const quadratic = points.length > 3 ? solve(points, [(x) => x * x, same, one]) : null;
  if (quadratic) {
    const [a, b, c] = quadratic as [number, number, number];
    found.push({
      kind: 'quadratic',
      formula: `y = ${shown(a)} · x² ${signed(b)} · x ${signed(c)}`,
      at: (x) => (a * x + b) * x + c,
      params: [a, b, c],
    });
  }
  return found;
}

/** Lo que se aparta una medida buena, en partes de su valor: por debajo no se distingue nada. */
const NOISE = 2e-3;

/**
 * Las fórmulas que siguen unas medidas, de la que mejor las explica a la que peor. Una con más
 * números siempre se acerca más, así que cada número de más tiene que ganárselo (Akaike).
 */
export function fitAll(points: readonly Point[]): Fit[] {
  const distinct = new Set(points.map(([x]) => x)).size;
  if (distinct < 3) return [];
  const mean = points.reduce((sum, [, y]) => sum + y, 0) / points.length;
  const spread = squares(points, () => mean);
  const size = points.reduce((sum, [, y]) => sum + y * y, 0) / points.length;
  if (!(spread > 1e-12 * size * points.length)) return [];
  const n = points.length;
  return candidates(points)
    .filter(({ params }) => params.length < n)
    .map((candidate) => {
      const left = squares(points, candidate.at);
      const k = candidate.params.length;
      const score =
        n * Math.log(left / n + NOISE ** 2 * size) +
        2 * k +
        (2 * k * (k + 1)) / Math.max(n - k - 1, 0.5);
      return { ...candidate, score, quality: 1 - left / spread, error: Math.sqrt(left / n) };
    })
    .filter(({ score, quality }) => Number.isFinite(score) && quality > 0)
    .sort((a, b) => a.score - b.score)
    .map(({ kind, formula, at, quality, error, params }) => ({
      kind,
      formula,
      at,
      quality,
      error,
      params,
    }));
}
