import { IDENTITY, type Vec3 } from '@/core/math';
import type { MaterialId } from '@/materials/catalog';
import { buildBenches, PERIODIC_TABLE } from './benches';
import { DOORWAY, HALF_D, HALF_W, ROOM, STORAGE, WALL, YARD } from './dimensions';
import { buildHallWalls, buildRooms, roomZones } from './rooms';
import { ALONG_X, ALONG_Z, DECOR, LevelBuilder, type PieceOptions } from './LevelBuilder';
import type { Level, RollerDoor } from './types';
import { buildSwitches } from './switches';
import { buildYard } from './yard';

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
  [DOORWAY.x + DOORWAY.width / 2, HALF_W],
] as const;

/** Zócalo de color y remate naranja de la pared sur. */
function buildBaseboard(b: LevelBuilder, from: number, to: number) {
  const [center, width] = [(from + to) / 2, to - from];
  b.box('lab-petrol', [center, 0.6, HALF_D - 0.03], [width, 1.2, 0.06]);
  b.box('lab-safety', [center, 1.225, HALF_D - 0.04], [width, 0.05, 0.08]);
}

function buildShell(b: LevelBuilder) {
  const { width, depth, height } = ROOM;
  b.box('lab-floor', [0, -0.25, 0], [width + 1, 0.5, depth + 1]);

  buildHallWalls(b, height);
  for (const [from, to] of SOUTH_RUNS) {
    // Los extremos llegan hasta las esquinas exteriores.
    const left = from === -HALF_W ? from - WALL : from;
    const right = to === HALF_W ? to + WALL : to;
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
  const roofY = height + 0.15;
  b.box('lab-graphite', [0, roofY, -5.75], [width + 0.6, 0.3, 5.1]);
  b.box('lab-graphite', [0, roofY, 0], [width + 0.6, 0.3, 3.2]);
  b.box('lab-graphite', [0, roofY, 5.75], [width + 0.6, 0.3, 5.1]);
  for (const z of [-2.4, 2.4]) {
    for (const side of [-1, 1]) b.box('lab-graphite', [side * 10.3, roofY, z], [4, 0.3, 1.7]);
    for (let x = -6; x <= 6; x += 2) b.box('lab-graphite', [x, roofY, z], [0.08, 0.12, 1.6]);
  }
}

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
    // Cercha: dos cordones y diagonales alternas.
    b.box('lab-graphite', [x, 5.9, 0], [0.14, 0.12, ROOM.depth]);
    b.box('lab-graphite', [x, 5.2, 0], [0.14, 0.1, ROOM.depth]);
    for (let i = 0; i < 16; i++) {
      const tilt = (i % 2 ? 1 : -1) * Math.atan2(1, 0.7);
      const options: PieceOptions = { rotation: [tilt, 0, 0], solid: false };
      b.box('lab-graphite', [x, 5.55, -7.5 + i], [0.06, 1.2, 0.06], options);
    }
  }

  for (const x of [-6, 0, 6]) {
    for (const z of [-5, 0, 5]) {
      b.box('lab-graphite', [x, 4.75, z], [2.5, 0.1, 0.26], DECOR);
      b.box('lab-lamp', [x, 4.69, z], [2.4, 0.04, 0.16], DECOR);
      for (const dx of [-1, 1]) b.cylinder('lab-graphite', [x + dx, 5.4, z], 0.012, 1.2, DECOR);
    }
  }

  // Conducciones en la pared norte.
  const pipes: readonly [number, number, MaterialId][] = [
    [5, 0.09, 'copper'],
    [4.74, 0.06, 'lab-safety'],
    [4.56, 0.06, 'steel'],
  ];
  for (const [y, radius, material] of pipes) {
    b.cylinder(material, [0, y, -HALF_D + 0.42], radius, ROOM.width, { ...ALONG_X, solid: false });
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
  // Dos al fondo, de frente a la puerta, y una a cada lado. `front`: hacia dónde miran.
  const units: readonly { x: number; z: number; front: readonly [number, number] }[] = [
    { x: back, z: -6, front: [-1, 0] },
    { x: back, z: -3, front: [-1, 0] },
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

/** A la izquierda según se entra. En esa pared no hay puertas: las taparía. */
const MEZZANINE = { width: 3.5, y: 2.6, zFrom: -HALF_D, zTo: 2.5 } as const;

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

  // Escalera: 13 peldaños de 20 cm (el último enrasa con la plataforma).
  const steps = 13;
  const run = 0.3;
  const stairX = -HALF_W + 0.95;
  for (let i = 0; i < steps; i++) {
    const z = deck.zTo + run / 2 + i * run;
    // Cada peldaño se mete bajo el anterior; el primero empieza donde acaba la plataforma.
    const tuck = i === 0 ? 0 : 0.03;
    b.box('steel', [stairX, deck.y - 0.03 - i * 0.2, z - tuck / 2], [1.5, 0.06, run + tuck]);
  }
  const rise = (steps - 1) * 0.2;
  const total = (steps - 1) * run;
  const beam = Math.hypot(rise, total) + 0.2;
  const slope: PieceOptions = { rotation: [Math.atan2(rise, total), 0, 0] };
  const stairMid: [number, number] = [deck.y - rise / 2, deck.zTo + run / 2 + total / 2];
  for (const side of [-1, 1]) {
    const x = stairX + side * 0.78;
    b.box('lab-graphite', [x, stairMid[0] - 0.1, stairMid[1]], [0.06, 0.26, beam], slope);
  }

  // Barandillas: borde de la plataforma, costado de la escalera y cierre entre ambas.
  const railX = edgeX - 0.05;
  const stairRailX = stairX + 0.78;
  for (const h of [0.5, 1.05]) {
    b.cylinder('lab-safety', [railX, deck.y + h, zMid], 0.025, length, ALONG_Z);
    const gapCenter: Vec3 = [(stairRailX + edgeX) / 2, deck.y + h, deck.zTo - 0.05];
    b.cylinder('lab-safety', gapCenter, 0.025, edgeX - stairRailX, ALONG_X);
  }
  for (let i = 0; i <= 7; i++) {
    const z = deck.zFrom + 0.1 + (i * (length - 0.15)) / 7;
    b.cylinder('lab-safety', [railX, deck.y + 0.53, z], 0.025, 1.06);
  }
  b.box('lab-safety', [stairRailX, stairMid[0] + 0.95, stairMid[1]], [0.05, 0.05, beam], slope);
  for (let i = 0; i < steps; i += 4) {
    const position: Vec3 = [stairRailX, deck.y - i * 0.2 + 0.45, deck.zTo + 0.15 + i * run];
    b.cylinder('lab-safety', position, 0.02, 1);
  }
}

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
  buildSwitches(builder);
  buildYard(builder);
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
      ...roomZones(margin),
    ],
    spawn: { position: [4, 0.05, 6.6], yaw: -0.05, pitch: -0.07 },
    pieces: builder.build(),
    signs: builder.signs,
    door: DOOR,
    benches,
    periodicTable: PERIODIC_TABLE,
    stations: builder.stations,
  };
}
