import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createId } from '@/core/id';
import { enterBuild, isExploring, useSessionStore } from './sessionStore';
import type { Point } from '@/systems/notebook/fit';
import { HAND, TIME, type Column, type Page } from '@/systems/notebook/types';

/** Filas que caben en una página: más no se leen, y la gráfica iría a tirones. */
export const MAX_ROWS = 400;
const MAX_PAGES = 40;

/** s entre dos medidas al apuntar solo. */
export const RATES = [0.1, 0.5, 1, 5, 30] as const;

interface NotebookState {
  pages: readonly Page[];
  current: string | null;
  open: boolean;
  /** Apunta solo cada tantos s; null, no. */
  every: number | null;
  /** Lo que vale ahora cada columna. */
  now: readonly [x: number | null, y: number | null];
  /** Lo que puede elegirse como columna. */
  sources: readonly Column[];
  /** Sube cada vez que se pide apuntar; lo atiende el visor. */
  requests: number;
  /** Lo escrito a mano, para la columna que lo pida. */
  typed: number | null;
}

const blank = (): Page => ({
  id: createId(),
  title: 'Experimento sin título',
  x: TIME,
  y: HAND,
  rows: [],
});

/** Cuaderno del jugador en este equipo: sirve para todos sus laboratorios. */
export const useNotebook = create<NotebookState>()(
  persist(
    (): NotebookState => ({
      pages: [],
      current: null,
      open: false,
      every: null,
      now: [null, null],
      sources: [],
      requests: 0,
      typed: null,
    }),
    {
      name: 'the-lab/notebook',
      version: 1,
      partialize: ({ pages, current }) => ({ pages, current }),
    },
  ),
);
const { getState, setState } = useNotebook;

export const pageOf = ({ pages, current }: NotebookState): Page | null =>
  pages.find(({ id }) => id === current) ?? null;

const change = (update: (page: Page) => Page) =>
  setState(({ pages, current }) => ({
    pages: pages.map((page) => (page.id === current ? update(page) : page)),
  }));

export function newPage(): void {
  const page = blank();
  setState(({ pages }) => ({
    pages: [page, ...pages].slice(0, MAX_PAGES),
    current: page.id,
    every: null,
  }));
}

export function deletePage(): void {
  setState(({ pages, current }) => {
    const left = pages.filter(({ id }) => id !== current);
    return { pages: left, current: left[0]?.id ?? null, every: null };
  });
}

export function toggleNotebook(): void {
  const isWalking = isExploring(useSessionStore.getState());
  // A pie hace falta el cursor: se pasa a construir.
  if (isWalking) enterBuild();
  if (!pageOf(getState())) newPage();
  setState(({ open }) => ({
    open: isWalking || !open,
    every: isWalking || !open ? getState().every : null,
  }));
}

export const renamePage = (title: string) => change((page) => ({ ...page, title }));

/** Lo mismo medido en otra pieza: la tabla sigue teniendo sentido. */
const isAlike = (a: Column, b: Column) =>
  a.unit === b.unit &&
  a.source.kind === 'piece' &&
  b.source.kind === 'piece' &&
  a.source.key === b.source.key;

/** Cambiar a medir otra cosa deja sin sentido lo ya apuntado. */
export const setColumn = (axis: 'x' | 'y', column: Column) =>
  change((page) => ({
    ...page,
    [axis]: column,
    rows: isAlike(page[axis], column) ? page.rows : [],
  }));

export const removeRow = (index: number) =>
  change((page) => ({ ...page, rows: page.rows.filter((_, i) => i !== index) }));

export const clearRows = () => change((page) => ({ ...page, rows: [] }));

export function addRow(row: Point): boolean {
  const page = pageOf(getState());
  if (!page || page.rows.length >= MAX_ROWS) return false;
  change((old) => ({ ...old, rows: [...old.rows, row] }));
  return true;
}

export const askToNote = () => setState(({ requests }) => ({ requests: requests + 1 }));

/** Para pegarla en una hoja de cálculo. */
export function tableText({ x, y, rows }: Page): string {
  const head = ({ label, unit }: Column) => (unit ? `${label} (${unit})` : label);
  const number = (value: number) =>
    value.toLocaleString('es', { useGrouping: false, maximumSignificantDigits: 8 });
  return [[head(x), head(y)], ...rows.map((row) => row.map(number))]
    .map((row) => row.join('\t'))
    .join('\n');
}
