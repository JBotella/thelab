import { add, ZERO, type Vec3 } from '@/core/math';
import { putOnRail } from '@/editor/onRail';
import type { EntityRecord, WorldDocument } from '@/entities/types';

/** Cuánto mover unas piezas para que no se metan en el escenario; null si no hay forma. */
type PushOut = (pieces: readonly EntityRecord[]) => Vec3 | null;

let pushOut: PushOut | null = null;

/** Lo pone la partida, que es quien conoce el escenario. Sin ella no hay límites. */
export const setRoom = (next: PushOut | null) => {
  pushOut = next;
};

/** m que se pueden meter en el escenario sin que haya que apartarlas. */
const SLACK = 0.001;

/** Caben donde están, sin meterse en el escenario. */
export function fitsRoom(pieces: readonly EntityRecord[]): boolean {
  const shift = pushOut ? pushOut(pieces) : ZERO;
  return shift !== null && Math.hypot(...shift) < SLACK;
}

const isMoved = (a: EntityRecord | undefined, b: EntityRecord) =>
  a?.transform !== b.transform || a.params !== b.params;

/**
 * El suelo, las paredes y el techo no se atraviesan: lo que ha cambiado se queda apoyado en ellos.
 * null si no cabe, o si apartarlo lo separaría de lo que lo sujeta.
 */
export function keepInRoom(before: WorldDocument, after: WorldDocument): WorldDocument | null {
  const touched = Object.values(after.entities).filter((piece) =>
    isMoved(before.entities[piece.id], piece),
  );
  const changed = putOnRail(touched);
  const shift = pushOut && changed.length > 0 ? pushOut(changed) : ZERO;
  if (!shift) return null;
  if (changed === touched && shift.every((n) => n === 0)) return after;
  const ids = new Set(changed.map(({ id }) => id));
  const isHeld = Object.values(after.connections).some(
    ({ a, b, kind }) => RIGID.has(kind) && b !== null && ids.has(a) !== ids.has(b),
  );
  if (isHeld) return null;
  const moved = changed.map((piece) => ({
    ...piece,
    transform: { ...piece.transform, position: add(piece.transform.position, shift) },
  }));
  return {
    ...after,
    entities: { ...after.entities, ...Object.fromEntries(moved.map((piece) => [piece.id, piece])) },
  };
}

const RIGID: ReadonlySet<string> = new Set(['weld', 'hinge', 'slider']);
