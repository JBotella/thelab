/**
 * Factorización de una matriz simétrica definida positiva, por filas. Se factoriza una vez y se
 * resuelve muchas: lo primero cuesta n³ y lo segundo solo n².
 */
export class Cholesky {
  private readonly lower: Float64Array;

  constructor(
    matrix: Float64Array,
    private readonly size: number,
  ) {
    const l = new Float64Array(matrix);
    for (let j = 0; j < size; j++) {
      for (let i = j; i < size; i++) {
        let sum = l[i * size + j]!;
        for (let k = 0; k < j; k++) sum -= l[i * size + k]! * l[j * size + k]!;
        if (i > j) l[i * size + j] = sum / l[j * size + j]!;
        else if (sum > 0) l[j * size + j] = Math.sqrt(sum);
        else throw new Error('La matriz no es definida positiva');
      }
    }
    this.lower = l;
  }

  solve(right: Float64Array): Float64Array {
    const { lower: l, size } = this;
    const x = new Float64Array(right);
    for (let i = 0; i < size; i++) {
      let sum = x[i]!;
      for (let k = 0; k < i; k++) sum -= l[i * size + k]! * x[k]!;
      x[i] = sum / l[i * size + i]!;
    }
    for (let i = size - 1; i >= 0; i--) {
      let sum = x[i]!;
      for (let k = i + 1; k < size; k++) sum -= l[k * size + i]! * x[k]!;
      x[i] = sum / l[i * size + i]!;
    }
    return x;
  }
}
