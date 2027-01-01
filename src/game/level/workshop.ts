import { IDENTITY, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { MaterialId } from '@/materials/catalog';
import { buildBenches, PERIODIC_TABLE } from './benches';
import {
  BUILDING,
  DOORWAY,
  HALF_D,
  HALF_W,
  ROOM,
  STORAGE,
  UPPER_FLOOR,
  WALL,
  YARD,
  STAIRWELL,
} from './dimensions';
import { buildCrashTrack } from './crashTrack';
import { buildCatapult } from './catapult';
import { buildWindTunnel } from './windTunnel';
import { buildRail } from './rail';
import { buildRings } from './rings';
import { buildRoad, GATE, roadZones } from './road';
import { buildOuterWalls, buildRooms, roomZones, upperZones } from './rooms';
import { ALONG_X, ALONG_Z, DECOR, LevelBuilder, type PieceOptions } from './LevelBuilder';
import type { Level, RollerDoor } from './types';
import { buildAstronomyRoom } from './astronomyRoom';
import { buildBoards } from './experiments/boards';
import { basementZones, buildBasement } from './basement';
import { annexZones, buildAnnex } from './annex';
import { buildFields, fieldsZones } from './fields';
import { buildDropTower, towerZones } from './dropTower';
import { buildTesla } from './tesla';
import { buildPress, PRESS_PANES } from './press';
import { buildFlume, FLUME_PANES } from './flume';
import { buildCentrifuge } from './centrifuge';
import { buildCyclotron } from './cyclotron';
import { buildMaglev } from './levitation';
import { buildReactor } from './reactor';
import { buildLasers } from './lasers';
import { buildGasGun, GAS_GUN_PANES } from './gasGun';
import { buildShockTube, SHOCK_TUBE_PANES } from './shockTube';
import { buildBridge } from './bridge';
import { buildWrecker, WRECKER_PANES } from './wrecker';
import { buildCloudRoom } from './cloudRoom';
import { buildCannons, CANNON_PANE } from './cannons';
import { buildCellar, cellarZones } from './cellar';
import { buildPerimeter, perimeterZones } from './perimeter';
import { buildExhibits } from './exhibits';
import { buildObservatory, observatoryZones } from './observatory';
import { buildDome, domeZones } from './dome';
import { buildFlight, STAIR } from './flight';
import { buildRooftop, rooftopZones } from './rooftop';
import { buildSwitches } from './switches';
import { buildTelescope, telescopeZones } from './telescope';
import { buildYard, pathZones } from './yard';

/** Centrada en el origen: sus líneas coinciden con la cuadrícula de construcción. */
const BUILD_ZONE = { x: 0, z: 0, width: 10, depth: 8 } as const;

/** Hacia dentro del hueco, para que se vea desde los dos lados. */
const DOOR: RollerDoor = {
  ...DOORWAY,
  z: HALF_D - 0.12,
  thickness: 0.1,
  // Una caja de mandos a cada lado de la pared.
  controls: [HALF_D - 0.06, HALF_D + WALL + 0.06].map((z) => ({
    shape: { kind: 'box', width: 0.26, height: 0.36, depth: 0.12 },
    position: [DOORWAY.x + DOORWAY.width / 2 + 0.6, 1.5, z],
    rotation: IDENTITY,
  })),
};

/** Tramos de la pared sur que deja el hueco de la persiana. */
const SOUTH_RUNS = [
  [-HALF_W, DOORWAY.x - DOORWAY.width / 2],
  [DOORWAY.x + DOORWAY.width / 2, BUILDING.east],
] as const;

/** Zócalo de color y remate naranja de la pared sur. */
function buildBaseboard(b: LevelBuilder, from: number, to: number) {
  const [center, width] = [(from + to) / 2, to - from];
  b.box('lab-petrol', [center, 0.6, HALF_D - 0.03], [width, 1.2, 0.06]);
  b.box('lab-safety', [center, 1.225, HALF_D - 0.04], [width, 0.05, 0.08]);
}

function buildShell(b: LevelBuilder) {
  const { height } = ROOM;
  const { west, east, north, south } = BUILDING;
  /** Losa de una sola pieza entre esos límites. */
  const span = (
    material: MaterialId,
    [y, thick]: readonly [number, number],
    [x0, x1]: readonly [number, number],
    [z0, z1]: readonly [number, number],
  ) => b.box(material, [(x0 + x1) / 2, y, (z0 + z1) / 2], [x1 - x0, thick, z1 - z0]);
  // Con el hueco de la escalera del sótano.
  const [well, slab] = [STAIRWELL, [-0.25, 0.5] as const];
  span('lab-floor', slab, [west - 0.5, east + 0.5], [north - 0.5, well.z[0]]);
  span('lab-floor', slab, [west - 0.5, east + 0.5], [well.z[1], south + 0.5]);
  span('lab-floor', slab, [west - 0.5, well.x[0]], well.z);
  span('lab-floor', slab, [well.x[1], east + 0.5], well.z);

  buildOuterWalls(b, height);
  for (const [from, to] of SOUTH_RUNS) {
    // Los extremos llegan hasta las esquinas exteriores.
    const left = from === -HALF_W ? from - WALL : from;
    const right = to === BUILDING.east ? to + WALL : to;
    const center = (left + right) / 2;
    b.box('lab-wall', [center, height / 2, HALF_D + WALL / 2], [right - left, height, WALL]);
    // El zócalo acaba bajo las guías de la persiana.
    const [start, end] = from === -HALF_W ? [from, to - 0.05] : [from + 0.05, to];
    buildBaseboard(b, start, end);
  }
  const above = height - DOORWAY.height;
  const lintel: Vec3 = [DOORWAY.x, DOORWAY.height + above / 2, HALF_D + WALL / 2];
  b.box('lab-wall', lintel, [DOORWAY.width, above, WALL]);

  // Cubierta con dos lucernarios longitudinales por los que entra el sol.
  const roof = [height + 0.15, 0.3] as const;
  const roofY = roof[0];
  const across = [west - 0.6, east + 0.6] as const;
  span('lab-graphite', roof, across, [north - 0.6, -3.2]);
  span('lab-graphite', roof, across, [-1.6, 1.6]);
  span('lab-graphite', roof, across, [3.2, south + 0.6]);
  for (const z of [-2.4, 2.4]) {
    span('lab-graphite', roof, [across[0], -8.3], [z - 0.85, z + 0.85]);
    span('lab-graphite', roof, [8.3, across[1]], [z - 0.85, z + 0.85]);
    for (let x = -6; x <= 6; x += 2) b.box('lab-graphite', [x, roofY, z], [0.08, 0.12, 1.6]);
  }
}

/** Los lucernarios tienen cristal: sin él, un globo se escaparía por el tejado. */
const SKYLIGHTS: readonly PlacedShape[] = [-2.4, 2.4].map((z) => ({
  shape: { kind: 'box', width: 16.6, height: 0.1, depth: 1.6 },
  position: [0, ROOM.height + 0.15, z],
  rotation: [0, 0, 0, 1],
}));

/** Altura de las luminarias de la zona diáfana: por encima de la vista desde la segunda planta. */
const LAMPS = 6.9;

function buildStructure(b: LevelBuilder) {
  for (let x = -8; x <= 8; x += 4) {
    // Pilares en H.
    for (const side of [-1, 1]) {
      const z = side * (HALF_D - 0.16);
      // El que cae sobre la persiana descansa en su dintel.
      const base = side > 0 && x === DOORWAY.x ? DOORWAY.height + 0.5 : 0;
      const [y, height] = [(base + ROOM.height) / 2, ROOM.height - base];
      b.box('lab-graphite', [x, y, z], [0.08, height, 0.3]);
      b.box('lab-graphite', [x, y, z + 0.14], [0.3, height, 0.04]);
      b.box('lab-graphite', [x, y, z - 0.14], [0.3, height, 0.04]);
    }
    // Viga carril, de pilar a pilar: de ella se cuelgan carros y polipastos.
    // Acaba dentro de los pilares: su cara de atrás se ve desde la segunda planta.
    b.box('lab-safety', [x, 5.2, 0], [0.14, 0.1, ROOM.depth - 0.2]);
    // Cercha, pegada a la cubierta: dos cordones y diagonales alternas.
    b.box('lab-graphite', [x, ROOM.height - 0.1, 0], [0.14, 0.12, ROOM.depth]);
    b.box('lab-graphite', [x, ROOM.height - 0.8, 0], [0.14, 0.1, ROOM.depth]);
    for (let i = 0; i < 16; i++) {
      const tilt = (i % 2 ? 1 : -1) * Math.atan2(1, 0.7);
      const options: PieceOptions = { rotation: [tilt, 0, 0], solid: false };
      b.box('lab-graphite', [x, ROOM.height - 0.45, -7.5 + i], [0.06, 1.2, 0.06], options);
    }
  }

  for (const x of [-6, 0, 6]) {
    for (const z of [-5, 0, 5]) {
      b.box('lab-graphite', [x, LAMPS, z], [2.5, 0.1, 0.26], DECOR);
      b.box('lab-lamp', [x, LAMPS - 0.06, z], [2.4, 0.04, 0.16], DECOR);
      for (const dx of [-1, 1])
        b.cylinder(
          'lab-graphite',
          [x + dx, (LAMPS + ROOM.height) / 2, z],
          0.012,
          ROOM.height - LAMPS,
          DECOR,
        );
    }
  }

  // Conducciones en la pared norte.
  const pipes: readonly [number, number, MaterialId][] = [
    [4.15, 0.09, 'copper'],
    [3.92, 0.06, 'lab-safety'],
    [3.76, 0.06, 'steel'],
  ];
  for (const [y, radius, material] of pipes) {
    const [from, to] = [MEZZANINE.width - HALF_W, HALF_W];
    b.cylinder(material, [(from + to) / 2, y, -HALF_D + 0.42], radius, to - from, {
      ...ALONG_X,
      solid: false,
    });
  }
}

function buildFloorMarkings(b: LevelBuilder) {
  const { x, z, width, depth } = BUILD_ZONE;
  const line = (px: number, pz: number, w: number, d: number, material: MaterialId) =>
    b.box(material, [px, 0.002, pz], [w, 0.006, d], DECOR);

  for (let i = 1; i < width; i++) line(x - width / 2 + i, z, 0.018, depth - 0.1, 'lab-line');
  for (let i = 1; i < depth; i++) line(x, z - depth / 2 + i, width - 0.1, 0.018, 'lab-line');
  for (const side of [-1, 1]) {
    line(x, z + (side * depth) / 2, width + 0.1, 0.1, 'lab-safety');
    line(x + (side * width) / 2, z, 0.1, depth - 0.1, 'lab-safety');
  }
}

const CRATES: readonly MaterialId[] = ['wood', 'lab-petrol', 'plastic', 'lab-graphite', 'steel'];

/** Estanterías de la sala del almacén. A pie, E abre las construcciones guardadas. */
function buildShelves(b: LevelBuilder) {
  const back = STORAGE.x[1] - 0.55;
  const [north, south] = [STORAGE.z[0] + 0.55, STORAGE.z[1] - 0.55];
  // Cuatro al fondo y una a cada lado. `front`: hacia dónde miran.
  const units: readonly { x: number; z: number; front: readonly [number, number] }[] = [
    { x: back, z: -6, front: [-1, 0] },
    { x: back, z: -2.8, front: [-1, 0] },
    { x: back, z: 0.4, front: [-1, 0] },
    { x: back, z: 3.6, front: [-1, 0] },
    { x: 15.4, z: north, front: [0, 1] },
    { x: 15.4, z: south, front: [0, -1] },
  ];
  for (const [unit, { x, z, front }] of units.entries()) {
    const [fx, fz] = front;
    const alongX = fz !== 0;
    /** `out`: hacia el frente; `along`: a lo largo. */
    const at = (out: number, y: number, along: number): Vec3 =>
      alongX ? [x + along, y, z + out * fz] : [x + out * fx, y, z + along];
    const size = (deep: number, height: number, long: number): Vec3 =>
      alongX ? [long, height, deep] : [deep, height, long];
    const [w, , d] = size(0.8, 0, 2.9);
    b.stations.push({
      kind: 'storage',
      action: 'Abrir el almacén de construcciones',
      bounds: { min: [x - w / 2, 0, z - d / 2], max: [x + w / 2, 2.85, z + d / 2] },
    });
    for (const out of [-0.36, 0.36]) {
      for (const along of [-1.4, 1.4]) {
        b.box('lab-graphite', at(out, 1.4, along), size(0.07, 2.8, 0.07));
      }
    }
    for (const [level, y] of [0.2, 1, 1.8, 2.6].entries()) {
      // El larguero sobresale de los postes y de la balda: si compartieran plano, parpadearían.
      b.box('lab-safety', at(0.385, y - 0.02, 0), size(0.05, 0.1, 2.9));
      b.box('steel', at(0, y, 0), size(0.74, 0.05, 2.8));
      for (let i = 0; i < 4; i++) {
        // Variación fija: la estantería es siempre la misma, pero no parece repetida.
        const pick = unit * 7 + level * 5 + i * 3;
        if (pick % 4 === 1) continue;
        const height = 0.28 + (pick % 3) * 0.12;
        b.box(
          CRATES[pick % CRATES.length]!,
          at(0, y + 0.025 + height / 2, i * 0.67 - 1),
          size(0.5, height, 0.42 + (pick % 2) * 0.12),
        );
      }
    }
  }
}

/**
 * A la izquierda según se entra. En esa pared no hay puertas: las taparía. Acaba donde su escalera
 * deja 2,6 m de paso hasta la pared de la persiana.
 */
const MEZZANINE = { width: 3.5, y: 2.6, zFrom: -HALF_D, zTo: 1.5 } as const;

function buildMezzanine(b: LevelBuilder) {
  const deck = MEZZANINE;
  const deckX = -HALF_W + deck.width / 2;
  const edgeX = -HALF_W + deck.width;
  const length = deck.zTo - deck.zFrom;
  const zMid = (deck.zFrom + deck.zTo) / 2;

  b.box('steel', [deckX, deck.y - 0.05, zMid], [deck.width, 0.1, length]);
  b.box('lab-safety', [edgeX + 0.02, deck.y - 0.12, zMid], [0.06, 0.26, length + 0.02]);
  for (const z of [deck.zFrom + 0.8, -1.4, deck.zTo - 0.1]) {
    b.box('lab-graphite', [edgeX - 0.1, (deck.y - 0.1) / 2, z], [0.16, deck.y - 0.1, 0.16]);
    b.box('lab-graphite', [deckX, deck.y - 0.2, z], [deck.width, 0.2, 0.12]);
  }

  buildFlight(b, { ...STAIRS, top: deck.y, bottom: 0, start: deck.zTo, steps: 13 });
  // El segundo tramo, por la misma pared, hasta la segunda planta.
  buildFlight(b, {
    ...STAIRS,
    top: UPPER_FLOOR,
    bottom: deck.y,
    start: deck.zFrom,
    steps: 11,
  });

  // Barandillas: borde de la plataforma y cierre hasta la escalera.
  const railX = edgeX - 0.05;
  const stairRailX = STAIRS.x + STAIR.side;
  for (const h of [0.5, 1.05]) {
    b.cylinder('lab-safety', [railX, deck.y + h, zMid], 0.025, length, ALONG_Z);
    const gapCenter: Vec3 = [(stairRailX + edgeX) / 2, deck.y + h, deck.zTo - 0.05];
    b.cylinder('lab-safety', gapCenter, 0.025, edgeX - stairRailX, ALONG_X);
  }
  for (let i = 0; i <= 7; i++) {
    const z = deck.zFrom + 0.1 + (i * (length - 0.15)) / 7;
    b.cylinder('lab-safety', [railX, deck.y + 0.53, z], 0.025, 1.06);
  }
}

/** Escaleras pegadas a la pared oeste. */
const STAIRS = { x: -HALF_W + 0.95, run: 0.3, down: 1, rails: [1] } as const;

/** Guías, tambor y mandos. La persiana en sí se mueve: la ponen la simulación y la vista. */
function buildDoorFrame(b: LevelBuilder) {
  const { x, z, width, height, controls } = DOOR;
  for (const side of [-1, 1]) {
    b.box('lab-safety', [x + side * (width / 2 + 0.08), 2.1, z - 0.05], [0.2, 4.2, 0.24]);
  }
  b.box('lab-graphite', [x, height + 0.25, z - 0.12], [width + 0.6, 0.5, 0.4]);
  for (const [i, { shape, position }] of controls.entries()) {
    const outward = i === 0 ? -1 : 1;
    b.add('lab-graphite', shape, position, DECOR);
    for (const [dy, material] of [
      [0.07, 'lab-screen'],
      [-0.07, 'lab-safety'],
    ] as const) {
      const button: Vec3 = [position[0], position[1] + dy, position[2] + outward * 0.065];
      b.cylinder(material, button, 0.04, 0.03, { ...ALONG_Z, solid: false });
    }
  }
}

export function createWorkshop(): Level {
  const builder = new LevelBuilder();
  buildShell(builder);
  buildRooms(builder);
  buildStructure(builder);
  buildFloorMarkings(builder);
  const benches = buildBenches(builder);
  buildShelves(builder);
  buildMezzanine(builder);
  buildDoorFrame(builder);
  buildBasement(builder);
  buildCellar(builder);
  buildCannons(builder);
  buildCloudRoom(builder);
  buildRooftop(builder);
  buildSwitches(builder);
  buildAstronomyRoom(builder);
  buildBoards(builder);
  buildYard(builder);
  buildRoad(builder);
  buildRings(builder);
  buildRail(builder);
  buildCrashTrack(builder);
  buildWindTunnel(builder);
  buildCatapult(builder);
  buildPerimeter(builder);
  buildObservatory(builder);
  buildExhibits(builder);
  buildDome(builder);
  buildAnnex(builder);
  buildFields(builder);
  buildDropTower(builder);
  buildPress(builder);
  buildWrecker(builder);
  buildBridge(builder);
  buildShockTube(builder);
  buildGasGun(builder);
  buildLasers(builder);
  buildReactor(builder);
  buildMaglev(builder);
  buildFlume(builder);
  buildCentrifuge(builder);
  buildCyclotron(builder);
  buildTesla(builder);
  buildTelescope(builder);
  builder.sign({
    text: 'THE LAB',
    subtitle: 'Build. Experiment. Discover.',
    // Solo en su vano, entre los de electrónica y química.
    position: [-2, 2.35, -HALF_D + 0.1],
    rotation: [0, 0, 0],
    width: 3,
    height: 0.75,
  });

  const margin = 0.25;
  const { x, width, height } = DOORWAY;
  return {
    cameraZones: [
      {
        min: [margin - HALF_W, margin, margin - HALF_D],
        max: [HALF_W - margin, ROOM.height - margin, HALF_D - margin],
      },
      // El hueco de la persiana comunica la nave con el patio.
      {
        min: [x - width / 2 + margin, margin, HALF_D - 1],
        max: [x + width / 2 - margin, height - margin, YARD.from + 1],
      },
      {
        min: [YARD.left + margin, margin, HALF_D + WALL + margin],
        max: [YARD.right - margin, 14, YARD.to - margin],
      },
      ...pathZones(margin),
      ...perimeterZones(margin),
      ...observatoryZones(margin),
      ...roadZones(margin),
      ...roomZones(margin),
      ...upperZones(margin),
      ...domeZones(margin),
      ...annexZones(margin),
      ...fieldsZones(margin),
      ...towerZones(margin),
      ...telescopeZones(margin),
      ...basementZones(margin),
      ...cellarZones(margin),
      ...rooftopZones(margin),
    ],
    spawn: { position: [4, 0.05, 6.6], yaw: -0.05, pitch: -0.07 },
    pieces: builder.build(),
    trees: builder.trees,
    panes: [
      ...SKYLIGHTS,
      ...PRESS_PANES,
      ...GAS_GUN_PANES,
      ...SHOCK_TUBE_PANES,
      ...WRECKER_PANES,
      ...FLUME_PANES,
      CANNON_PANE,
    ],
    signs: builder.signs,
    door: DOOR,
    gate: GATE,
    benches,
    periodicTable: PERIODIC_TABLE,
    stations: builder.stations,
  };
}
