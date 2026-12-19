import { degToRad, type Vec3 } from '@/core/math';
import * as history from '@/editor/history';
import { duplicateEntities } from '@/editor/transform';
import { linkPoints, type LinkPoint } from '@/editor/linking';
import { dropPieces, movePiece, type Placement, type PlacementOptions } from '@/editor/mounting';
import type { SurfaceHit } from '@/editor/placement';
import { combineSelection, type SelectionMode } from '@/editor/selection';
import type { ConnectionId, ConnectionKind, ConnectionRecord } from '@/entities/connections';
import type { Program } from '@/entities/program';
import { getPart } from '@/entities/registry';
import type { Control, EntityId, EntityRecord } from '@/entities/types';
import { controlOf } from '@/systems/electricity/terminals';
import { hasPower, mechanismOf } from '@/systems/mechanics/mechanisms';
import { getSelected, useEditorStore, type Tool } from './editorStore';
import { isStopped, useSimulationStore } from './simulationStore';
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

/** Solo tiene dos posiciones. */
export const isSwitch = ({ min, max, step }: Control) => max - min === step;

// Los mandos se mueven en cualquier momento: accionarlos es parte de probar la máquina.
export const beginControl = () => useWorldStore.setState(history.beginEdit);
export const endControl = () => useWorldStore.setState(history.endEdit);
export function setControl(id: EntityId, value: number): void {
  useWorldStore.setState((state) => {
    const { world } = state;
    if (world.controls[id] === value) return state;
    const next = { ...world, controls: { ...world.controls, [id]: value } };
    return state.editBase ? history.preview(state, next) : history.commit(state, next);
  });
}

export function toggleSwitch(id: EntityId): void {
  const entity = useWorldStore.getState().world.entities[id];
  const control = entity && getPart(entity.type).control;
  if (!control) return;
  const { min, max } = control;
  setControl(id, controlOf(useWorldStore.getState().world, entity) === max ? min : max);
}

/**
 * A pie, encender un interruptor enciende de verdad lo que controla: si el circuito no estaba
 * funcionando, además lo pone en marcha.
 */
export function flipSwitch(id: EntityId): void {
  toggleSwitch(id);
  const { world } = useWorldStore.getState();
  const entity = world.entities[id]!;
  if (controlOf(world, entity) === getPart(entity.type).control?.max) powerOn(id);
}

/** Igual que un interruptor, pero solo mientras se mantiene. */
export function pressButton(id: EntityId): void {
  useSimulationStore.setState({ pressed: id });
  powerOn(id);
}
export const releaseButton = () => useSimulationStore.setState({ pressed: null });

function powerOn(id: EntityId): void {
  const mechanism = mechanismOf(id, useWorldStore.getState().world);
  if (mechanism && !mechanism.live && isStopped() && hasPower(mechanism)) toggleRunning(id);
}

export function setProgram(id: EntityId, program: Program): void {
  useWorldStore.setState((state) => {
    const programs = { ...state.world.programs, [id]: program };
    return history.commit(state, { ...state.world, programs });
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
  const copies = duplicateEntities(selected, useWorldStore.getState().world);
  editPieces((state) => {
    const world = history.withEntities(state.world, copies.entities);
    const controls = { ...world.controls, ...copies.controls };
    const programs = { ...world.programs, ...copies.programs };
    return history.commit(state, {
      ...history.withConnections(world, copies.connections),
      controls,
      programs,
    });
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

/** Con una pieza de agua seleccionada, una tubería; si no, un cable. */
export function startCable(): void {
  const [selected] = getSelected();
  setTool('link');
  setLinkKind(selected && getPart(selected.type).hydraulic ? 'pipe' : 'wire');
}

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
