import { compose, IDENTITY, quatFromEuler, type Transform } from '@/core/math';
import type { Fragment } from '@/editor/fragment';
import { placePart } from '@/editor/mounting';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, getPart, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, PartCategory } from '@/entities/types';
import { SLED_SIZE } from '@/entities/mechanics/sled';
import { models as drones } from './drones';
import { createWaterStorage } from './storage';
import { createSled, JET_TYPE } from './sled';

/** m del centro de la cabina al suelo. */
export const CABIN_HEIGHT = 0.846;

const PARTS: readonly (readonly [type: string, options: EntityOptions])[] = [
  ['motor.propeller', {}],
  ['mechanics.wing', { params: { ailerons: 1 } }],
  ['mechanics.tail', {}],
];

/** Una avioneta montada como lo haría el ratón: cabina, motor, alas y cola. `without`: lo que le falta. */
export function createPlane(
  transform: Transform,
  without: readonly string[] = [],
  parts: readonly (readonly [type: string, options: EntityOptions])[] = PARTS,
) {
  const cabin = createEntity('vehicle.cabin', { transform });
  const { deck } = getPart(cabin.type).vehicle!(cabin.params);
  const { position: point } = compose(transform, { position: deck.at, rotation: IDENTITY });
  const entities: EntityRecord[] = [cabin];
  const connections: ConnectionRecord[] = [];
  for (const [type, options] of parts) {
    if (without.includes(type)) continue;
    const hit = { target: cabin, point, normal: [0, 1, 0] } as const;
    const placed = placePart(createEntity(type, options), hit, { yaw: 0, grid: null }, [cabin]);
    entities.push(placed.entity);
    connections.push(placed.connection!);
  }
  return { cabin, entities, connections };
}

const WING = { span: 5, chord: 1.2, height: 1.35, ailerons: 1 };
const JET = { height: 1.1, radius: 0.14, thrust: 6000, propellant: 40 };
/** Dónde va cada reactor, visto desde las alas: pegado a su montante, y bajo, para no volcar al frenar. */
const JET_AT = { out: 0.535, up: -0.25, back: 0.05 };

/** Un avión a reacción: la misma cabina y cola, un ala más corta y un reactor a cada lado. */
export function createJetPlane(transform: Transform) {
  const plane = createPlane(
    transform,
    [],
    [
      ['mechanics.wing', { params: WING }],
      ['mechanics.tail', {}],
    ],
  );
  const wings = plane.entities.find(({ type }) => type === 'mechanics.wing')!;
  // El chorro pasa por encima de la cola, que es de espuma.
  const jets = [-1, 1].map((side) =>
    createEntity(JET_TYPE, {
      params: JET,
      transform: compose(wings.transform, {
        position: [side * JET_AT.out, JET_AT.up, JET_AT.back],
        rotation: quatFromEuler(-Math.PI / 2, 0, 0),
      }),
    }),
  );
  return {
    cabin: plane.cabin,
    entities: [...plane.entities, ...jets],
    connections: [
      ...plane.connections,
      ...jets.map(({ id }) => createConnection('weld', id, wings.id)),
    ],
  };
}

/** Construcciones que vienen hechas, para usarlas o desmontarlas. */
export const readyMade: readonly {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly keywords: string;
  /** Donde sale en la biblioteca, si no es en «Mis construcciones». */
  readonly category?: PartCategory;
  readonly create: () => Fragment;
}[] = [
  ...drones.map((drone) => ({
    ...drone,
    icon: 'automation.autopilot',
    keywords: 'drone modelo',
  })),
  {
    id: 'bateria-de-agua',
    name: 'Casa con batería de agua',
    icon: 'electric.hydro',
    keywords: 'bombeo embalse guardar energia hidroelectrica deposito modelo',
    category: 'electricity',
    create: createWaterStorage,
  },
  {
    id: 'vagoneta-reactor',
    name: 'Vagoneta con motores a reacción',
    icon: 'motor.jet',
    keywords: 'rail raíles via trineo reactor turbina modelo velocidad',
    create: () => {
      const at = { position: [0, SLED_SIZE * 0.185, 0], rotation: IDENTITY } as const;
      const { entities, connections } = createSled(at, 2, {}, JET_TYPE);
      return { entities, connections, controls: {}, programs: {} };
    },
  },
  {
    id: 'vagoneta',
    name: 'Vagoneta con cohetes',
    icon: 'vehicle.sled',
    keywords: 'rail raíles via trineo cohete modelo velocidad',
    create: () => {
      const at = { position: [0, SLED_SIZE * 0.185, 0], rotation: IDENTITY } as const;
      const { entities, connections } = createSled(at);
      return { entities, connections, controls: {}, programs: {} };
    },
  },
  {
    id: 'avion-reactor',
    name: 'Avión a reacción',
    icon: 'motor.jet',
    keywords: 'avioneta aeroplano reactor turbina jet modelo volar',
    create: () => {
      const { entities, connections } = createJetPlane({
        position: [0, CABIN_HEIGHT, 0],
        rotation: IDENTITY,
      });
      return { entities, connections, controls: {}, programs: {} };
    },
  },
  {
    id: 'avioneta',
    name: 'Avioneta',
    icon: 'vehicle.cabin',
    keywords: 'avion aeroplano modelo volar',
    create: () => {
      const { entities, connections } = createPlane({
        position: [0, CABIN_HEIGHT, 0],
        rotation: IDENTITY,
      });
      return { entities, connections, controls: {}, programs: {} };
    },
  },
];
