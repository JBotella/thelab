import { boundsOf, extentAlong } from '@/core/geometry';
import {
  add,
  IDENTITY_TRANSFORM,
  invert,
  multiply,
  quatFromEuler,
  rotate,
  scale,
  snap,
  subtract,
  type Quat,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { getEntityShapes } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';

export interface SurfaceHit {
  readonly point: Vec3;
  readonly normal: Vec3;
  /** Pieza golpeada, o null si es el escenario. */
  readonly target: EntityRecord | null;
  /** Es la persiana o sus mandos: se mueve, así que ahí no se construye. */
  readonly onDoor?: boolean;
  /** Lo mismo, con la puerta de la valla. */
  readonly onGate?: boolean;
}

/**
 * Transformación con la que una pieza nueva queda apoyada en una superficie.
 *
 * Trabaja en el sistema de referencia de la pieza de destino: así la nueva hereda su giro y
 * la cuadrícula parte de su esquina, y quedan enrasadas aunque la de debajo esté inclinada.
 */
export function placeOnSurface(
  shapes: readonly PlacedShape[],
  { point, normal, target }: SurfaceHit,
  { yaw, grid, keep }: { yaw: number; grid: number | null; keep?: Quat },
): Transform {
  const frame = target?.transform ?? IDENTITY_TRANSFORM;
  const toLocal = invert(frame.rotation);
  const localPoint = rotate(toLocal, subtract(point, frame.position));
  const localNormal = rotate(toLocal, normal);
  const turn = quatFromEuler(0, yaw, 0);
  // La que ya estaba colocada conserva su orientación.
  const rotation = keep ? multiply(toLocal, multiply(turn, keep)) : turn;

  const contact = extentAlong(shapes, rotation, scale(localNormal, -1));
  let position = add(localPoint, scale(localNormal, contact));

  const facing = localNormal.findIndex((component) => Math.abs(component) > 0.999);
  // En superficies curvas no hay cuadrícula posible: basta con apoyarla.
  if (grid !== null && facing !== -1) {
    const { min } = boundsOf(shapes, { position: [0, 0, 0], rotation });
    const origin: Vec3 = target ? boundsOf(getEntityShapes(target)).min : [0, 0, 0];
    // Se ajusta el borde y no el centro, para que los cantos coincidan con las líneas.
    position = position.map((value, axis) =>
      axis === facing
        ? value
        : snap(value + min[axis as 0], grid, origin[axis as 0]) - min[axis as 0],
    ) as unknown as Vec3;
  }
  return {
    position: add(frame.position, rotate(frame.rotation, position)),
    rotation: multiply(frame.rotation, rotation),
  };
}
