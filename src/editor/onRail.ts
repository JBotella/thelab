import { compose, inverse, quatFromEuler, type Transform } from '@/core/math';
import { clamp } from '@/core/math';
import { fitsRail, RAIL, RAIL_END, sledHeight } from '@/entities/mechanics/sled';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';

/** m a cada lado de la vía desde los que se encarrila lo que se suelta. */
const NEAR = 2;
const HIGHEST = 3;
/** m libres en cada punta. */
const ENDS = 4;

export const isSled = (entity: EntityRecord) =>
  getPart(entity.type).vehicle?.(entity.params).onRails === true;

/** Una vagoneta de ese tamaño, encarrilada a esa altura de la vía. */
export const seatAt = (size: number, z: number): Transform => ({
  position: [RAIL.x, sledHeight(size), clamp(z, RAIL.from + ENDS, RAIL_END - ENDS)],
  rotation: quatFromEuler(0, Math.PI, 0),
});

/** Todas las piezas, llevadas como un bloque para que `from` quede en `to`. */
export function carryTo(
  pieces: readonly EntityRecord[],
  from: Transform,
  to: Transform,
): EntityRecord[] {
  const back = inverse(from);
  return pieces.map((piece) => ({
    ...piece,
    transform: piece.transform === from ? to : compose(to, compose(back, piece.transform)),
  }));
}

/** Si entre lo que se ha movido hay una vagoneta cerca de la vía, encaja en ella con lo que lleva. */
export function putOnRail(pieces: readonly EntityRecord[]): readonly EntityRecord[] {
  const sled = pieces.find((piece) => {
    const [x, y, z] = piece.transform.position;
    return (
      isSled(piece) &&
      fitsRail(piece.params.size!) &&
      Math.abs(x - RAIL.x) < NEAR &&
      y < HIGHEST &&
      z > RAIL.from - ENDS &&
      z < RAIL_END + ENDS
    );
  });
  if (!sled) return pieces;
  const seat = seatAt(sled.params.size!, sled.transform.position[2]);
  const off = Math.hypot(...seat.position.map((n, i) => n - sled.transform.position[i]!));
  const turned = Math.abs(
    seat.rotation.reduce((sum, n, i) => sum + n * sled.transform.rotation[i]!, 0),
  );
  if (off < 1e-4 && turned > 1 - 1e-7) return pieces;
  return carryTo(pieces, sled.transform, seat);
}
