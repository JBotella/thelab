import { Cholesky } from '@/core/cholesky';

/** Nudos a los que van los dos extremos de una rama. */
export type Nodes = readonly [number, number];

/** Nudo exterior, siempre a potencial cero. */
export const GROUND = -1;

/**
 * Camino entre dos nudos: una conductancia y una fuente de flujo en paralelo. En un circuito el
 * potencial son voltios y el flujo amperios; en una tubería, pascales y m³/s.
 */
export class Branch {
  conductance = 0;
  /** Flujo que introduce por el primer nudo. */
  injected = 0;
  /** Potencial que le suma cada unidad de `input`. */
  ratio = 0;
  /** Resultado de la última solución. */
  voltage = 0;
  inputVoltage = 0;
  current = 0;

  constructor(
    readonly nodes: Nodes,
    readonly input: Nodes = nodes,
  ) {}

  set(conductance: number, injected = 0, ratio = 0): void {
    this.conductance = conductance;
    this.injected = injected;
    this.ratio = ratio;
  }

  /** Fuente de potencial con su resistencia. */
  setSource(voltage: number, resistance: number): void {
    this.set(1 / resistance, voltage / resistance);
  }
}

/**
 * Red resuelta por análisis nodal. Todo se reduce a conductancias y fuentes de flujo, así que la
 * matriz es simétrica y solo se vuelve a factorizar si cambia una conductancia.
 */
export class Network {
  private factor: Cholesky | null = null;
  /** Conductancia y relación de cada rama en la última factorización. */
  private readonly factored: Float64Array;
  private potentials: Float64Array;

  constructor(
    readonly size: number,
    private readonly branches: readonly Branch[],
    /** Conductancia de cada nudo al exterior: lo que está suelto también tiene solución. */
    private readonly leak: number,
  ) {
    this.factored = new Float64Array(branches.length * 2);
    this.potentials = new Float64Array(size);
  }

  potentialOf(node: number): number {
    return node === GROUND ? 0 : this.potentials[node]!;
  }

  /** Actualiza las ramas. Devuelve si ha cambiado alguna conductancia. */
  solve(): boolean {
    const { branches, factored } = this;
    const changed =
      !this.factor ||
      branches.some((b, i) => b.conductance !== factored[i * 2] || b.ratio !== factored[i * 2 + 1]);
    if (changed) this.factor = this.factorize();
    const injected = new Float64Array(this.size);
    for (const { nodes, injected: flow } of branches) {
      if (nodes[0] !== GROUND) injected[nodes[0]]! += flow;
      if (nodes[1] !== GROUND) injected[nodes[1]]! -= flow;
    }
    this.potentials = this.factor!.solve(injected);
    for (const branch of branches) {
      const { nodes, input, ratio, conductance } = branch;
      branch.voltage = this.potentialOf(nodes[0]) - this.potentialOf(nodes[1]);
      branch.inputVoltage = this.potentialOf(input[0]) - this.potentialOf(input[1]);
      branch.current =
        (branch.voltage - branch.inputVoltage * ratio) * conductance - branch.injected;
    }
    return changed;
  }

  /** Resistencia equivalente de toda la red entre dos nudos, en el último estado resuelto. */
  resistanceBetween([first, second]: Nodes): number {
    const probe = new Float64Array(this.size);
    if (first !== GROUND) probe[first]! += 1;
    if (second !== GROUND) probe[second]! -= 1;
    const response = this.factor!.solve(probe);
    return (first === GROUND ? 0 : response[first]!) - (second === GROUND ? 0 : response[second]!);
  }

  private factorize(): Cholesky {
    const { size } = this;
    const matrix = new Float64Array(size * size);
    for (let i = 0; i < size; i++) matrix[i * size + i] = this.leak;
    this.branches.forEach(({ nodes, input, conductance, ratio }, index) => {
      this.factored[index * 2] = conductance;
      this.factored[index * 2 + 1] = ratio;
      if (conductance === 0) return;
      // Por la rama pasa un flujo proporcional a una combinación de potenciales. Sumar su
      // producto consigo misma mantiene la matriz simétrica y conserva la potencia.
      const weights = [
        [nodes[0], 1],
        [nodes[1], -1],
        ...(ratio === 0 ? [] : [[input[0], -ratio] as const, [input[1], ratio] as const]),
      ] as const;
      for (const [i, wi] of weights) {
        if (i === GROUND) continue;
        for (const [j, wj] of weights) {
          if (j !== GROUND) matrix[i * size + j]! += conductance * wi * wj;
        }
      }
    });
    return new Cholesky(matrix, size);
  }
}
