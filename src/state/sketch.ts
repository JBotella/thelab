import { add, rotate, type Vec3 } from '@/core/math';
import { createEntity, getPart } from '@/entities/registry';
import { sketchBounds, sketchParams, type Sketch } from '@/entities/sketch';
import type { EntityId, EntityRecord } from '@/entities/types';
import { commitReshaped, place } from './editorActions';
import { useEditorStore } from './editorStore';
import { useWorldStore } from './worldStore';

/** Lo último que se ha dibujado se coloca como un componente más, con esta clave. */
export const DRAWN = 'drawn';
const CUSTOM = 'custom.profile';

let drawn: EntityRecord | null = null;
export const getDrawn = () => drawn;

export const isDrawn = ({ type }: EntityRecord) => getPart(type).sketch === true;

/** Abre la hoja de dibujo con el contorno de una pieza. */
export const editSketch = (id: EntityId) => useEditorStore.setState({ sketching: id });
export const closeSketch = () => useEditorStore.setState({ sketching: null });

/** Hace la pieza dibujada: una nueva sigue al ratón, y una que ya estaba cambia sin moverse. */
export function finishSketch(sketch: Sketch, height: number): void {
  const { sketching } = useEditorStore.getState();
  closeSketch();
  const params = { ...sketchParams(sketch), height };
  const old = sketching ? useWorldStore.getState().world.entities[sketching] : undefined;
  if (!old) {
    drawn = createEntity(CUSTOM, { params });
    place(DRAWN);
    return;
  }
  const { position, rotation } = old.transform;
  const [x, z] = sketchBounds(sketch).center;
  // Al engordar crece hacia arriba: lo que estaba apoyado sigue apoyado.
  const shift: Vec3 = [x, (height - old.params.height!) / 2, z];
  const transform = { position: add(position, rotate(rotation, shift)), rotation };
  commitReshaped({ ...old, params, transform }, shift);
}
