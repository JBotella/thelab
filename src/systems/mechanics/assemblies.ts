import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';

/** Piezas soldadas entre sí: para la física son un único cuerpo, rígido por definición. */
export interface Assembly {
  readonly entities: readonly EntityRecord[];
  /** Alguna de sus piezas es fija, así que no se mueve ninguna. */
  readonly fixed: boolean;
}

type Machine = Pick<WorldDocument, 'entities' | 'connections'>;

/** Agrupa los identificadores conectados por las parejas dadas (union-find). */
export function groupIds(
  ids: readonly EntityId[],
  pairs: readonly (readonly [EntityId, EntityId])[],
): EntityId[][] {
  const parent = new Map(ids.map((id) => [id, id]));
  const root = (id: EntityId): EntityId => {
    let current = id;
    while (parent.get(current) !== current) {
      parent.set(current, parent.get(parent.get(current)!)!);
      current = parent.get(current)!;
    }
    return current;
  };
  for (const [a, b] of pairs) parent.set(root(a), root(b));
  const groups = new Map<EntityId, EntityId[]>();
  for (const id of ids) {
    const key = root(id);
    const members = groups.get(key);
    if (members) members.push(id);
    else groups.set(key, [id]);
  }
  return [...groups.values()];
}

export function buildAssemblies({ entities, connections }: Machine): Assembly[] {
  const welds = Object.values(connections).flatMap(({ kind, a, b }) =>
    kind === 'weld' && b !== null ? [[a, b] as const] : [],
  );
  return groupIds(Object.keys(entities), welds).map((ids) => {
    const members = ids.map((id) => entities[id]!);
    return { entities: members, fixed: members.some((entity) => entity.anchored) };
  });
}
