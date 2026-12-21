import { quatFromEuler, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { placePart } from '@/editor/mounting';

/** El eje Y de la pieza, en horizontal hacia +X: así giran el motor y el tambor. */
const ACROSS = quatFromEuler(0, 0, -Math.PI / 2);
const TROLLEY = 0.6;
const MOTOR = { radius: 0.15, height: 0.3 };
const DRUM = { radius: 0.1, height: 0.3 };
const HOOK = 0.3;

/**
 * Polipasto de techo: un carro cuelga de un cordón de la cercha y lleva soldado un motor con un
 * tambor, que sube y baja el gancho. El carro corre por el cordón con E; el gancho empieza tocando
 * una caja. `chord`: punto de la cara de abajo del cordón, que va a lo largo de Z.
 */
export function createSampleHoist(chord: Vec3): {
  entities: EntityRecord[];
  connections: ConnectionRecord[];
} {
  const part = (type: string, position: Vec3, options: EntityOptions = {}) =>
    createEntity(type, { ...options, transform: { position, ...options.transform } });

  const placed = placePart(
    createEntity('mechanics.trolley', { name: 'Carro del polipasto', params: { size: TROLLEY } }),
    { target: null, point: chord, normal: [0, -1, 0] },
    { yaw: Math.PI / 2, grid: null },
    [],
  );
  const trolley = placed.entity;
  const [x, top, z] = chord;
  // A la altura del cuerpo del carro, pegado a su costado.
  const y = top - TROLLEY * 0.36;
  const motorX = x + TROLLEY * 0.25 + MOTOR.height / 2;
  const motor = part('motor.electric', [motorX, y, z], {
    name: 'Motor del polipasto',
    transform: { rotation: ACROSS },
    params: { ...MOTOR, speed: 10, torque: 2000 },
  });
  const drumX = motorX + MOTOR.height / 2 + DRUM.height / 2;
  const drum = part('mechanics.drum', [drumX, y, z], {
    transform: { rotation: ACROSS },
    params: DRUM,
  });
  // La cuerda baja por el lado -Z del tambor.
  const hookZ = z - DRUM.radius;
  const hook = part('mechanics.hook', [drumX, 0.4 + 0.1, hookZ], { params: { size: HOOK } });
  const crate = part('primitive.box', [drumX + 0.06, 0.2, hookZ], {
    name: 'Caja',
    materialId: 'wood',
    params: { width: 0.6, height: 0.4, depth: 0.6 },
  });

  return {
    entities: [trolley, motor, drum, hook, crate],
    connections: [
      placed.connection!,
      createConnection('weld', motor.id, trolley.id),
      createConnection('hinge', drum.id, motor.id),
      createConnection('rope', drum.id, hook.id, { anchorB: [0, HOOK * 0.47, 0] }),
    ],
  };
}
