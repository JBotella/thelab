import { ELEMENTS, type ChemicalElement } from './elements';

/**
 * Dónde va cada elemento en la tabla: 18 columnas y 7 filas, con los lantánidos y los actínidos en
 * dos filas aparte. Medidas en casillas; las de la tabla entera van de 0 a 1 desde arriba a la
 * izquierda, para dibujarla y para saber qué casilla se señala.
 */
export const COLUMNS = 18;
/** Hueco entre el cuerpo principal y las dos filas de abajo, en casillas. */
const GAP = 0.45;
/** Borde alrededor, en casillas. */
const MARGIN = 0.35;
const HEIGHT = 9 + GAP;

/** Ancho entre alto de la tabla entera. */
export const ASPECT = (COLUMNS + 2 * MARGIN) / (HEIGHT + 2 * MARGIN);

export interface Cell {
  readonly column: number;
  /** 0 a 6: periodos; 7 y 8: lantánidos y actínidos. */
  readonly row: number;
}

/** Casilla que remite a los lantánidos o a los actínidos. */
export const SERIES = [
  { cell: { column: 2, row: 5 }, label: '57–71', row: 7 },
  { cell: { column: 2, row: 6 }, label: '89–103', row: 8 },
] as const;

export function cellOf({ number, period, group }: ChemicalElement): Cell {
  if (group !== null) return { column: group - 1, row: period - 1 };
  const first = period === 6 ? 57 : 89;
  return { column: 2 + number - first, row: period === 6 ? 7 : 8 };
}

/** Rectángulo de una casilla, en fracciones de la tabla entera. */
export function rectOf({ column, row }: Cell): { x: number; y: number; w: number; h: number } {
  const top = row >= 7 ? row + GAP : row;
  return {
    x: (MARGIN + column) / (COLUMNS + 2 * MARGIN),
    y: (MARGIN + top) / (HEIGHT + 2 * MARGIN),
    w: 1 / (COLUMNS + 2 * MARGIN),
    h: 1 / (HEIGHT + 2 * MARGIN),
  };
}

const byCell = new Map(ELEMENTS.map((element) => [key(cellOf(element)), element.number]));

function key({ column, row }: Cell): string {
  return `${column}:${row}`;
}

/**
 * Elemento en un punto de la tabla, en fracciones desde arriba a la izquierda. Las casillas que
 * remiten a una serie dan su primer elemento. null si no hay casilla ahí.
 */
export function elementAt(x: number, y: number): number | null {
  const column = Math.floor(x * (COLUMNS + 2 * MARGIN) - MARGIN);
  const down = y * (HEIGHT + 2 * MARGIN) - MARGIN;
  const row = down < 7 ? Math.floor(down) : down < 7 + GAP ? -1 : Math.floor(down - GAP);
  if (column < 0 || column >= COLUMNS || row < 0 || row > 8) return null;
  const series = SERIES.find(({ cell }) => cell.column === column && cell.row === row);
  if (series) return series.row === 7 ? 57 : 89;
  return byCell.get(key({ column, row })) ?? null;
}
