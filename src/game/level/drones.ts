import { IDENTITY, quatFromEuler, rotate, type Vec3 } from '@/core/math';
import type { Fragment } from '@/editor/fragment';
import { createConnection } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';

interface DroneSize {
  readonly count: number;
  /** m del centro a cada rotor, y radio de la placa. */
  readonly reach: number;
  readonly plate: number;
  /** Radio y vatios de los rotores. */
  readonly radius: number;
  readonly power: number;
  /** Alto de las patas. */
  readonly legs: number;
  readonly thickness: number;
  readonly pack: Record<string, number>;
  /** m de su gancho, si lleva. */
  readonly hook?: number;
}

/** Un dron entero, apoyado en el origen y mirando hacia -Z. */
function createDrone(size: DroneSize): Fragment {
  const { count, reach, plate, radius, power, legs, thickness, pack, hook } = size;
  const deck = legs + thickness;
  const entities: EntityRecord[] = [];
  const put = (type: string, position: Vec3, options: EntityOptions = {}, rotation = IDENTITY) => {
    const piece = createEntity(type, { ...options, transform: { position, rotation } });
    entities.push(piece);
    return piece;
  };
  const base = put('primitive.cylinder', [0, legs + thickness / 2, 0], {
    name: 'Placa',
    materialId: 'plastic',
    params: { radius: plate, height: thickness },
  });
  for (let i = 0; i < count; i++) {
    const turn = quatFromEuler(0, -((i + 0.5) / count) * 2 * Math.PI, 0);
    const out = (away: number, y: number) => rotate(turn, [0, y, -away]);
    const isFront = out(1, 0)[2] < -0.3;
    const long = reach + radius * 0.2 - plate;
    put(
      'primitive.box',
      out(plate + long / 2, legs + thickness / 2),
      {
        name: isFront ? 'Brazo de delante' : 'Brazo',
        materialId: isFront ? 'plastic-white' : 'plastic',
        params: { width: thickness * 2, height: thickness, depth: long },
      },
      turn,
    );
    put('primitive.cylinder', out(plate + long * 0.55, legs / 2), {
      name: 'Pata',
      materialId: 'plastic',
      params: { radius: thickness * 0.45, height: legs },
    });
    put(
      'motor.rotor',
      out(reach, deck + radius * 0.18),
      { params: { radius, power, sense: i % 2 } },
      turn,
    );
  }
  const brain = put('automation.autopilot', [0, deck + 0.09 * 0.18, plate * -0.45], {
    params: { voltage: pack.voltage! },
  });
  const battery = put('electric.lipo', [0, deck + pack.height! / 2, plate * 0.3], { params: pack });
  if (hook) put('mechanics.hook', [0, legs - hook / 2, 0], { params: { size: hook } });
  return {
    entities,
    connections: [
      ...entities.slice(1).map(({ id }) => createConnection('weld', id, base.id)),
      ...['+', '-'].map((end) =>
        createConnection('wire', battery.id, brain.id, { terminals: [end, end] }),
      ),
    ],
    controls: {},
    programs: {},
  };
}

/** Construcciones que vienen hechas, para usarlas o desmontarlas. */
export const models: readonly { id: string; name: string; create: () => Fragment }[] = [
  {
    id: 'dron',
    name: 'Dron de cuatro rotores',
    create: () =>
      createDrone({
        count: 4,
        reach: 0.3,
        plate: 0.12,
        radius: 0.13,
        power: 300,
        legs: 0.08,
        thickness: 0.012,
        pack: { width: 0.06, height: 0.045, depth: 0.14, voltage: 22.2, capacity: 5 },
      }),
  },
  {
    id: 'dron-carga',
    name: 'Dron de carga, con gancho',
    create: () =>
      createDrone({
        count: 6,
        reach: 0.6,
        plate: 0.2,
        radius: 0.25,
        power: 900,
        legs: 0.36,
        thickness: 0.02,
        pack: { width: 0.11, height: 0.09, depth: 0.2, voltage: 44.4, capacity: 12 },
        hook: 0.12,
      }),
  },
];
