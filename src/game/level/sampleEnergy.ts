import { add, type Vec3 } from '@/core/math';
import type { ConnectionRecord } from '@/entities/connections';
import type { EntityRecord } from '@/entities/types';
import { sunlight, windmill } from '@/lessons/catalog/renewable';
import { ENERGY_FIELD } from './dimensions';

/** En el campo de renovables, lo que traen las lecciones del sol y del viento, por separado. */
export function createSampleEnergy(): {
  entities: EntityRecord[];
  connections: ConnectionRecord[];
} {
  const { x, z } = ENERGY_FIELD;
  const samples = [
    { lesson: windmill, offset: [x - 5, 0, z - 9] as Vec3 },
    { lesson: sunlight, offset: [x - 5, 0, z - 4] as Vec3 },
  ].map(({ lesson, offset }) => {
    const { entities, connections } = lesson.setup();
    return {
      connections,
      entities: entities.map(({ transform, ...entity }) => ({
        ...entity,
        transform: { ...transform, position: add(transform.position, offset) },
      })),
    };
  });
  return {
    entities: samples.flatMap(({ entities }) => entities),
    connections: samples.flatMap(({ connections }) => [...connections]),
  };
}
