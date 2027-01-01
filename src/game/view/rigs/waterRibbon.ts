import { BufferAttribute, BufferGeometry, DynamicDrawUsage } from 'three';

/** El agua de un canal: la superficie y las dos caras que se ven por los cristales. */
export class WaterRibbon {
  readonly geometry = new BufferGeometry();
  private readonly positions: Float32Array;
  private readonly foam: Float32Array;

  constructor(
    private readonly cells: number,
    private readonly cell: number,
    private readonly wide: number,
  ) {
    // Por tramo: dos puntos arriba, que se repiten para que las aristas queden vivas, y dos abajo.
    this.positions = new Float32Array(cells * 6 * 3);
    this.foam = new Float32Array(cells * 6 * 3);
    const index: number[] = [];
    for (let i = 0; i + 1 < cells; i++) {
      const [a, b] = [i * 6, (i + 1) * 6];
      const quad = (p: number, q: number, r: number, s: number) => index.push(p, q, r, r, q, s);
      quad(a, b, a + 1, b + 1);
      quad(a + 2, a + 4, b + 2, b + 4);
      quad(a + 3, b + 3, a + 5, b + 5);
    }
    this.geometry.setIndex(index);
    const live = (array: Float32Array) => new BufferAttribute(array, 3).setUsage(DynamicDrawUsage);
    this.geometry.setAttribute('position', live(this.positions));
    this.geometry.setAttribute('color', live(this.foam));
  }

  /** Lo dibuja: fondo, calado y cuánta espuma lleva cada tramo. */
  draw(bed: Float64Array, depth: Float64Array, foamAt: (i: number) => number): void {
    const half = this.wide / 2;
    for (let i = 0; i < this.cells; i++) {
      const z = (i + 0.5) * this.cell;
      const low = bed[i]!;
      // Lo seco queda justo por debajo del fondo.
      const top = depth[i]! > 0.003 ? low + depth[i]! : low - 0.01;
      const white = Math.min(1, Math.max(0, foamAt(i)));
      for (let k = 0; k < 6; k++) {
        const at = (i * 6 + k) * 3;
        this.positions[at] = k % 2 ? half : -half;
        this.positions[at + 1] = k < 4 ? top : low - 0.01;
        this.positions[at + 2] = z;
        const shade = k < 4 ? white : white * 0.3;
        this.foam[at] = 0.16 + 0.8 * shade;
        this.foam[at + 1] = 0.48 + 0.48 * shade;
        this.foam[at + 2] = 0.62 + 0.36 * shade;
      }
    }
    for (const name of ['position', 'color']) this.geometry.getAttribute(name).needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  dispose(): void {
    this.geometry.dispose();
  }
}
