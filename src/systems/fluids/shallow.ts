/**
 * Agua poco profunda en un canal (ecuaciones de Saint-Venant): de cada tramo, su calado y su caudal.
 * Volúmenes finitos con flujos HLL y la reconstrucción de Audusse, que deja quieta el agua en reposo
 * sobre un fondo con cuestas y admite tramos en seco.
 */
export class ShallowChannel {
  /** m de agua, y m²/s por m de ancho. */
  readonly depth: Float64Array;
  readonly flow: Float64Array;
  private readonly nextDepth: Float64Array;
  private readonly nextFlow: Float64Array;
  /** m³ por m de ancho que se han ido por el final. */
  drained = 0;

  constructor(
    /** m de cada tramo. */
    readonly cell: number,
    /** Altura del fondo en cada uno. */
    readonly bed: Float64Array,
    /** Rugosidad de Manning: 0,012 es cristal o cemento fino. */
    private readonly roughness = 0.012,
  ) {
    const n = bed.length;
    this.depth = new Float64Array(n);
    this.flow = new Float64Array(n);
    this.nextDepth = new Float64Array(n);
    this.nextFlow = new Float64Array(n);
  }

  get cells(): number {
    return this.bed.length;
  }
  speedAt(i: number): number {
    return this.depth[i]! > DRY ? this.flow[i]! / this.depth[i]! : 0;
  }
  /** Agua quieta hasta esa altura entre dos tramos. */
  fill(level: number, from = 0, to = this.cells): void {
    for (let i = from; i < to; i++) {
      this.depth[i] = Math.max(0, level - this.bed[i]!);
      this.flow[i] = 0;
    }
  }
  /** m³ por m de ancho. */
  get volume(): number {
    return this.depth.reduce((sum, h) => sum + h, 0) * this.cell;
  }
  /** m/s del agua más rápida: con esto se sabe si ya está en calma. */
  get fastest(): number {
    let most = 0;
    for (let i = 0; i < this.cells; i++)
      if (this.depth[i]! > 0.004) most = Math.max(most, Math.abs(this.speedAt(i)));
    return most;
  }

  /**
   * Avanza `dt`, partido en lo que haga falta. `push`: m/s de la pala del principio. Al final, el agua
   * se va. `gate`: tramo en el que una compuerta la para, si está cerrada.
   */
  step(dt: number, gravity: number, push = 0, gate: number | null = null): void {
    let left = dt;
    while (left > 1e-9) {
      let fast = 0.1;
      for (let i = 0; i < this.cells; i++)
        fast = Math.max(
          fast,
          Math.abs(this.speedAt(i)) + Math.sqrt(gravity * Math.max(0, this.depth[i]!)),
        );
      const by = Math.min(left, (0.45 * this.cell) / fast);
      this.advance(by, gravity, push, gate);
      left -= by;
    }
  }

  private advance(dt: number, gravity: number, push: number, gate: number | null): void {
    const { depth, flow, bed, cell, cells, nextDepth, nextFlow } = this;
    nextDepth.set(depth);
    nextFlow.set(flow);
    const ratio = dt / cell;
    for (let face = 0; face <= cells; face++) {
      const [l, r] = [face - 1, face];
      const isStart = face === 0;
      const isEnd = face === cells;
      const isShut = gate !== null && face === gate;
      const inner = isStart ? r : l;
      const [hi, ui] = [depth[inner]!, this.speedAt(inner)];
      // En una pared, al otro lado hay la misma agua con la velocidad contraria.
      const [hl, ul, zl] = isStart
        ? [hi, 2 * push - ui, bed[r]!]
        : [depth[l]!, this.speedAt(l), bed[l]!];
      const [hr, ur, zr] = isEnd
        ? [hi, Math.max(0, ui), bed[l]!]
        : [depth[r]!, this.speedAt(r), bed[r]!];
      if (isShut) {
        // Cada lado empuja contra la compuerta, y nada pasa.
        const wall = (h: number, u: number, way: 1 | -1) =>
          (gravity * h * h) / 2 + way * h * u * (Math.abs(u) + Math.sqrt(gravity * h));
        nextFlow[l] = nextFlow[l]! - ratio * wall(hl, ul, 1);
        nextFlow[r] = nextFlow[r]! + ratio * wall(hr, ur, -1);
        continue;
      }
      const top = Math.max(zl, zr);
      const [a, b] = [Math.max(0, hl + zl - top), Math.max(0, hr + zr - top)];
      const [mass, momentum] = hll(a, ul, b, ur, gravity);
      if (!isStart) {
        nextDepth[l] = nextDepth[l]! - ratio * mass;
        nextFlow[l] = nextFlow[l]! - ratio * (momentum + (gravity * (hl * hl - a * a)) / 2);
      }
      if (!isEnd) {
        nextDepth[r] = nextDepth[r]! + ratio * mass;
        nextFlow[r] = nextFlow[r]! + ratio * (momentum + (gravity * (hr * hr - b * b)) / 2);
      } else this.drained += mass * dt;
    }
    for (let i = 0; i < cells; i++) {
      const h = Math.max(0, nextDepth[i]!);
      depth[i] = h;
      if (h < DRY) {
        flow[i] = 0;
        continue;
      }
      // El rozamiento con el fondo.
      const speed = nextFlow[i]! / h;
      const drag = (gravity * this.roughness ** 2 * Math.abs(speed)) / h ** (4 / 3);
      flow[i] = nextFlow[i]! / (1 + dt * drag);
    }
  }
}

/** m por debajo de los que un tramo está seco. */
const DRY = 1e-4;

/** Agua y empuje que pasan de un lado a otro. */
function hll(hl: number, ul: number, hr: number, ur: number, g: number): readonly [number, number] {
  if (hl < DRY && hr < DRY) return [0, 0];
  const [cl, cr] = [Math.sqrt(g * hl), Math.sqrt(g * hr)];
  const slow = hl < DRY ? ur - 2 * cr : Math.min(ul - cl, hr < DRY ? ul - cl : ur - cr);
  const fast = hr < DRY ? ul + 2 * cl : Math.max(ur + cr, hl < DRY ? ur + cr : ul + cl);
  const left = [hl * ul, hl * ul * ul + (g * hl * hl) / 2] as const;
  const right = [hr * ur, hr * ur * ur + (g * hr * hr) / 2] as const;
  if (slow >= 0) return left;
  if (fast <= 0) return right;
  const mix = (a: number, b: number, da: number, db: number) =>
    (fast * a - slow * b + slow * fast * (db - da)) / (fast - slow);
  return [mix(left[0], right[0], hl, hr), mix(left[1], right[1], hl * ul, hr * ur)];
}
