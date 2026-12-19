import type { Vec3 } from '@/core/math';
import { placePart, type Placement } from '@/editor/mounting';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';

/** Tren de engranajes y correa movido por un motor, montado como lo haría el jugador. */
export function createSampleMachine([x, y, z]: Vec3): {
  entities: EntityRecord[];
  connections: ConnectionRecord[];
} {
  const placed: Placement[] = [];
  const put = (
    type: string,
    target: EntityRecord | null,
    point: Vec3,
    options: EntityOptions = {},
  ): EntityRecord => {
    const placement = placePart(
      createEntity(type, options),
      { target, point, normal: [0, 1, 0] },
      { yaw: 0, grid: null },
      placed.map(({ entity }) => entity),
    );
    placed.push(placement);
    return placement.entity;
  };
  const post = (point: Vec3, height: number) =>
    put('primitive.cylinder', null, point, {
      name: 'Soporte',
      anchored: true,
      params: { radius: 0.1, height },
    });

  const motor = put('motor.electric', null, [x, y, z], { params: { speed: 45 } });
  put('mechanics.gear', motor, [x, y + 0.4, z], { name: 'Piñón', params: { teeth: 12 } });
  const gearPost = post([x + 0.84, y, z], 0.405);
  const gear = put('mechanics.gear', gearPost, [x + 0.84, y + 0.405, z], {
    name: 'Corona',
    materialId: 'copper',
    params: { teeth: 30 },
  });
  const [gearX] = gear.transform.position;
  const drive = put('mechanics.pulley', gear, [gearX, y + 0.55, z], { params: { radius: 0.3 } });
  const driveBase = drive.transform.position[1] - 0.06;
  const pulleyPost = post([x + 2.3, y, z], driveBase - y - 0.005);
  const driven = put('mechanics.pulley', pulleyPost, [x + 2.3, driveBase - 0.005, z], {
    params: { radius: 0.2 },
  });

  return {
    entities: placed.map(({ entity }) => entity),
    connections: [
      ...placed.flatMap(({ connection }) => connection ?? []),
      createConnection('belt', drive.id, driven.id),
    ],
  };
}
