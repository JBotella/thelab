import { quatFromEuler, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';

/** El eje Y de la pieza, en horizontal hacia +Z: así giran el motor, el tambor y la polea. */
const SIDEWAYS = quatFromEuler(Math.PI / 2, 0, 0);
const DRUM = { radius: 0.1, height: 0.3 };
const PULLEY = 0.15;
const HOOK = 0.3;

/**
 * Grúa de pluma fija en el patio: un motor enrolla la cuerda en un tambor, que sube por la torre y
 * baja desde la polea de la punta hasta el gancho. El gancho empieza tocando una caja.
 */
export function createSampleCrane([x, , z]: Vec3): {
  entities: EntityRecord[];
  connections: ConnectionRecord[];
} {
  const part = (type: string, position: Vec3, options: EntityOptions = {}) =>
    createEntity(type, { ...options, transform: { position, ...options.transform } });
  const sideways = { transform: { rotation: SIDEWAYS } };

  const height = 4.2;
  const reach = 2.6;
  const tower = part('primitive.box', [x, height / 2, z], {
    name: 'Torre',
    anchored: true,
    materialId: 'lab-safety',
    params: { width: 0.3, height, depth: 0.3 },
  });
  const jib = part('primitive.box', [x + reach / 2, height + 0.125, z], {
    name: 'Pluma',
    anchored: true,
    materialId: 'lab-safety',
    params: { width: reach + 0.3, height: 0.25, depth: 0.25 },
  });
  // Delante de la torre, todo en el mismo plano: el del tambor.
  const front = z + 0.36;
  const motor = part('motor.electric', [x + 0.45, 0.6, z], {
    ...sideways,
    name: 'Motor del cabrestante',
    anchored: true,
    params: { speed: 10, torque: 2000 },
  });
  const drum = part('mechanics.drum', [x + 0.45, 0.6, front], {
    ...sideways,
    params: DRUM,
  });
  const tipX = x + reach;
  const axle = part('mechanics.axle', [tipX, height - 0.3, z + 0.25], {
    ...sideways,
    anchored: true,
    params: { radius: 0.02, height: 0.3 },
  });
  const pulley = part('mechanics.pulley', [tipX, height - 0.3, front], {
    ...sideways,
    params: { radius: PULLEY / 0.85, height: 0.08 },
  });
  // Cuelga justo debajo del lado de la polea por el que baja la cuerda.
  const hookX = tipX + PULLEY;
  const crate = part('primitive.box', [hookX + 0.06, 0.2, front], {
    name: 'Caja',
    materialId: 'wood',
    params: { width: 0.6, height: 0.4, depth: 0.6 },
  });
  const hook = part('mechanics.hook', [hookX, 0.4 + 0.1, front], { params: { size: HOOK } });

  return {
    entities: [tower, jib, motor, drum, axle, pulley, hook, crate],
    connections: [
      createConnection('hinge', drum.id, motor.id),
      createConnection('hinge', pulley.id, axle.id),
      createConnection('rope', drum.id, hook.id, {
        anchorB: [0, HOOK * 0.47, 0],
        route: [pulley.id],
      }),
    ],
  };
}
