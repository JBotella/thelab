import { createId } from '@/core/id';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { WorldDocument } from '@/entities/types';
import { CAR_HEIGHT, createPetrolCar } from '@/lessons/car';
import { createSampleChemistry } from './sampleChemistry';
import { createSampleCircuits } from './sampleCircuits';
import { createSampleEnergy } from './sampleEnergy';
import { createSampleOptics } from './sampleOptics';
import { createSampleCrane } from './sampleCrane';
import { createSampleHoist } from './sampleHoist';
import { createSampleMachine } from './sampleMachine';

type Options = Omit<EntityOptions, 'transform'>;

const place = (type: string, position: Vec3, options: Options = {}, yaw = 0) =>
  createEntity(type, { ...options, transform: { position, rotation: quatFromEuler(0, yaw, 0) } });

const cube = (size: number) => ({ width: size, height: size, depth: size });

/** Laboratorio nuevo con unas cuantas piezas de muestra. */
export function createStarterWorld(): WorldDocument {
  const machine = createSampleMachine([-1.2, 0, 3.6]);
  const circuits = createSampleCircuits();
  const chemistry = createSampleChemistry();
  // En el patio, a la izquierda de la persiana.
  const crane = createSampleCrane([-6, 0, 12]);
  // Colgado del cordón de la cercha que pasa por x = 8, cuya cara de abajo está a 5,15 m.
  const hoist = createSampleHoist([8, 5.15, -2]);
  // En la salida de la pista, mirando hacia el muro.
  const car = createPetrolCar({
    position: [-13, CAR_HEIGHT, 12.4],
    rotation: quatFromEuler(0, Math.PI, 0),
  });
  const optics = { entities: createSampleOptics(), connections: [] };
  const samples = [machine, circuits, chemistry, crane, hoist, optics, car, createSampleEnergy()];
  const links = samples.flatMap(({ connections }) => connections);
  const entities = [
    ...samples.flatMap((sample) => sample.entities),
    place('primitive.box', [-2, 0.5, -1.2], {}, 0.2),
    place('primitive.box', [-0.8, 0.5, -1.5], { materialId: 'concrete' }, -0.1),
    place('primitive.box', [-1.45, 1.4, -1.35], { materialId: 'plastic', params: cube(0.8) }, 0.5),
    place('primitive.sphere', [1.4, 0.75, -1], { materialId: 'copper', params: { radius: 0.75 } }),
    place('primitive.cylinder', [3.4, 0.9, -1.6], { params: { radius: 0.4, height: 1.8 } }),
    place('primitive.cone', [3.1, 0.5, 0.9]),
    place('primitive.sphere', [0.2, 0.3, 1.3], { params: { radius: 0.3 } }),
    place(
      'primitive.box',
      [-2.4, 0.15, 1.8],
      { name: 'Viga', materialId: 'steel', params: { width: 2.4, height: 0.3, depth: 0.3 } },
      0.6,
    ),
    // Junto a la pista del patio: para repostar el coche, o para cambiarle el motor.
    place('fuel.can', [-10.2, 0.19, 12]),
    place('motor.traction', [-15.8, 0.14, 12]),
    place('electric.pack', [-15.8, 0.12, 12.7]),
    // Sobre la mesa de trabajo (tablero a 0,92 m).
    place('primitive.box', [11, 1.02, 3], { params: cube(0.2) }, 0.4),
    place('primitive.cylinder', [11.1, 1.04, 3.5], {
      materialId: 'copper',
      params: { radius: 0.08, height: 0.24 },
    }),
    place('primitive.cone', [10.95, 1.045, 4], { params: { radius: 0.1, height: 0.25 } }),
    place('primitive.sphere', [11.05, 1.02, 4.5], { params: { radius: 0.1 } }),
  ];

  return {
    schemaVersion: 8,
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [],
    controls: {},
    programs: circuits.programs,
    id: createId(),
    name: 'Laboratorio sin título',
    simulation: { gravity: [0, -9.81, 0] },
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
  };
}
