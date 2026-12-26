import type { Mesh } from 'three';
import type { EntityId } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { thermalOf } from '@/materials/thermal';
import { useWorldStore } from '@/state/worldStore';

/** Parte de su altura que ha perdido un metal cuando está a punto de deshacerse. */
const SAGS = 0.35;
const changed = new WeakSet<Mesh>();

/** Una pieza que se funde: el hielo encoge y el metal se aplasta. Del todo fundido, lo dibuja MeltView. */
export function sag(mesh: Mesh, runtime: GameRuntime, id: EntityId): void {
  const entity = useWorldStore.getState().world.entities[id];
  const melt = entity && runtime.meltOf(entity);
  if (!melt) {
    if (changed.delete(mesh)) mesh.scale.setScalar(1);
    return;
  }
  changed.add(mesh);
  if (melt.cast) mesh.visible = false;
  const isIce = thermalOf(entity.materialId).starts !== undefined;
  const tall = isIce ? Math.cbrt(1 - melt.melted) : 1 - melt.melted * SAGS;
  const wide = isIce ? tall : 1 / Math.sqrt(tall);
  mesh.scale.set(wide, tall, wide);
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const { min } = mesh.geometry.boundingBox!;
  // Sigue apoyado; en el agua, flota por su centro.
  if (!runtime.isBathed(id)) mesh.position.y += min.y * (1 - tall);
}
