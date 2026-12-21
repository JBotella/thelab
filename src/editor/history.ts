import { linkedPieces, type ConnectionId, type ConnectionRecord } from '@/entities/connections';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';

const LIMIT = 200;

/**
 * Historial por documentos completos. Al ser inmutables comparten casi toda la memoria, y
 * cualquier operación futura se podrá deshacer sin escribir su inversa.
 */
export interface History {
  readonly world: WorldDocument;
  readonly past: readonly WorldDocument[];
  readonly future: readonly WorldDocument[];
  /** Documento previo a un arrastre en curso; null si no hay ninguno. */
  readonly editBase: WorldDocument | null;
}

export const createHistory = (world: WorldDocument): History => ({
  world,
  past: [],
  future: [],
  editBase: null,
});

export const withEntities = (
  world: WorldDocument,
  entities: readonly EntityRecord[],
): WorldDocument => ({
  ...world,
  entities: { ...world.entities, ...Object.fromEntries(entities.map((e) => [e.id, e])) },
});

export const withConnections = (
  world: WorldDocument,
  connections: readonly ConnectionRecord[],
): WorldDocument => ({
  ...world,
  connections: { ...world.connections, ...Object.fromEntries(connections.map((c) => [c.id, c])) },
});

export function withoutConnection(world: WorldDocument, id: ConnectionId): WorldDocument {
  const kept = Object.entries(world.connections).filter(([key]) => key !== id);
  return { ...world, connections: Object.fromEntries(kept) };
}

/** Además, borra sus uniones. */
export function withoutEntities(world: WorldDocument, ids: readonly EntityId[]): WorldDocument {
  const removed = new Set(ids);
  const keep = <T>(items: Readonly<Record<EntityId, T>>): Record<EntityId, T> =>
    Object.fromEntries(Object.entries(items).filter(([id]) => !removed.has(id)));
  const connections = Object.entries(world.connections).filter(
    ([, link]) => !linkedPieces(link).some((id) => removed.has(id)),
  );
  return {
    ...world,
    entities: keep(world.entities),
    connections: Object.fromEntries(connections),
    running: world.running.filter((id) => !removed.has(id)),
    controls: keep(world.controls),
    programs: keep(world.programs),
  };
}

function record(history: History, previous: WorldDocument, world: WorldDocument): History {
  return { world, past: [...history.past, previous].slice(-LIMIT), future: [], editBase: null };
}

/** Cambio de un solo paso. */
export const commit = (history: History, world: WorldDocument): History =>
  history.editBase ? history : record(history, history.world, world);

// Arrastre: muchos cambios intermedios que se deshacen de una vez.
export const beginEdit = (history: History): History => ({ ...history, editBase: history.world });

export const preview = (history: History, world: WorldDocument): History =>
  history.editBase ? { ...history, world } : history;

export function endEdit(history: History): History {
  const { editBase, world } = history;
  if (!editBase) return history;
  return editBase === world ? { ...history, editBase: null } : record(history, editBase, world);
}

/** Abandona el arrastre y deja todo como estaba. */
export const cancelEdit = (history: History): History =>
  history.editBase ? { ...history, world: history.editBase, editBase: null } : history;

export function undo(history: History): History {
  const previous = history.past.at(-1);
  if (!previous || history.editBase) return history;
  return {
    ...history,
    world: previous,
    past: history.past.slice(0, -1),
    future: [history.world, ...history.future],
  };
}

export function redo(history: History): History {
  const [next, ...future] = history.future;
  if (!next || history.editBase) return history;
  return { ...history, world: next, past: [...history.past, history.world], future };
}
