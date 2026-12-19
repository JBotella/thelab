import type { EntityId } from '@/entities/types';

/** Como en SketchUp: Mayús alterna, Ctrl añade y las dos juntas quitan. */
export type SelectionMode = 'replace' | 'toggle' | 'add' | 'remove';

export function selectionMode(keys: { ctrlKey: boolean; shiftKey: boolean }): SelectionMode {
  if (keys.ctrlKey) return keys.shiftKey ? 'remove' : 'add';
  return keys.shiftKey ? 'toggle' : 'replace';
}

export function combineSelection(
  current: readonly EntityId[],
  picked: readonly EntityId[],
  mode: SelectionMode,
): readonly EntityId[] {
  if (mode === 'replace') return picked;
  const kept = mode === 'add' ? current : current.filter((id) => !picked.includes(id));
  if (mode === 'remove') return kept;
  return [...kept, ...picked.filter((id) => !current.includes(id))];
}

/** Rectángulo en pantalla. */
export interface ScreenBox {
  readonly min: readonly [x: number, y: number];
  readonly max: readonly [x: number, y: number];
}

/**
 * Selección por recuadro. Hacia la derecha elige solo lo que queda entero dentro; hacia la
 * izquierda, todo lo que toca.
 */
export function isBoxed(piece: ScreenBox, box: ScreenBox, touching: boolean): boolean {
  return ([0, 1] as const).every((axis) =>
    touching
      ? piece.min[axis] <= box.max[axis] && piece.max[axis] >= box.min[axis]
      : piece.min[axis] >= box.min[axis] && piece.max[axis] <= box.max[axis],
  );
}
