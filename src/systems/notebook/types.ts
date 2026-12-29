import type { EntityId } from '@/entities/types';
import type { Point } from './fit';

/** De dónde sale una columna: el tiempo simulado, lo que se escribe a mano o algo de una pieza. */
export type Source =
  | { readonly kind: 'time' }
  | { readonly kind: 'hand' }
  | { readonly kind: 'piece'; readonly id: EntityId; readonly key: string };

export interface Column {
  readonly source: Source;
  /** Qué es y de qué pieza. Se guarda: la pieza puede borrarse después. */
  readonly label: string;
  readonly unit: string;
}

/** Una tabla de medidas con su gráfica. */
export interface Page {
  readonly id: string;
  readonly title: string;
  readonly x: Column;
  readonly y: Column;
  readonly rows: readonly Point[];
}

export const sameSource = (a: Source, b: Source): boolean =>
  a.kind === 'piece' && b.kind === 'piece' ? a.id === b.id && a.key === b.key : a.kind === b.kind;

export const TIME: Column = { source: { kind: 'time' }, label: 'Tiempo', unit: 's' };
export const HAND: Column = { source: { kind: 'hand' }, label: 'A mano', unit: '' };
