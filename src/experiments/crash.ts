import { compose, IDENTITY, type Transform } from '@/core/math';
import { placePart } from '@/editor/mounting';
import type { ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';

/** m del centro del coche al suelo. */
export const CAR_HEIGHT = 0.451;

/** Un coche con un maniquí atado al asiento, como al soltarlo con el ratón. */
export function createCrashCar(transform: Transform): {
  readonly car: EntityRecord;
  readonly dummy: EntityRecord;
  readonly entities: EntityRecord[];
  readonly connections: ConnectionRecord[];
} {
  const car = createEntity('vehicle.kart', {
    name: 'Coche de pruebas',
    transform,
    // Con morro para aplastar, como los de verdad.
    params: { crumple: 1 },
  });
  const { position: point } = compose(transform, { position: [0, 0.05, 0], rotation: IDENTITY });
  const template = createEntity('ballistics.dummy', {
    name: 'Maniquí de choques',
    params: { posture: 1 },
  });
  const hit = { target: car, point, normal: [0, 1, 0] } as const;
  const { entity: dummy, connection } = placePart(template, hit, { yaw: 0, grid: null }, [car]);
  return { car, dummy, entities: [car, dummy], connections: [connection!] };
}
