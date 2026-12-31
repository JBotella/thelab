import type { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import type { CrumpleZone } from '@/entities/types';
import type { Dented } from '@/game/runtime/Dents';
import { warp } from '@/systems/vehicles/crumple';

/** m de los triángulos en los que se parte la chapa para poder arrugarla, por m del coche. */
const FINE = 0.022;

const drawn = new WeakMap<
  Mesh,
  { readonly whole: BufferGeometry; geometry: BufferGeometry; rest: Float32Array; dented: Dented }
>();

/** Dibuja la carrocería como ha quedado. Devuelve si está abollada. */
export function showDents(
  mesh: Mesh,
  dented: Dented | null,
  zonesOf: () => readonly CrumpleZone[] | undefined,
): boolean {
  const known = drawn.get(mesh);
  if (known && known.dented === dented && mesh.geometry === known.geometry) return true;
  const zones = dented && zonesOf();
  if (!dented || !zones) {
    if (!known) return false;
    drawn.delete(mesh);
    if (mesh.geometry === known.geometry) mesh.geometry = known.whole;
    known.geometry.dispose();
    return false;
  }
  let shown = known;
  if (!shown || mesh.geometry !== shown.geometry) {
    shown?.geometry.dispose();
    shown = split(mesh.geometry, zones, dented);
    drawn.set(mesh, shown);
    mesh.geometry = shown.geometry;
  }
  shown.dented = dented;
  const { rest, geometry } = shown;
  const position = geometry.getAttribute('position') as BufferAttribute;
  const array = position.array as Float32Array;
  for (let i = 0; i < rest.length; i += 3) {
    let at = [rest[i]!, rest[i + 1]!, rest[i + 2]!] as const;
    zones.forEach((zone, k) => {
      const dent = dented[k];
      if (dent) at = [...warp(zone, dent, at, 1)];
    });
    array.set(at, i);
  }
  position.needsUpdate = true;
  // Cada triángulo por su lado: así se ven las arrugas.
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return true;
}

function split(whole: BufferGeometry, zones: readonly CrumpleZone[], dented: Dented) {
  const plain = whole.clone();
  for (const name of Object.keys(plain.attributes))
    if (!['position', 'normal', 'uv'].includes(name)) plain.deleteAttribute(name);
  const size = Math.max(...zones.map(({ face }) => Math.abs(face))) * 2;
  const geometry = new TessellateModifier(size * FINE, 6).modify(plain);
  const rest = Float32Array.from(geometry.getAttribute('position').array);
  return { whole, geometry, rest, dented };
}
