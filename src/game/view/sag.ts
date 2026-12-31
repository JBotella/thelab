import { Vector3, type Mesh } from 'three';
import type { EntityId } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { thermalOf } from '@/materials/thermal';
import { useWorldStore } from '@/state/worldStore';
import { showCut } from './cutLook';
import { harden, slump } from './slump';

const changed = new WeakSet<Mesh>();
const corner = new Vector3();

/** Una pieza que se funde: el hielo encoge y el metal se aplasta. Del todo fundido, lo dibuja MeltView. */
export function sag(mesh: Mesh, runtime: GameRuntime, id: EntityId): void {
  const entity = useWorldStore.getState().world.entities[id];
  const melt = entity && runtime.meltOf(entity);
  // A una cortada no se le puede dar además otra forma: de fundirse entera ya se encarga su colada.
  if (showCut(mesh, runtime, id) && !melt?.cast) return;
  if (!melt) {
    if (changed.delete(mesh)) {
      mesh.scale.setScalar(1);
      harden(mesh);
    }
    return;
  }
  changed.add(mesh);
  if (melt.cast) {
    mesh.visible = false;
    return;
  }
  const isIce = thermalOf(entity.materialId).starts !== undefined;
  // El metal se ablanda y se desparrama; el hielo se redondea y encoge.
  slump(mesh, isIce ? Math.min(1, melt.melted * 2.5) : melt.melted, isIce ? 0 : 1);
  if (!isIce) return;
  const left = Math.cbrt(1 - melt.melted);
  mesh.scale.setScalar(left);
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox!;
  // Sigue apoyado, esté del lado que esté; en el agua, flota por su centro.
  if (runtime.isBathed(id)) return;
  let low = 0;
  for (const x of [min.x, max.x])
    for (const y of [min.y, max.y])
      for (const z of [min.z, max.z])
        low = Math.min(low, corner.set(x, y, z).applyQuaternion(mesh.quaternion).y);
  mesh.position.y += low * (1 - left);
}
