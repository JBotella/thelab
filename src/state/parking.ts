import type { EntityId, EntityRecord } from '@/entities/types';

/** Las piezas del coche en marcha del que forma parte una, donde están ahora; null si no es de ninguno. */
type CarPieces = (id: EntityId) => readonly EntityRecord[] | null;

let find: CarPieces | null = null;

/** Lo pone la partida, que es quien sabe hasta dónde ha llegado cada coche. */
export const setCarFinder = (next: CarPieces | null) => {
  find = next;
};

export const carPiecesOf: CarPieces = (id) => find?.(id) ?? null;
