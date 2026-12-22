import type { Vec3 } from '@/core/math';

/**
 * Hasta la 0.39 las mesas de química y de electrónica estaban en la nave. Ahora tienen su sala: lo
 * que hubiera en ellas se va con ellas. Son medidas de entonces, y no deben cambiar nunca.
 */
const MOVED: readonly { readonly min: Vec3; readonly max: Vec3; readonly by: number }[] = [
  // Química: de la pared este de la nave a la de su sala.
  { min: [9.7, 0.9, 2.6], max: [12.1, 2.9, 8.1], by: 9.3 },
  // Electrónica: de la pared sur de la nave a la de su sala.
  { min: [-8.6, 0.9, 5.4], max: [-3.4, 2.9, 8.1], by: -10.8 },
];

interface Piece {
  readonly transform?: { readonly position?: readonly number[] };
}
interface Link {
  readonly kind?: string;
  readonly a?: string;
  readonly b?: string | null;
  readonly anchorB?: readonly number[];
}

const shift = (point: readonly number[], by: number) => [point[0]! + by, ...point.slice(1)];
/** Los cables y las tuberías se estiran: no obligan a llevarse lo que hay en la otra punta. */
const FLEXIBLE = new Set(['wire', 'cord', 'pipe', 'rope', 'belt', 'spring']);

export function moveBenches<P extends Piece, L extends Link>(
  entities: Readonly<Record<string, P>>,
  connections: Readonly<Record<string, L>>,
): { entities: Record<string, P>; connections: Record<string, L> } {
  const moved = new Map<string, number>();
  for (const [id, { transform }] of Object.entries(entities)) {
    const at = transform?.position;
    const bench =
      at?.length === 3 &&
      MOVED.find(({ min, max }) => at.every((v, i) => v >= min[i]! && v <= max[i]!));
    if (bench) moved.set(id, bench.by);
  }
  const links = Object.values(connections);
  // Lo que está unido a algo que se va, se va también.
  for (let grown = true; grown;) {
    grown = false;
    for (const { kind, a, b } of links) {
      if (!a || !b || FLEXIBLE.has(kind ?? '')) continue;
      const by = moved.get(a) ?? moved.get(b);
      if (by === undefined || (moved.has(a) && moved.has(b))) continue;
      moved.set(a, by).set(b, by);
      grown = true;
    }
  }
  return {
    entities: Object.fromEntries(
      Object.entries(entities).map(([id, piece]) => {
        const by = moved.get(id);
        if (by === undefined) return [id, piece];
        const position = shift(piece.transform!.position!, by);
        return [id, { ...piece, transform: { ...piece.transform, position } }];
      }),
    ),
    connections: Object.fromEntries(
      Object.entries(connections).map(([id, link]) => {
        // Sujeta al escenario: ese extremo está en coordenadas del mundo.
        const by = link.b === null && link.a ? moved.get(link.a) : undefined;
        const fixed = by !== undefined && link.anchorB;
        return [id, fixed ? { ...link, anchorB: shift(fixed, by) } : link];
      }),
    ),
  };
}
