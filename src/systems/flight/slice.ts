/** Direcciones en las que se mueve el aire de una casilla a otra, y su peso. */
const EX = [0, 1, 0, -1, 0, 1, -1, -1, 1] as const;
const EY = [0, 0, 1, 0, -1, 1, 1, -1, -1] as const;
const WEIGHT = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36] as const;
const WAYS = 9;

/** Casillas por paso a las que entra el aire. Más deprisa, la cuenta deja de valer. */
export const INFLOW = 0.11;
/** Lo espeso que es, y lo que frenan los remolinos que no caben en una casilla. */
const RELAXES = 0.52;
const EDDIES = 18 * Math.SQRT2 * 0.15 ** 2;

/**
 * Un corte del aire que pasa alrededor de algo, visto de lado: entra por la izquierda. Es una
 * simulación de verdad, de Boltzmann en rejilla, pero en dos dimensiones y con un aire más espeso:
 * enseña por dónde pasa, dónde se despega y los remolinos que deja, no cuánto empuja.
 */
export class AirSlice {
  /** Casillas por paso, de cada casilla. */
  readonly u: Float32Array;
  readonly v: Float32Array;
  readonly solid: Uint8Array;
  private flow: Float32Array;
  private next: Float32Array;

  constructor(
    readonly columns: number,
    readonly rows: number,
  ) {
    const cells = columns * rows;
    this.u = new Float32Array(cells).fill(INFLOW);
    this.v = new Float32Array(cells);
    this.solid = new Uint8Array(cells);
    this.flow = new Float32Array(cells * WAYS);
    this.next = new Float32Array(cells * WAYS);
    this.restart();
  }

  /** El aire vuelve a pasar como si no hubiera nada. */
  restart(): void {
    const { u, v, flow } = this;
    for (let i = 0; i < u.length; i++) {
      // Un poco torcido: con todo igual arriba y abajo, los remolinos tardan en empezar.
      u[i] = INFLOW;
      v[i] = 0.004 * Math.sin(i * 0.37);
      for (let k = 0; k < WAYS; k++) flow[i * WAYS + k] = still(k, 1, u[i]!, v[i]!);
    }
  }

  /** Cambia lo que hay en medio: 1, casilla ocupada. */
  fill(solid: Uint8Array): void {
    const { flow, u, v } = this;
    for (let i = 0; i < solid.length; i++) {
      // Lo que queda libre empieza con el aire quieto.
      if (this.solid[i] && !solid[i])
        for (let k = 0; k < WAYS; k++) flow[i * WAYS + k] = WEIGHT[k]!;
      if (solid[i]) u[i] = v[i] = 0;
    }
    this.solid.set(solid);
  }

