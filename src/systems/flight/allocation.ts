import { add, cross, dot, scale, type Vec3 } from '@/core/math';

/** Un rotor visto desde el centro de masas de lo que levanta, en ejes del mundo. */
export interface RotorSite {
  readonly arm: Vec3;
  /** Hacia dónde empuja; unitario. */
  readonly axis: Vec3;
  /** 1 si gira a derechas vista desde atrás; si no, -1. */
  readonly sense: number;
  /** N que puede dar ahora. */
  readonly most: number;
  /** N·m con los que hace girar la máquina por cada N que empuja. */
  readonly twist: number;
}

/** Lo que importa no volcar y no dar vueltas, frente a sostenerse. */
const UPRIGHT = 3;
const STEADY = 0.05;
/** Entre dos repartos que valen igual, el que menos esfuerza a los rotores. */
const EASE = 1e-4;

/** Resuelve A·x = b, con A simétrica y positiva. */
function solve(rows: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const a = rows.map((row, i) => [...row, rhs[i]!]);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const factor = a[j]![i]! / a[i]![i]!;
      for (let k = i; k <= n; k++) a[j]![k]! -= factor * a[i]![k]!;
    }
  }
  const x = rhs.map(() => 0);
  for (let i = n - 1; i >= 0; i--) {
    let left = a[i]![n]!;
    for (let k = i + 1; k < n; k++) left -= a[i]![k]! * x[k]!;
    x[i] = left / a[i]![i]!;
  }
  return x;
}

/**
 * N que ha de dar cada rotor para sumar una fuerza `lift` hacia `up` y un par `torque`. Si no pueden
 * con todo, primero no volcar, luego sostenerse y, al final, no dar vueltas.
 */
export function shareThrust(
  rotors: readonly RotorSite[],
  up: Vec3,
  lift: number,
  torque: Vec3,
): number[] {
  if (rotors.length === 0) return [];
  const reach = Math.max(0.05, ...rotors.map(({ arm }) => Math.hypot(...cross(up, arm))));
  const twist = Math.max(1e-4, ...rotors.map((rotor) => rotor.twist));
  // El par de lado, en tres ejes: el que va con `up` cuenta aparte.
  const split = (moment: Vec3) => {
    const turning = dot(moment, up);
    const tipping = add(moment, scale(up, -turning));
    return [...scale(tipping, UPRIGHT / reach), (turning * STEADY) / twist];
  };
  const goal = [lift, ...split(torque)];
  const effects = rotors.map(({ arm, axis, sense, twist: own }) => [
    dot(axis, up),
    ...split(add(cross(arm, axis), scale(axis, -sense * own))),
  ]);
  const result = rotors.map(() => 0);
  let free = rotors.map((_, i) => i).filter((i) => rotors[i]!.most > 0);
  // El que no puede dar lo suyo se queda en su tope, y lo que falta se reparte entre los demás.
  while (free.length > 0) {
    const lacking = goal.map((n, row) =>
      rotors.reduce(
        (left, _, i) => (free.includes(i) ? left : left - effects[i]![row]! * result[i]!),
        n,
      ),
    );
    const product = (a: readonly number[], b: readonly number[]) =>
      a.reduce((sum, n, i) => sum + n * b[i]!, 0);
    const found = solve(
      free.map((i) => free.map((j) => product(effects[i]!, effects[j]!) + (i === j ? EASE : 0))),
      free.map((i) => product(effects[i]!, lacking)),
    );
    const excess = found.map((n, k) => Math.max(-n, n - rotors[free[k]!]!.most));
    const worst = excess.reduce((best, n, k) => (n > excess[best]! ? k : best), 0);
    if (excess[worst]! <= 1e-6) {
      free.forEach((i, k) => (result[i] = Math.max(0, found[k]!)));
      break;
    }
    const stuck = free[worst]!;
    result[stuck] = found[worst]! < 0 ? 0 : rotors[stuck]!.most;
    free = free.filter((i) => i !== stuck);
  }
  return result;
}
