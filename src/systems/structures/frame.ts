/**
 * Estructuras planas de barras unidas en nudos, por el método de la rigidez: cada nudo puede moverse
 * en horizontal y en vertical, y girar. Las barras son rectas, y trabajan a lo largo y a flexión.
 */
export interface Joint {
  readonly x: number;
  readonly y: number;
  /** Lo que no puede hacer: moverse en horizontal o en vertical. */
  readonly fixed?: readonly [x: boolean, y: boolean];
}
export interface Bar {
  readonly a: number;
  readonly b: number;
  /** m² de sección, m⁴ de inercia y m del centro a la fibra más alejada. */
  readonly area: number;
  readonly inertia: number;
  readonly edge: number;
  /** Cómo se llama al explicar cuál ha fallado. */
  readonly name: string;
}
/** Lo que aguanta un material, en Pa, y lo que se estira. */
export interface Stuff {
  readonly young: number;
  readonly yields: number;
}
/** Lo que lleva una barra: N a lo largo, positivos si tiran de ella, y N·m en sus dos extremos. */
export interface Force {
  readonly axial: number;
  readonly bending: number;
}
export interface Solution {
  /** m que se mueve cada nudo: x e y. */
  readonly moves: readonly (readonly [number, number])[];
  readonly forces: readonly Force[];
}

const lengthOf = (joints: readonly Joint[], { a, b }: Bar) =>
  Math.hypot(joints[b]!.x - joints[a]!.x, joints[b]!.y - joints[a]!.y);

/** Resuelve un sistema por eliminación de Gauss; null si la estructura no se sostiene. */
function solve(matrix: number[][], right: number[]): number[] | null {
  const n = right.length;
  const scale = Math.max(...matrix.map((row, i) => Math.abs(row[i]!)));
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let k = i + 1; k < n; k++)
      if (Math.abs(matrix[k]![i]!) > Math.abs(matrix[pivot]![i]!)) pivot = k;
    if (Math.abs(matrix[pivot]![i]!) < scale * 1e-12) return null;
    [matrix[i], matrix[pivot]] = [matrix[pivot]!, matrix[i]!];
    [right[i], right[pivot]] = [right[pivot]!, right[i]!];
    const row = matrix[i]!;
    for (let k = i + 1; k < n; k++) {
      const factor = matrix[k]![i]! / row[i]!;
      if (factor === 0) continue;
      for (let j = i; j < n; j++) matrix[k]![j]! -= factor * row[j]!;
      right[k]! -= factor * right[i]!;
    }
  }
  const out = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = right[i]!;
    for (let j = i + 1; j < n; j++) sum -= matrix[i]![j]! * out[j]!;
    out[i] = sum / matrix[i]![i]!;
  }
  return out;
}

/** `loads`: N hacia abajo en cada nudo. null si no se sostiene. */
export function solveFrame(
  joints: readonly Joint[],
  bars: readonly Bar[],
  { young }: Stuff,
  loads: readonly number[],
): Solution | null {
  const size = joints.length * 3;
  const matrix = Array.from({ length: size }, () => new Array<number>(size).fill(0));
  const right = new Array<number>(size).fill(0);
  loads.forEach((load, i) => (right[i * 3 + 1] = -load));
  /** Rigidez de una barra en sus propios ejes: a lo largo, de través y giro. */
  const own = bars.map((bar) => {
    const long = lengthOf(joints, bar);
    const [c, s] = [
      (joints[bar.b]!.x - joints[bar.a]!.x) / long,
      (joints[bar.b]!.y - joints[bar.a]!.y) / long,
    ];
    const [ea, ei] = [(young * bar.area) / long, young * bar.inertia];
    const [k12, k6, k4, k2] = [
      (12 * ei) / long ** 3,
      (6 * ei) / long ** 2,
      (4 * ei) / long,
      (2 * ei) / long,
    ];
    const local = [
      [ea, 0, 0, -ea, 0, 0],
      [0, k12, k6, 0, -k12, k6],
      [0, k6, k4, 0, -k6, k2],
      [-ea, 0, 0, ea, 0, 0],
      [0, -k12, -k6, 0, k12, -k6],
      [0, k6, k2, 0, -k6, k4],
    ];
    const turn = [
      [c, s, 0, 0, 0, 0],
      [-s, c, 0, 0, 0, 0],
      [0, 0, 1, 0, 0, 0],
      [0, 0, 0, c, s, 0],
      [0, 0, 0, -s, c, 0],
      [0, 0, 0, 0, 0, 1],
    ];
    const at = [0, 1, 2].map((k) => bar.a * 3 + k).concat([0, 1, 2].map((k) => bar.b * 3 + k));
    return { local, turn, at };
  });
  for (const { local, turn, at } of own)
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 6; j++) {
        let sum = 0;
        for (let p = 0; p < 6; p++)
          for (let q = 0; q < 6; q++) sum += turn[p]![i]! * local[p]![q]! * turn[q]![j]!;
        matrix[at[i]!]![at[j]!]! += sum;
      }
  const hold = (index: number) => {
    for (let k = 0; k < size; k++) matrix[index]![k] = matrix[k]![index] = 0;
    matrix[index]![index] = young * bars[0]!.area;
    right[index] = 0;
  };
  joints.forEach(({ fixed }, i) => {
    if (fixed?.[0]) hold(i * 3);
    if (fixed?.[1]) hold(i * 3 + 1);
    // Un nudo del que ya no sale ninguna barra.
    if (!bars.some(({ a, b }) => a === i || b === i)) for (const k of [0, 1, 2]) hold(i * 3 + k);
  });
  const moved = solve(matrix, right);
  if (!moved) return null;
  return {
    moves: joints.map((_, i) => [moved[i * 3]!, moved[i * 3 + 1]!]),
    forces: own.map(({ local, turn, at }) => {
      const along = turn.map((row) => row.reduce((sum, n, j) => sum + n * moved[at[j]!]!, 0));
      const end = local.map((row) => row.reduce((sum, n, j) => sum + n * along[j]!, 0));
      return { axial: end[3]!, bending: Math.max(Math.abs(end[2]!), Math.abs(end[5]!)) };
    }),
  };
}

export type Failure = 'tension' | 'compression' | 'bending' | 'buckling';
/** Parte de lo que aguanta que está usando una barra, y por dónde cedería. */
export function strainOn(
  joints: readonly Joint[],
  bar: Bar,
  { axial, bending }: Force,
  { young, yields }: Stuff,
): { readonly used: number; readonly by: Failure } {
  const [straight, bent] = [Math.abs(axial) / bar.area, (bending * bar.edge) / bar.inertia];
  const used = (straight + bent) / yields;
  // Euler: una barra larga y fina se dobla de lado mucho antes de aplastarse.
  const euler = (Math.PI ** 2 * young * bar.inertia) / lengthOf(joints, bar) ** 2;
  const buckles = axial < 0 ? -axial / euler : 0;
  if (buckles > used) return { used: buckles, by: 'buckling' };
  return { used, by: bent > straight ? 'bending' : axial > 0 ? 'tension' : 'compression' };
}