  step(): void {
    const { columns, rows, solid, flow, next, u, v } = this;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const at = y * columns + x;
        if (solid[at]) continue;
        const own = at * WAYS;
        // Por los bordes entra aire limpio; por la derecha sale el que llega.
        if (x === 0 || y === 0 || y === rows - 1) {
          for (let k = 0; k < WAYS; k++) next[own + k] = still(k, 1, INFLOW, 0);
          u[at] = INFLOW;
          v[at] = 0;
          continue;
        }
        // Desplegado a mano, dirección a dirección: es lo que más se repite de todo el laboratorio.
        const from = x === columns - 1 ? at - 1 : at;
        const here = from * WAYS;
        const below = from - columns;
        const above = from + columns;
        // Lo que viene de algo macizo es lo que rebota en él.
        const f0 = flow[here]!;
        const f1 = solid[from - 1] ? flow[here + 3]! : flow[here - WAYS + 1]!;
        const f2 = solid[below] ? flow[here + 4]! : flow[below * WAYS + 2]!;
        const f3 = solid[from + 1] ? flow[here + 1]! : flow[here + WAYS + 3]!;
        const f4 = solid[above] ? flow[here + 2]! : flow[above * WAYS + 4]!;
        const f5 = solid[below - 1] ? flow[here + 7]! : flow[below * WAYS - WAYS + 5]!;
        const f6 = solid[below + 1] ? flow[here + 8]! : flow[below * WAYS + WAYS + 6]!;
        const f7 = solid[above + 1] ? flow[here + 5]! : flow[above * WAYS + WAYS + 7]!;
        const f8 = solid[above - 1] ? flow[here + 6]! : flow[above * WAYS - WAYS + 8]!;
        const mass = f0 + f1 + f2 + f3 + f4 + f5 + f6 + f7 + f8;
        let right = (f1 + f5 + f8 - f3 - f6 - f7) / mass;
        let up = (f2 + f5 + f6 - f4 - f7 - f8) / mass;
        const speed = Math.sqrt(right * right + up * up);
        // Nunca tan deprisa que la cuenta se rompa.
        if (speed > 0.3) {
          right *= 0.3 / speed;
          up *= 0.3 / speed;
        }
        u[at] = right;
        v[at] = up;
        const usual = 1 - 1.5 * (right * right + up * up);
        const near = mass / 9;
        const wide = mass / 36;
        const r3 = 3 * right;
        const u3 = 3 * up;
        const rise = r3 + u3;
        const fall = r3 - u3;
        const c0 = near * 4 * usual;
        const c1 = near * (usual + r3 + 0.5 * r3 * r3);
        const c3 = near * (usual - r3 + 0.5 * r3 * r3);
        const c2 = near * (usual + u3 + 0.5 * u3 * u3);
        const c4 = near * (usual - u3 + 0.5 * u3 * u3);
        const c5 = wide * (usual + rise + 0.5 * rise * rise);
        const c7 = wide * (usual - rise + 0.5 * rise * rise);
        const c8 = wide * (usual + fall + 0.5 * fall * fall);
        const c6 = wide * (usual - fall + 0.5 * fall * fall);
        // Lo que se retuerce el aire ahí: con mucho, se espesa.
        const d5 = f5 - c5;
        const d6 = f6 - c6;
        const d7 = f7 - c7;
        const d8 = f8 - c8;
        const corners = d5 + d6 + d7 + d8;
        const xx = f1 - c1 + f3 - c3 + corners;
        const yy = f2 - c2 + f4 - c4 + corners;
        const xy = d5 - d6 + d7 - d8;
        const strain = Math.sqrt(xx * xx + 2 * xy * xy + yy * yy);
        const pace = 2 / (RELAXES + Math.sqrt(RELAXES * RELAXES + (EDDIES * strain) / mass));
        next[own] = f0 + (c0 - f0) * pace;
        next[own + 1] = f1 + (c1 - f1) * pace;
        next[own + 2] = f2 + (c2 - f2) * pace;
        next[own + 3] = f3 + (c3 - f3) * pace;
        next[own + 4] = f4 + (c4 - f4) * pace;
        next[own + 5] = f5 - d5 * pace;
        next[own + 6] = f6 - d6 * pace;
        next[own + 7] = f7 - d7 * pace;
        next[own + 8] = f8 - d8 * pace;
      }
    }
    [this.flow, this.next] = [next, flow];
  }

  /** Lo que se mueve el aire en un punto, en casillas por paso, entre las cuatro que lo rodean. */
  at(x: number, y: number, out: { u: number; v: number }): void {
    const { columns, rows, u, v } = this;
    const cx = Math.min(columns - 1.001, Math.max(0, x));
    const cy = Math.min(rows - 1.001, Math.max(0, y));
    const [left, low] = [Math.floor(cx), Math.floor(cy)];
    const [fx, fy] = [cx - left, cy - low];
    const i = low * columns + left;
    const mix = (field: Float32Array) =>
      (field[i]! * (1 - fx) + field[i + 1]! * fx) * (1 - fy) +
      (field[i + columns]! * (1 - fx) + field[i + columns + 1]! * fx) * fy;
    out.u = mix(u);
    out.v = mix(v);
  }
}

const still = (k: number, mass: number, u: number, v: number) => {
  const along = 3 * (EX[k]! * u + EY[k]! * v);
  return WEIGHT[k]! * mass * (1 + along + 0.5 * along * along - 1.5 * (u * u + v * v));
};
