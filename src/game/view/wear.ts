import { Color, type Mesh, type MeshStandardMaterial } from 'three';
import { glowAt } from '@/engine/rendering/glow';

const ASH = new Color('#17120f');
/** El material de las que se han empezado a quemar o están al rojo, antes de cambiar. */
const originals = new WeakMap<Mesh, MeshStandardMaterial>();

/** Ennegrece una pieza según lo que se ha quemado, y la encoge al final; al rojo, da luz. */
function change(mesh: Mesh, burnt: number, celsius: number): void {
  const original = originals.get(mesh);
  const glow = glowAt(celsius);
  if (burnt <= 0 && !glow) {
    if (!original) return;
    (mesh.material as MeshStandardMaterial).dispose();
    mesh.material = original;
    mesh.scale.setScalar(1);
    originals.delete(mesh);
    return;
  }
  if (!original) {
    originals.set(mesh, mesh.material as MeshStandardMaterial);
    mesh.material = (mesh.material as MeshStandardMaterial).clone();
  }
  const source = originals.get(mesh)!;
  const material = mesh.material as MeshStandardMaterial;
  material.color.lerpColors(source.color, ASH, Math.min(1, burnt * 1.6));
  if (glow) {
    // La luz que da tapa la que refleja: si no, a pleno sol se vería blanco.
    material.color.multiplyScalar(Math.max(0.1, 1 - glow.strength));
    material.emissive.setRGB(...glow.color);
    material.emissiveIntensity = glow.strength;
  } else {
    material.emissive.copy(source.emissive);
    material.emissiveIntensity = source.emissiveIntensity;
  }
  mesh.scale.setScalar(1 - Math.max(0, burnt - 0.75) * 1.6);
}

/** Una pieza que se ha quemado o roto, o que está al rojo; si ya no está, sin dibujar. */
export function showWear(mesh: Mesh, isGone: boolean, burnt: number, celsius: number): void {
  mesh.visible = !isGone;
  change(mesh, burnt, celsius);
}
