import { degToRad, type Vec3 } from '@/core/math';
import * as history from '@/editor/history';
import { duplicateEntities } from '@/editor/transform';
import { linkPoints, type LinkPoint } from '@/editor/linking';
import { dropPieces, movePiece, type Placement, type PlacementOptions } from '@/editor/mounting';
import type { SurfaceHit } from '@/editor/placement';
import { combineSelection, type SelectionMode } from '@/editor/selection';
import type { ConnectionId, ConnectionKind, ConnectionRecord } from '@/entities/connections';
import type { EntityId, EntityRecord } from '@/entities/types';
import { mechanismOf } from '@/systems/mechanics/mechanisms';
import { getSelected, useEditorStore, type Tool } from './editorStore';
import { isStopped } from './simulationStore';
import { useWorldStore } from './worldStore';

// Todo cambio del mundo pasa por aquí, venga de un atajo, un botón o el visor 3D.

/** Las piezas solo se editan con la simulación detenida. */
function editPieces(change: (state: history.History) => history.History): void {
  if (isStopped()) useWorldStore.setState(change);
}
const { getState: getEditor, setState: setEditor } = useEditorStore;

// ---------- Mundo ----------
export function commitEntities(entities: readonly EntityRecord[]): void {
  editPieces((state) => history.commit(state, history.withEntities(state.world, entities)));
}

export function renameWorld(name: string): void {
  useWorldStore.setState((state) =>
    name === state.world.name ? state : history.commit(state, { ...state.world, name }),
  );
}

export function setGravity(gravity: Vec3): void {
  useWorldStore.setState((state) =>
    history.commit(state, { ...state.world, simulation: { ...state.world.simulation, gravity } }),
  );
}

export function addPlacement({ entity, connection }: Placement): void {
  editPieces((state) => {
    const world = history.withEntities(state.world, [entity]);
    return history.commit(state, connection ? history.withConnections(world, [connection]) : world);
  });
  setEditor({ selection: [entity.id] });
}

export function commitConnection(connection: ConnectionRecord): void {
  editPieces((state) => history.commit(state, history.withConnections(state.world, [connection])));
}

export function removeConnection(id: ConnectionId): void {
  editPieces((state) => history.commit(state, history.withoutConnection(state.world, id)));
}

/** Enciende o apaga el mecanismo de una pieza. Vale en cualquier momento, también simulando. */
export function toggleRunning(id: EntityId): void {
  useWorldStore.setState((state) => {
    const { world } = state;
    const mechanism = mechanismOf(id, world);
    if (!mechanism) return state;
    const members = new Set(mechanism.entities.map((entity) => entity.id));
    const others = world.running.filter((running) => !members.has(running));
    const running = mechanism.live ? others : [...others, id];
    return history.commit(state, { ...world, running });
  });
}

export function deleteSelection(): void {
  const ids = getSelected().map((entity) => entity.id);
  if (ids.length === 0) return;
  editPieces((state) => history.commit(state, history.withoutEntities(state.world, ids)));
}

/** Fija la selección a su sitio, o la suelta si ya lo estaba toda. */
export function toggleAnchored(): void {
  const selected = getSelected();
  const anchored = !selected.every((entity) => entity.anchored);
  commitEntities(selected.map((entity) => ({ ...entity, anchored })));
}

export function duplicateSelection(): void {
  const selected = getSelected();
  if (selected.length === 0 || !isStopped()) return;
  const { connections } = useWorldStore.getState().world;
  const copies = duplicateEntities(selected, Object.values(connections));
  editPieces((state) => {
    const world = history.withEntities(state.world, copies.entities);
    return history.commit(state, history.withConnections(world, copies.connections));
  });
  setEditor({ selection: copies.entities.map((entity) => entity.id) });
}

export const undo = () => editPieces(history.undo);
export const redo = () => editPieces(history.redo);

// Arrastre de un gizmo: se ve en directo y se deshace de una vez.
export const beginDrag = () => editPieces(history.beginEdit);
export const endDrag = () => editPieces(history.endEdit);
export function previewEntities(entities: readonly EntityRecord[]): void {
  editPieces((state) => history.preview(state, history.withEntities(state.world, entities)));
}

