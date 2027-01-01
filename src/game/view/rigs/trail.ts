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

  draw(path: readonly (readonly [number, number])[], color: string): void {
    path.slice(0, this.most).forEach(([x, z], i) => this.points.set([x, 0, z], i * 3));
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
