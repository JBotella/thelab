import type { Vec3 } from '@/core/math';
import { BufferAttribute, BufferGeometry, Line, LineBasicMaterial } from 'three';

/** Una línea en un plano que se va dibujando: el camino de una partícula. */
export class Trail {
  readonly line: Line<BufferGeometry, LineBasicMaterial>;
  private readonly points: Float32Array;

  constructor(private readonly most: number) {
    this.points = new Float32Array(most * 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.points, 3));
    this.line = new Line(geometry, new LineBasicMaterial({ toneMapped: false }));
    this.line.frustumCulled = false;
  }

  /** `place`: dónde va cada punto; si no se dice, en un plano. */
  draw(
    path: readonly (readonly [number, number])[],
    color: string,
    place: (at: readonly [number, number]) => Vec3 = ([x, z]) => [x, 0, z],
  ): void {
    path.slice(0, this.most).forEach((at, i) => this.points.set(place(at), i * 3));
    this.line.geometry.getAttribute('position').needsUpdate = true;
    this.line.material.color.set(color);
  }

  /** Cuántos puntos se ven; null, no se ve. */
  show(count: number | null): void {
    this.line.visible = count !== null;
    if (count !== null) this.line.geometry.setDrawRange(0, count);
  }

  dispose(): void {
    this.line.geometry.dispose();
    this.line.material.dispose();
  }
}
