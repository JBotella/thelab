import type { BufferGeometry, Mesh } from 'three';
import type { EntityId } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { createCut } from './cutGeometry';

const drawn = new WeakMap<
  Mesh,
  { readonly whole: BufferGeometry; geometry: BufferGeometry; cut: object; version: number }
>();

/** Dibuja una pieza sin el metal que le ha quitado una llama. Devuelve si le falta algo. */
export function showCut(mesh: Mesh, runtime: GameRuntime, id: EntityId): boolean {
  const cut = runtime.cutOf(id);
  const known = drawn.get(mesh);
  if (!cut) {
    if (!known) return false;
    drawn.delete(mesh);
    if (mesh.geometry === known.geometry) mesh.geometry = known.whole;
    known.geometry.dispose();
    return false;
  }
  if (known && known.cut === cut && known.version === cut.version) return true;
  known?.geometry.dispose();
  const geometry = createCut(cut.kerf);
  drawn.set(mesh, { whole: known?.whole ?? mesh.geometry, geometry, cut, version: cut.version });
  mesh.geometry = geometry;
  return true;
}
