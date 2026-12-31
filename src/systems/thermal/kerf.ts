import type { Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';

/** Celdas en el lado más largo, y m que miden como poco. */
const FINEST = 90;
const SMALLEST = 0.0025;

/** Lo que queda de una pieza de caras planas al cortarla: una rejilla en su cara más grande. */
export interface Kerf {
  /** Ejes de la cara, y el del grosor. */
  readonly axes: readonly [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2];
  /** Medidas de la pieza en esos ejes. */
  readonly sides: Vec3;
  readonly columns: number;
  readonly rows: number;
  /** 1, queda metal; 0, ya no. */
  readonly cells: Uint8Array;
}

/** Rectángulo de celdas: de una columna y una fila, a otras sin incluirlas. */
export type Block = readonly [column: number, row: number, endColumn: number, endRow: number];

/** Una pieza entera, lista para cortarse. */
export function wholeKerf(size: Vec3): Kerf {
  const [thin, a, b] = ([0, 1, 2] as const).toSorted((i, j) => size[i] - size[j]) as [
    0 | 1 | 2,
    0 | 1 | 2,
    0 | 1 | 2,
  ];
  const cell = Math.max(SMALLEST, size[b] / FINEST);
  const columns = Math.max(1, Math.round(size[b] / cell));
  const rows = Math.max(1, Math.round(size[a] / cell));
  return {
    axes: [b, a, thin],
    sides: [size[b], size[a], size[thin]],
    columns,
    rows,
    cells: new Uint8Array(columns * rows).fill(1),
  };
}

/** m³ de una celda. */
export const cellVolume = ({ sides: [w, h, thick], columns, rows }: Kerf): number =>
  (w * h * thick) / (columns * rows);

const centerOf = ({ sides, columns, rows }: Kerf, i: number): readonly [number, number] => [
  (((i % columns) + 0.5) / columns - 0.5) * sides[0],
  ((Math.floor(i / columns) + 0.5) / rows - 0.5) * sides[1],
];

/** Quita `count` celdas, las más cercanas a un punto de la pieza, a `reach` m como mucho. */
export function bite(kerf: Kerf, at: Vec3, reach: number, count: number): number {
  const [u, v] = [at[kerf.axes[0]], at[kerf.axes[1]]];
  const near: { i: number; away: number }[] = [];
  for (let i = 0; i < kerf.cells.length; i++) {
    if (!kerf.cells[i]) continue;
    const [x, y] = centerOf(kerf, i);
    const away = Math.hypot(x - u, y - v);
    if (away <= reach) near.push({ i, away });
  }
  near.sort((a, b) => a.away - b.away);
  const taken = near.slice(0, count);
  for (const { i } of taken) kerf.cells[i] = 0;
  return taken.length;
}

/** Los trozos en los que ha quedado, del más grande al más pequeño. Solo se sujeta lo que comparte lado. */
export function piecesOf(kerf: Kerf): Kerf[] {
  const { cells, columns } = kerf;
  const seen = new Uint8Array(cells.length);
  const found: { cells: Uint8Array; size: number }[] = [];
  for (let start = 0; start < cells.length; start++) {
    if (!cells[start] || seen[start]) continue;
    const own = new Uint8Array(cells.length);
    const pending = [start];
    seen[start] = 1;
    let size = 0;
    while (pending.length > 0) {
      const i = pending.pop()!;
      own[i] = 1;
      size++;
      const column = i % columns;
      const beside = [
        column > 0 ? i - 1 : -1,
        column < columns - 1 ? i + 1 : -1,
        i - columns,
        i + columns,
      ];
      for (const next of beside) {
        if (!cells[next] || seen[next]) continue;
        seen[next] = 1;
        pending.push(next);
      }
    }
    found.push({ cells: own, size });
  }
  return found.sort((a, b) => b.size - a.size).map((one) => ({ ...kerf, cells: one.cells }));
}

/** Los menos rectángulos con los que sale, sin buscar el mínimo. */
export function blocksOf({ cells, columns, rows }: Kerf): Block[] {
  const left = Uint8Array.from(cells);
  const blocks: Block[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (!left[row * columns + column]) continue;
      let end = column;
      while (end < columns && left[row * columns + end]) end++;
      let last = row + 1;
      const isFull = (at: number) => {
        for (let c = column; c < end; c++) if (!left[at * columns + c]) return false;
        return true;
      };
      while (last < rows && isFull(last)) last++;
      for (let r = row; r < last; r++) left.fill(0, r * columns + column, r * columns + end);
      blocks.push([column, row, end, last]);
    }
  }
  return blocks;
}

/** Las cajas que chocan. */
export function shapesOf(kerf: Kerf): PlacedShape[] {
  const { axes, sides, columns, rows } = kerf;
  return blocksOf(kerf).map(([column, row, endColumn, endRow]) => {
    const size: [number, number, number] = [0, 0, 0];
    const position: [number, number, number] = [0, 0, 0];
    size[axes[0]] = ((endColumn - column) / columns) * sides[0];
    size[axes[1]] = ((endRow - row) / rows) * sides[1];
    size[axes[2]] = sides[2];
    position[axes[0]] = ((column + endColumn) / 2 / columns - 0.5) * sides[0];
    position[axes[1]] = ((row + endRow) / 2 / rows - 0.5) * sides[1];
    const [width, height, depth] = size;
    return { shape: { kind: 'box', width, height, depth }, position, rotation: [0, 0, 0, 1] };
  });
}

/** Celdas que le quedan. */
export const leftIn = ({ cells }: Kerf): number => cells.reduce((sum, cell) => sum + cell, 0);

/** La celda con metal más cercana a un punto de la pieza, a su misma altura, y a cuántos m queda. */
export function nearestIn(kerf: Kerf, at: Vec3): { readonly away: number; readonly at: Vec3 } {
  let least = Infinity;
  const spot: [number, number, number] = [...at];
  for (let i = 0; i < kerf.cells.length; i++) {
    if (!kerf.cells[i]) continue;
    const [x, y] = centerOf(kerf, i);
    const away = Math.hypot(x - at[kerf.axes[0]], y - at[kerf.axes[1]]);
    if (away >= least) continue;
    least = away;
    [spot[kerf.axes[0]], spot[kerf.axes[1]]] = [x, y];
  }
  return { away: least, at: spot };
}
