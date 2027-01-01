import { boundsOf } from '@/core/geometry';
import { invert, rotate } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { LevelPiece } from './types';

/** m de lado de cada casilla del índice. */
const CELL = 8;
/** Entre qué alturas estorba algo a una mata. */
const [LOW, HIGH] = [-0.05, 1.2];
/** m que se aparta la hierba de lo que hay. */
const EDGE = 0.12;

/** Si ese punto queda debajo de una forma, vista desde arriba. */
function covers({ shape, position, rotation }: PlacedShape, x: number, z: number): boolean {
  const isUpright = Math.abs(rotation[0]) < 1e-4 && Math.abs(rotation[2]) < 1e-4;
  const [dx, , dz] = rotate(invert(rotation), [x - position[0], 0, z - position[2]]);
  if (isUpright && shape.kind === 'box')
    return Math.abs(dx) < shape.width / 2 + EDGE && Math.abs(dz) < shape.depth / 2 + EDGE;
  if (isUpright && (shape.kind === 'cylinder' || shape.kind === 'tube'))
    return Math.hypot(dx, dz) < shape.radius + EDGE;
  // De lo inclinado basta con su caja, que ya se ha mirado.
  return true;
}

/** Dice dónde hay hierba a la vista: donde no hay suelo, camino ni nada del escenario encima. */
export function createGroundCover(
  pieces: readonly LevelPiece[],
): (x: number, z: number) => boolean {
  const cells = new Map<string, PlacedShape[]>();
  const boxes = new Map<PlacedShape, readonly [number, number, number, number]>();
  for (const { materialId, shapes } of pieces) {
    if (materialId === 'lab-grass') continue;
    for (const one of shapes) {
      const { min, max } = boundsOf([one]);
      if (max[1] < LOW || min[1] > HIGH) continue;
      boxes.set(one, [min[0] - EDGE, max[0] + EDGE, min[2] - EDGE, max[2] + EDGE]);
      for (let i = Math.floor((min[0] - EDGE) / CELL); i <= (max[0] + EDGE) / CELL; i++) {
        for (let j = Math.floor((min[2] - EDGE) / CELL); j <= (max[2] + EDGE) / CELL; j++) {
          const key = `${i},${j}`;
          const own = cells.get(key);
          if (own) own.push(one);
          else cells.set(key, [one]);
        }
      }
    }
  }
  return (x, z) =>
    !cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.some((one) => {
      const [west, east, north, south] = boxes.get(one)!;
      return x > west && x < east && z > north && z < south && covers(one, x, z);
    });
}