/** Arrastre de una sola pieza con las flechas: se monta y se desmonta por el camino. */
export function previewMove(moved: EntityRecord, grid: number | null): void {
  editPieces((state) =>
    history.preview(state, movePiece(state.editBase ?? state.world, moved, grid)),
  );
}

// Piezas agarradas con el ratón: se sueltan sobre otras como si fueran nuevas.
export function beginGrab(ids: readonly EntityId[]): void {
  beginDrag();
  setEditor({ selection: ids, grabbing: true, placingYaw: 0 });
}
export function previewDrop(
  id: EntityId,
  ids: readonly EntityId[],
  hit: SurfaceHit,
  options: PlacementOptions,
): void {
  editPieces((state) =>
    history.preview(state, dropPieces(state.editBase ?? state.world, id, ids, hit, options)),
  );
}
export function endGrab(): void {
  endDrag();
  setEditor({ grabbing: false });
}

// ---------- Herramientas ----------
export const setTool = (tool: Tool) =>
  setEditor({ tool, placing: null, linkStart: null, notice: null });

export const setLinkKind = (linkKind: ConnectionKind) =>
  setEditor({ linkKind, linkStart: null, notice: null });

/** Herramienta Unir: el primer clic elige un punto y el segundo crea la unión. */
export function pickLinkPoint(point: LinkPoint): void {
  const { linkStart, linkKind } = getEditor();
  if (!linkStart) return setEditor({ linkStart: point, notice: null });
  const result = linkPoints(linkKind, linkStart, point, useWorldStore.getState().world);
  if ('error' in result) return setEditor({ linkStart: null, notice: result.error });
  if ('anchor' in result) commitEntities([result.anchor]);
  else commitConnection(result.connection);
  const id = 'anchor' in result ? result.anchor.id : result.connection.a;
  setEditor({ linkStart: null, notice: null, selection: [id] });
}

/** Empieza a colocar un componente; repetirlo con el mismo lo cancela. */
export function togglePlacing(type: string): void {
  if (!isStopped()) return;
  setEditor((state) => ({ placing: state.placing === type ? null : type, placingYaw: 0 }));
}

export const startPartDrag = (type: string) =>
  setEditor({ placing: type, dragging: true, placingYaw: 0 });
export const stopPlacing = () => setEditor({ placing: null, dragging: false });

export function rotatePlacing(): void {
  setEditor((state) => ({ placingYaw: state.placingYaw + degToRad(state.angleStep) }));
}

export const toggleSnapping = () => setEditor((state) => ({ snapping: !state.snapping }));
export const toggleSpace = () =>
  setEditor((state) => ({ space: state.space === 'world' ? 'local' : 'world' }));

export const select = (ids: readonly EntityId[], mode: SelectionMode) =>
  setEditor(({ selection }) => ({ selection: combineSelection(selection, ids, mode) }));

/** Acerca la cámara a lo seleccionado. */
export const requestFrame = () =>
  setEditor(({ frameRequests }) => ({ frameRequests: frameRequests + 1 }));

export const openMenu = (x: number, y: number) => setEditor({ menu: { x, y } });
export const closeMenu = () => setEditor({ menu: null });

/** Selecciona todo el mecanismo de una pieza. */
export function selectMechanism(id: EntityId): void {
  const mechanism = mechanismOf(id, useWorldStore.getState().world);
  if (mechanism) setEditor({ selection: mechanism.entities.map((entity) => entity.id) });
}

/** Cancela lo que haya a medias. Devuelve false si no había nada que cancelar. */
export function cancel(): boolean {
  if (getEditor().menu) {
    closeMenu();
    return true;
  }
  if (getEditor().selectionBox) {
    setEditor({ selectionBox: null });
    return true;
  }
  if (getEditor().grabbing) {
    editPieces(history.cancelEdit);
    setEditor({ grabbing: false });
  } else if (getEditor().placing) stopPlacing();
  else if (getEditor().linkStart) setEditor({ linkStart: null });
  else if (getSelected().length > 0) setEditor({ selection: [] });
  else return false;
  return true;
}
