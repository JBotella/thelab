import { degToRad } from '@/core/math';
import * as history from '@/editor/history';
import { duplicateEntities } from '@/editor/transform';
import type { EntityId, EntityRecord } from '@/entities/types';
import { getSelected, useEditorStore, type Tool } from './editorStore';
import { useWorldStore } from './worldStore';

// Todo cambio del mundo pasa por aquí, venga de un atajo, un botón o el visor 3D.

const { setState: setWorld } = useWorldStore;
const { getState: getEditor, setState: setEditor } = useEditorStore;

// ---------- Mundo ----------
export function commitEntities(entities: readonly EntityRecord[]): void {
  setWorld((state) => history.commit(state, history.withEntities(state.world, entities)));
}

export function renameWorld(name: string): void {
  setWorld((state) =>
    name === state.world.name ? state : history.commit(state, { ...state.world, name }),
  );
}

export function addEntity(entity: EntityRecord): void {
  commitEntities([entity]);
  setEditor({ selection: [entity.id] });
}

export function deleteSelection(): void {
  const ids = getSelected().map((entity) => entity.id);
  if (ids.length === 0) return;
  setWorld((state) => history.commit(state, history.withoutEntities(state.world, ids)));
}

export function duplicateSelection(): void {
  const selected = getSelected();
  if (selected.length === 0) return;
  const copies = duplicateEntities(selected);
  commitEntities(copies);
  setEditor({ selection: copies.map((entity) => entity.id) });
}

export const undo = () => setWorld(history.undo);
export const redo = () => setWorld(history.redo);

// Arrastre de un gizmo: se ve en directo y se deshace de una vez.
export const beginDrag = () => setWorld(history.beginEdit);
export const endDrag = () => setWorld(history.endEdit);
export function previewEntities(entities: readonly EntityRecord[]): void {
  setWorld((state) => history.preview(state, history.withEntities(state.world, entities)));
}

// ---------- Herramientas ----------
export const setTool = (tool: Tool) => setEditor({ tool, placing: null });

/** Empieza a colocar un componente; repetirlo con el mismo lo cancela. */
export function togglePlacing(type: string): void {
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

/** Con `extend` (Mayús) añade o quita de la selección; sin él, la sustituye. */
export function select(id: EntityId | null, extend: boolean): void {
  const { selection } = getEditor();
  if (!extend) setEditor({ selection: id === null ? [] : [id] });
  else if (id === null) return;
  else if (selection.includes(id)) setEditor({ selection: selection.filter((s) => s !== id) });
  else setEditor({ selection: [...selection, id] });
}

/** Cancela lo que haya a medias. Devuelve false si no había nada que cancelar. */
export function cancel(): boolean {
  if (getEditor().placing) stopPlacing();
  else if (getSelected().length > 0) setEditor({ selection: [] });
  else return false;
  return true;
}
