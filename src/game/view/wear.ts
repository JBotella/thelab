import { Color, type Mesh, type MeshStandardMaterial } from 'three';

const ASH = new Color('#17120f');
/** El material de las que se han empezado a quemar, antes de ennegrecerse. */
const originals = new WeakMap<Mesh, MeshStandardMaterial>();

/** Ennegrece una pieza según lo que se ha quemado, y la encoge al final. */
function char(mesh: Mesh, burnt: number): void {
  const original = originals.get(mesh);
  if (burnt <= 0) {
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
  const { color } = originals.get(mesh)!;
  (mesh.material as MeshStandardMaterial).color.lerpColors(color, ASH, Math.min(1, burnt * 1.6));
  mesh.scale.setScalar(1 - Math.max(0, burnt - 0.75) * 1.6);
}

/** Una pieza que se ha quemado o roto: más negra o, si ya no está, sin dibujar. */
export function showWear(mesh: Mesh, isGone: boolean, burnt: number): void {
  mesh.visible = !isGone;
  char(mesh, burnt);
}
