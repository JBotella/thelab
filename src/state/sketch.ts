import { add, rotate, type Vec3 } from '@/core/math';
import { createEntity, getPart } from '@/entities/registry';
import { sketchFrame, sketchOf, sketchParams, type Sketch } from '@/entities/sketch';
import type { EntityRecord, PartParams } from '@/entities/types';
import { commitReshaped, place } from './editorActions';
import { useEditorStore } from './editorStore';
import { useWorldStore } from './worldStore';

/** Lo último que se ha dibujado se coloca como un componente más, con esta clave. */
export const DRAWN = 'drawn';

let drawn: EntityRecord | null = null;
export const getDrawn = () => drawn;

export const isDrawn = ({ type }: EntityRecord) => getPart(type).sketch !== undefined;

/** Un molde del que sale una pieza a medida como esa. Sigue al ratón, como una recién dibujada. */
export function makeMould({ params }: EntityRecord): void {
  const { height } = params;
  const contour = sketchParams(sketchOf(params, 'profile'), 'profile');
  drawn = createEntity('chemistry.sketch-mould', { params: { ...contour, height: height! } });
  place(DRAWN);
}

/** Abre la hoja de dibujo con el contorno de una pieza. */
export const editSketch = ({ id, type }: EntityRecord) =>
  useEditorStore.setState({ sketching: { type, id } });
export const closeSketch = () => useEditorStore.setState({ sketching: null });

/**
 * Hace la pieza dibujada: una nueva sigue al ratón, y una que ya estaba cambia sin moverse.
 * `extra`: lo que no se dibuja, como el grosor.
 */
export function finishSketch(sketch: Sketch, extra: PartParams): void {
  const { sketching } = useEditorStore.getState();
  if (!sketching) return;
  closeSketch();
  const kind = getPart(sketching.type).sketch!;
  const params = { ...sketchParams(sketch, kind), ...extra };
  const old = sketching.id ? useWorldStore.getState().world.entities[sketching.id] : undefined;
  if (!old) {
    drawn = createEntity(sketching.type, { params });
    place(DRAWN);
    return;
  }
  const { position, rotation } = old.transform;
  // Lo que gira en un eje sigue centrado en él, aunque se le cambie el agujero de sitio.
  const turns = kind === 'turned' || (sketch.hub && old.params.hub);
  const [x, z] = turns ? [0, 0] : sketchFrame(sketch, kind).origin;
  // Al engordar crece hacia arriba: lo que estaba apoyado sigue apoyado.
  const shift: Vec3 = [x, (params.height! - old.params.height!) / 2, z];
  const transform = { position: add(position, rotate(rotation, shift)), rotation };
  const kept = Object.fromEntries(
    getPart(old.type).params.map(({ key }) => [key, old.params[key]!]),
  );
  commitReshaped({ ...old, params: { ...kept, ...params }, transform }, shift);
}
