import { compose, inverse, quatFromEuler, type Transform } from '@/core/math';
import { clamp } from '@/core/math';
import {
  fitsRail,
  RAIL,
  railEnd,
  railNear,
  RAILS,
  sledHeight,
  type Rail,
} from '@/entities/mechanics/sled';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';

/** m a cada lado de la vía desde los que se encarrila lo que se suelta. */
const NEAR = 2;
const HIGHEST = 3;
/** m libres en cada punta. */
const ENDS = 4;

export const isSled = (entity: EntityRecord) =>
  getPart(entity.type).vehicle?.(entity.params).onRails === true;

/** Una vagoneta de ese tamaño, encarrilada en ese punto de la vía. */
export const seatAt = (size: number, z: number, rail: Rail = RAILS[0]): Transform => ({
  position: [rail.x, sledHeight(size), clamp(z, RAIL.from + ENDS, railEnd(rail) - ENDS)],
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
    const { position } = piece.transform;
    return (
      isSled(piece) &&
      fitsRail(piece.params.size!) &&
      railNear(position, NEAR) !== null &&
      position[1] < HIGHEST
    );
  });
  if (!sled) return pieces;
  const { position } = sled.transform;
  const seat = seatAt(sled.params.size!, position[2], railNear(position, NEAR)!);
  const off = Math.hypot(...seat.position.map((n, i) => n - sled.transform.position[i]!));
  const turned = Math.abs(
    seat.rotation.reduce((sum, n, i) => sum + n * sled.transform.rotation[i]!, 0),
  );
  if (off < 1e-4 && turned > 1 - 1e-7) return pieces;
  return carryTo(pieces, sled.transform, seat);
}
