import {
  add,
  multiply,
  quatFromEuler,
  rotate,
  subtract,
  ZERO,
  type Quat,
  type Vec3,
} from '@/core/math';

/** Lo que haya entre `min` y `max` se lleva de `from` a `to`, girando `turn` rad alrededor. */
export interface Move {
  readonly min: Vec3;
  readonly max: Vec3;
  readonly from: Vec3;
  readonly to: Vec3;
  readonly turn?: number;
}

// Medidas de cuando se movió cada cosa: no deben cambiar nunca.

/** Hasta la 0.39 las mesas de química y de electrónica estaban en la nave: pasaron a su sala. */
export const TO_ROOMS: readonly Move[] = [
  { min: [9.7, 0.9, 2.6], max: [12.1, 2.9, 8.1], from: ZERO, to: [9.3, 0, 0] },
  { min: [-8.6, 0.9, 5.4], max: [-3.4, 2.9, 8.1], from: ZERO, to: [-10.8, 0, 0] },
];

/** Hasta la 0.41 las salas estaban a los lados. Ahora, al fondo: cada mesa va con su pared. */
export const TO_THE_BACK: readonly Move[] = [
  // Física.
  { min: [-21.4, -0.1, -8.1], max: [-12.2, 4.5, -0.2], from: [-16.8, 0, -8], to: [10.6, 0, -17.3] },
  // Electrónica: la mesa despejada y la otra, que tenía detrás la pared sur.
  {
    min: [-21.4, -0.1, -0.1],
    max: [-12.2, 4.5, 3],
    from: [-16.8, 0, 1.05],
    to: [-6.6, 0, -12.4],
  },
  {
    min: [-21.4, -0.1, 3],
    max: [-12.2, 4.5, 8.1],
    from: [-16.8, 0, 8],
    to: [-6.6, 0, -17.3],
    turn: Math.PI,
  },
  // Química: la mesa despejada y la otra, que tenía detrás la pared este.
  { min: [12.2, -0.1, -0.6], max: [17.5, 4.5, 3.4], from: [16, 0, 1.8], to: [2, 0, -12.4] },
  {
    min: [12.2, -0.1, -0.6],
    max: [21.4, 4.5, 8.1],
    from: [21.3, 0, 5.35],
    to: [2, 0, -17.3],
    turn: Math.PI / 2,
  },
];

/** Las mesas de precisión y de taller pasan a la pared este, que se ve al entrar. */
export const TO_THE_RIGHT: readonly Move[] = [
  {
    min: [-5.8, 0.9, -8.1],
    max: [-0.2, 3.4, -5.4],
    from: [-3, 0, -8],
    to: [12, 0, 4.4],
    turn: -Math.PI / 2,
  },
  {
    min: [-8.6, 0.9, 5.4],
    max: [-3.4, 3.4, 8.1],
    from: [-6, 0, 8],
    to: [12, 0, -0.5],
    turn: Math.PI / 2,
  },
];

interface Piece {
  readonly transform?: {
    readonly position?: readonly number[];
    readonly rotation?: readonly number[];
  };
}
interface Link {
  readonly kind?: string;
  readonly a?: string;
  readonly b?: string | null;
  readonly anchorB?: readonly number[];
}

const turnOf = ({ turn = 0 }: Move) => quatFromEuler(0, turn, 0);
const shift = (point: readonly number[], move: Move) =>
  add(move.to, rotate(turnOf(move), subtract(point as Vec3, move.from)));
/** Los cables y las tuberías se estiran: no obligan a llevarse lo que hay en la otra punta. */
const FLEXIBLE = new Set(['wire', 'cord', 'pipe', 'rope', 'belt', 'spring']);

export function moveBenches<P extends Piece, L extends Link>(
  entities: Readonly<Record<string, P>>,
  connections: Readonly<Record<string, L>>,
  moves: readonly Move[],
): { entities: Record<string, P>; connections: Record<string, L> } {
  const moved = new Map<string, Move>();
  for (const [id, { transform }] of Object.entries(entities)) {
    const at = transform?.position;
    const bench =
      at?.length === 3 &&
      moves.find(({ min, max }) => at.every((v, i) => v >= min[i]! && v <= max[i]!));
    if (bench) moved.set(id, bench);
  }
  const links = Object.values(connections);
  // Lo que está unido a algo que se va, se va también.
  for (let grown = true; grown;) {
    grown = false;
    for (const { kind, a, b } of links) {
      if (!a || !b || FLEXIBLE.has(kind ?? '')) continue;
      const move = moved.get(a) ?? moved.get(b);
      if (move === undefined || (moved.has(a) && moved.has(b))) continue;
      moved.set(a, move).set(b, move);
      grown = true;
    }
  }
  return {
    entities: Object.fromEntries(
      Object.entries(entities).map(([id, piece]) => {
        const move = moved.get(id);
        if (move === undefined) return [id, piece];
        const { position, rotation } = piece.transform!;
        const transform = {
          ...piece.transform,
          position: shift(position!, move),
          ...(move.turn && rotation?.length === 4
            ? { rotation: multiply(turnOf(move), rotation as unknown as Quat) }
            : {}),
        };
        return [id, { ...piece, transform }];
      }),
    ),
    connections: Object.fromEntries(
      Object.entries(connections).map(([id, link]) => {
        // Sujeta al escenario: ese extremo está en coordenadas del mundo.
        const move = link.b === null && link.a ? moved.get(link.a) : undefined;
        const fixed = move !== undefined && link.anchorB;
        return [id, fixed ? { ...link, anchorB: shift(fixed, move) } : link];
      }),
    ),
  };
}
