import { compose, inverse } from '@/core/math';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { withEntities } from './history';

/** Uniones que sujetan una pieza a otra. Un muelle o una correa solo las relacionan. */
const HOLDING: ReadonlySet<string> = new Set(['weld', 'hinge', 'slider', 'ball']);

/** Las piezas dadas y todo lo que está montado sobre ellas, directa o indirectamente. */
export function carriedBy(
  { connections }: Pick<WorldDocument, 'connections'>,
  ids: readonly EntityId[],
): Set<EntityId> {
  const carried = new Set(ids);
  const links = Object.values(connections).filter(({ kind }) => HOLDING.has(kind));
  // Un conjunto se puede ampliar mientras se recorre: también se visita lo añadido.
  for (const id of carried) for (const { a, b } of links) if (b === id) carried.add(a);
  return carried;
}

/** La pieza de la que cuelga todo: un engranaje va en su eje, y el eje en lo que lo sujete. */
export function rootOf(
  { connections }: Pick<WorldDocument, 'connections'>,
  id: EntityId,
): EntityId {
  const links = Object.values(connections).filter(({ kind }) => HOLDING.has(kind));
  const visited = new Set([id]);
  let root = id;
  for (;;) {
    const holder = links.find(({ a, b }) => a === root && b !== null && !visited.has(b))?.b;
    if (!holder) return root;
    visited.add(holder);
    root = holder;
  }
}

/** Deja `piece` donde indica y mueve con ella, como un bloque, a las demás de `carried`. */
export function relocate(
  world: WorldDocument,
  piece: EntityRecord,
  carried: ReadonlySet<EntityId>,
): WorldDocument {
  const before = world.entities[piece.id]!.transform;
  const change = compose(piece.transform, inverse(before));
  const others = [...carried].flatMap((id) => {
    const entity = id === piece.id ? undefined : world.entities[id];
    return entity ? [{ ...entity, transform: compose(change, entity.transform) }] : [];
  });
  return withEntities(world, [piece, ...others]);
}
