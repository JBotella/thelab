import { compose, IDENTITY, type Transform, type Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import type { ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';

/** m del centro del coche al medio de su plataforma, por arriba. */
const DECK: Vec3 = [0, -0.198, 0.737];
/** m del centro del coche al suelo. */
export const CAR_HEIGHT = 0.451;

/** Coloca algo en un coche, como al soltarlo ahí con el ratón. `at`: respecto a su plataforma. */
export function loadOn(
  car: EntityRecord,
  type: string,
  options: EntityOptions = {},
  at: Vec3 = [0, 0, 0],
): { piece: EntityRecord; link: ConnectionRecord } {
  const place = (position: Vec3) => compose(car.transform, { position, rotation: IDENTITY });
  const point = place([DECK[0] + at[0], DECK[1] + at[1], DECK[2] + at[2]]).position;
  const { entity, connection } = placePart(
    createEntity(type, options),
    { target: car, point, normal: [0, 1, 0] },
    { yaw: 0, grid: null },
    [car],
  );
  return { piece: entity, link: connection! };
}

/** Un coche con un motor de gasolina ya puesto. */
export function createPetrolCar(transform: Transform, engine: EntityOptions = {}) {
  const car = createEntity('vehicle.kart', { transform });
  const params = { speed: 3000, torque: 45, ...engine.params };
  const { piece, link } = loadOn(car, 'motor.combustion', { ...engine, params });
  return { entities: [car, piece], connections: [link], car, engine: piece };
}
