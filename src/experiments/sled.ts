import { compose, IDENTITY, type Transform } from '@/core/math';
import { placePart } from '@/editor/mounting';
import type { ConnectionRecord } from '@/entities/connections';
import { SLED_SIZE } from '@/entities/mechanics/sled';
import { createEntity, getPart } from '@/entities/registry';
import type { EntityRecord, PartParams } from '@/entities/types';

/** Los que trae: unos 500 km/h entre los dos. */
const ROCKET: PartParams = { height: 1.1, radius: 0.1, thrust: 9000, propellant: 16 };

/** Una vagoneta con tantos cohetes iguales, repartidos a lo ancho de su plataforma. */
export function createSled(transform: Transform, count = 2, params = ROCKET) {
  const sled = createEntity('vehicle.sled', { transform });
  const { deck } = getPart(sled.type).vehicle!(sled.params);
  const entities: EntityRecord[] = [sled];
  const connections: ConnectionRecord[] = [];
  for (let i = 0; i < count; i++) {
    const across = ((i + 0.5) / count - 0.5) * deck.width;
    const at = [across, deck.at[1], deck.at[2]] as const;
    const { position: point } = compose(transform, { position: at, rotation: IDENTITY });
    const hit = { target: sled, point, normal: [0, 1, 0] } as const;
    const rocket = createEntity('motor.rocket', { params });
    const placed = placePart(rocket, hit, { yaw: 0, grid: null }, entities);
    entities.push(placed.entity);
    connections.push(placed.connection!);
  }
  return { sled, entities, connections };
}
createSled.size = SLED_SIZE;
