import { add, compose, IDENTITY, type Transform } from '@/core/math';
import { placePart } from '@/editor/mounting';
import type { ConnectionRecord } from '@/entities/connections';
import { RAILS, SLED_SIZE } from '@/entities/mechanics/sled';
import { createEntity, getPart } from '@/entities/registry';
import type { EntityRecord, PartParams } from '@/entities/types';

/** Los que trae: unos 500 km/h entre los dos. */
const ROCKET: PartParams = { height: 1.1, radius: 0.1, ...RAILS[0].rocket };

/** Los que caben, en dos pisos como mucho. */
const MOST_ROCKETS = 10;

/** Un motor de los que empujan: cohete o reactor. */
export interface Thruster {
  readonly type: string;
  readonly params: PartParams;
}
export const ROCKET_TYPE = 'motor.rocket';
export const JET_TYPE = 'motor.jet';

/** Cuántos cohetes de ese grosor caben en la plataforma. */
export function roomFor(sled: EntityRecord, radius: number): number {
  const { deck } = getPart(sled.type).vehicle!(sled.params);
  return Math.min(MOST_ROCKETS, 2 * Math.max(1, Math.floor(deck.width / (2 * radius) + 1e-6)));
}

/** Cohetes repartidos a lo ancho de la plataforma; los que no caben abajo, encima. */
export function loadRockets(sled: EntityRecord, all: readonly Thruster[]) {
  const { deck } = getPart(sled.type).vehicle!(sled.params);
  const widest = Math.max(...all.map(({ params }) => params.radius!));
  const row = roomFor(sled, widest) / 2;
  const bottom = Math.min(all.length, Math.max(row, Math.ceil(all.length / 2)));
  const entities: EntityRecord[] = [];
  const connections: ConnectionRecord[] = [];
  all.forEach(({ type, params }, i) => {
    const isAbove = i >= bottom;
    const [count, place] = isAbove ? [all.length - bottom, i - bottom] : [bottom, i];
    const across = ((place + 0.5) / count - 0.5) * deck.width;
    const at = [across, deck.at[1], deck.at[2]] as const;
    const { position: point } = compose(sled.transform, { position: at, rotation: IDENTITY });
    const hit = { target: sled, point, normal: [0, 1, 0] } as const;
    const rocket = createEntity(type, { params });
    const { entity, connection } = placePart(rocket, hit, { yaw: 0, grid: null }, [sled]);
    const lifted = add(entity.transform.position, [0, isAbove ? 2 * widest : 0, 0]);
    entities.push({ ...entity, transform: { ...entity.transform, position: lifted } });
    connections.push(connection!);
  });
  return { entities, connections };
}

/** Una vagoneta con tantos cohetes iguales. */
export function createSled(
  transform: Transform,
  count = 2,
  params: PartParams = {},
  type = ROCKET_TYPE,
) {
  const sled = createEntity('vehicle.sled', { transform });
  const own = createEntity(type, {
    params: type === ROCKET_TYPE ? { ...ROCKET, ...params } : params,
  }).params;
  const { entities, connections } = loadRockets(
    sled,
    Array<Thruster>(count).fill({ type, params: own }),
  );
  return { sled, entities: [sled, ...entities], connections };
}
createSled.size = SLED_SIZE;
