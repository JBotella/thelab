import type { Vec3 } from '@/core/math';
import type { ConnectionId } from '@/entities/connections';
import type { EntityId } from '@/entities/types';
import type { AssemblyIndex, Coupling } from './transmission';

/** Dos piezas se aprietan y se frenan. */
export interface Rub {
  readonly kind: 'rub';
  readonly a: EntityId;
  /** null: el suelo, una pared o una mesa del laboratorio. */
  readonly b: EntityId | null;
  /** Dónde se tocan, en el mundo. */
  readonly point: Vec3;
}

/** Transmisiones en círculo que piden a una misma rueda dos giros distintos. */
export interface Clash {
  readonly kind: 'clash';
  readonly wheels: readonly EntityId[];
  readonly belts: readonly ConnectionId[];
  /** También hay ruedas que engranan. */
  readonly geared: boolean;
  /** Le piden girar en los dos sentidos. Si no, a dos velocidades. */
  readonly opposite: boolean;
}

/** Un cilindro no tiene fuerza para mover lo que lleva montado. */
export interface Overload {
  readonly kind: 'overload';
  readonly cylinder: EntityId;
  readonly load: EntityId;
  /** N con los que empuja. */
  readonly force: number;
}

/** Por qué no puede moverse un mecanismo. */
export type Jam = Rub | Clash | Overload;

export function jammedPieces(jam: Jam): readonly EntityId[] {
  switch (jam.kind) {
    case 'clash':
      return jam.wheels;
    case 'overload':
      return [jam.cylinder, jam.load];
    case 'rub':
      return jam.b === null ? [jam.a] : [jam.a, jam.b];
  }
}

/** Diferencia relativa entre dos velocidades que ya no se debe al redondeo. */
const TOLERANCE = 1e-6;

interface Step {
  readonly from: AssemblyIndex;
  readonly to: AssemblyIndex;
  /** Vueltas de `to` por cada una de `from`. */
  readonly ratio: number;
  readonly coupling: Coupling;
}

/** Cómo se llega a un conjunto desde el primero de su tren. */
interface Reached {
  readonly ratio: number;
  readonly path: readonly Coupling[];
}

/**
 * Busca los círculos que no pueden girar. Recorre cada tren desde uno de sus conjuntos anotando
 * cuánto giraría cada uno; si por otro camino sale un giro distinto, ahí está la contradicción.
 */
export function findClashes(couplings: readonly Coupling[]): Clash[] {
  const clashes: Clash[] = [];
  // Los giros solo se pueden comparar si se miden respecto a un mismo soporte.
  const carriers = new Set(couplings.map(({ a }) => a.carrier));
  for (const carrier of carriers) {
    const steps = couplings
      .filter(({ a, b }) => a.carrier === carrier && b.carrier === carrier)
      .flatMap((coupling): Step[] => {
        const { a, b, sense } = coupling;
        const ratio = (sense * a.radius) / b.radius;
        return [
          { from: a.body, to: b.body, ratio, coupling },
          { from: b.body, to: a.body, ratio: 1 / ratio, coupling },
        ];
      });
    const reached = new Map<AssemblyIndex, Reached>();
    const used = new Set<Coupling>();
    for (const { from: start } of steps) {
      if (reached.has(start)) continue;
      reached.set(start, { ratio: 1, path: [] });
      const queue = [start];
      for (const current of queue) {
        const here = reached.get(current)!;
        for (const { from, to, ratio, coupling } of steps) {
          if (from !== current || used.has(coupling)) continue;
          used.add(coupling);
          const expected = here.ratio * ratio;
          const other = reached.get(to);
          if (!other) {
            reached.set(to, { ratio: expected, path: [...here.path, coupling] });
            queue.push(to);
          } else if (Math.abs(expected / other.ratio - 1) > TOLERANCE) {
            clashes.push(
              clashOf([...circle(here.path, other.path), coupling], expected / other.ratio),
            );
          }
        }
      }
    }
  }
  return clashes;
}

/** Los dos caminos sin el tramo que comparten. */
const circle = (a: readonly Coupling[], b: readonly Coupling[]) => [
  ...a.filter((coupling) => !b.includes(coupling)),
  ...b.filter((coupling) => !a.includes(coupling)),
];

const clashOf = (couplings: readonly Coupling[], disagreement: number): Clash => ({
  kind: 'clash',
  wheels: [...new Set(couplings.flatMap(({ a, b }) => [a.wheel, b.wheel]))],
  belts: couplings.flatMap(({ belt }) => belt ?? []),
  geared: couplings.some(({ belt }) => belt === null),
  opposite: disagreement < 0,
});
