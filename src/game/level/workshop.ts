import type { Vec3 } from '@/core/math';
import type { MaterialId } from '@/materials/catalog';
import { LevelBuilder, type PieceOptions } from './LevelBuilder';
import type { Level } from './types';

/** Dimensiones interiores de la nave. */
export const ROOM = { width: 24, depth: 16, height: 6 } as const;
/** Centrada en el origen: sus líneas coinciden con la cuadrícula de construcción. */
const BUILD_ZONE = { x: 0, z: 0, width: 10, depth: 8 } as const;
/** Cartel de la pared norte: centro de su cara visible y tamaño. */
export const SIGN = { position: [4.4, 3.15, -7.6], width: 6.8, height: 1.7 } as const;

const HALF_W = ROOM.width / 2;
const HALF_D = ROOM.depth / 2;
const WALL = 0.3;

const DECOR: PieceOptions = { solid: false };
const ALONG_X: PieceOptions = { rotation: [0, 0, Math.PI / 2] };
const ALONG_Z: PieceOptions = { rotation: [Math.PI / 2, 0, 0] };

function buildShell(b: LevelBuilder) {
  const { width, depth, height } = ROOM;
  b.box('lab-floor', [0, -0.25, 0], [width + 1, 0.5, depth + 1]);

  for (const side of [-1, 1]) {
    const wallZ = side * (HALF_D + WALL / 2);
    const wallX = side * (HALF_W + WALL / 2);
    b.box('lab-wall', [0, height / 2, wallZ], [width + WALL * 2, height, WALL]);
    b.box('lab-wall', [wallX, height / 2, 0], [WALL, height, depth]);
    // Zócalo de color y remate naranja.
    b.box('lab-petrol', [0, 0.6, side * (HALF_D - 0.03)], [width, 1.2, 0.06]);
    b.box('lab-petrol', [side * (HALF_W - 0.03), 0.6, 0], [0.06, 1.2, depth]);
    b.box('lab-safety', [0, 1.225, side * (HALF_D - 0.04)], [width, 0.05, 0.08]);
    b.box('lab-safety', [side * (HALF_W - 0.04), 1.225, 0], [0.08, 0.05, depth]);
  }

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
      b.box('lab-graphite', [x, ROOM.height / 2, z], [0.08, ROOM.height, 0.3]);
      b.box('lab-graphite', [x, ROOM.height / 2, z + 0.14], [0.3, ROOM.height, 0.04]);
      b.box('lab-graphite', [x, ROOM.height / 2, z - 0.14], [0.3, ROOM.height, 0.04]);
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

function buildWorkbench(b: LevelBuilder) {
  const x = -3;
  const z = -HALF_D + 0.95;
  b.box('wood', [x, 0.88, z], [4.4, 0.08, 1]);
  b.box('lab-graphite', [x, 0.8, z], [4.2, 0.08, 0.86]);
  b.box('steel', [x, 0.25, z], [4.1, 0.03, 0.8]);
  for (const dx of [-2.05, 2.05]) {
    for (const dz of [-0.4, 0.4]) b.box('lab-graphite', [x + dx, 0.38, z + dz], [0.08, 0.76, 0.08]);
  }
  // Cajonera.
  b.box('lab-petrol', [x + 1.5, 0.52, z], [0.8, 0.5, 0.76]);
  for (const y of [0.37, 0.53, 0.69]) {
    b.box('steel', [x + 1.5, y, z + 0.4], [0.4, 0.025, 0.03], DECOR);
  }

  // Panel de herramientas con su luz.
  const wall = -HALF_D + 0.36;
  b.box('lab-graphite', [x, 2, wall], [3.4, 1.3, 0.05]);
  for (let i = 0; i < 6; i++) {
    const toolX = x - 1.35 + i * 0.3;
    b.cylinder('plastic', [toolX, 1.82, wall + 0.06], 0.028, 0.2, DECOR);
    b.cylinder('steel', [toolX, 2.06, wall + 0.06], 0.012, 0.3 + (i % 3) * 0.06, DECOR);
  }
  b.box('wood', [x + 0.75, 1.9, wall + 0.06], [0.05, 0.5, 0.04], DECOR);
  b.box('steel', [x + 0.75, 2.2, wall + 0.07], [0.3, 0.11, 0.09], DECOR);
  for (const [i, radius] of [0.2, 0.14, 0.09].entries()) {
    const position: Vec3 = [x + 1.35, 2.38 - i * 0.36, wall + 0.05];
    b.cylinder('copper', position, radius, 0.04, { ...ALONG_Z, solid: false });
  }
  b.box('lab-lamp', [x, 2.74, wall + 0.16], [3.2, 0.03, 0.07], DECOR);
  b.box('lab-graphite', [x, 2.78, wall + 0.1], [3.4, 0.05, 0.26], DECOR);

  // Soporte del cartel.
  const [signX, signY, signZ] = SIGN.position;
  b.box('lab-petrol', [signX, signY, signZ - 0.04], [SIGN.width, SIGN.height, 0.07], DECOR);
}

function buildShelves(b: LevelBuilder) {
  const x = HALF_W - 0.55;
  const crates: readonly MaterialId[] = ['wood', 'lab-petrol', 'plastic', 'lab-graphite', 'steel'];
  for (const [unit, z] of [-5, -1.8, 1.4].entries()) {
    for (const dx of [-0.36, 0.36]) {
      for (const dz of [-1.4, 1.4]) {
        b.box('lab-graphite', [x + dx, 1.4, z + dz], [0.07, 2.8, 0.07]);
      }
    }
    for (const [level, y] of [0.2, 1, 1.8, 2.6].entries()) {
      // El larguero sobresale de los postes y de la balda: si compartieran plano, parpadearían.
      b.box('lab-safety', [x - 0.385, y - 0.02, z], [0.05, 0.1, 2.9]);
      b.box('steel', [x, y, z], [0.74, 0.05, 2.8]);
      for (let i = 0; i < 4; i++) {
        // Variación fija: la estantería es siempre la misma, pero no parece repetida.
        const pick = unit * 7 + level * 5 + i * 3;
        if (pick % 4 === 1) continue;
        const height = 0.28 + (pick % 3) * 0.12;
        b.box(
          crates[pick % crates.length]!,
          [x, y + 0.025 + height / 2, z - 1 + i * 0.67],
          [0.5, height, 0.42 + (pick % 2) * 0.12],
        );
      }
    }
  }
}

function buildMezzanine(b: LevelBuilder) {
  const deck = { width: 3.5, y: 2.6, zFrom: -HALF_D, zTo: 2.5 };
  const deckX = -HALF_W + deck.width / 2;
  const edgeX = -HALF_W + deck.width;
  const length = deck.zTo - deck.zFrom;
  const zMid = (deck.zFrom + deck.zTo) / 2;

  b.box('steel', [deckX, deck.y - 0.05, zMid], [deck.width, 0.1, length]);
  b.box('lab-safety', [edgeX + 0.02, deck.y - 0.12, zMid], [0.06, 0.26, length + 0.02]);
  for (const z of [deck.zFrom + 0.8, zMid, deck.zTo - 0.1]) {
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

function buildRollerDoor(b: LevelBuilder) {
  const x = 3;
  const z = HALF_D - 0.12;
  b.box('steel', [x, 2, z], [5, 4, 0.1]);
  for (let i = 0; i < 20; i++)
    b.box('steel', [x, 0.1 + i * 0.2, z - 0.06], [4.98, 0.15, 0.05], DECOR);
  for (const side of [-1, 1]) {
    b.box('lab-safety', [x + side * 2.6, 2.1, z - 0.05], [0.2, 4.2, 0.24]);
  }
  b.box('lab-graphite', [x, 4.25, z - 0.12], [5.6, 0.5, 0.4]);
}

export function createWorkshop(): Level {
  const builder = new LevelBuilder();
  buildShell(builder);
  buildStructure(builder);
  buildFloorMarkings(builder);
  buildWorkbench(builder);
  buildShelves(builder);
  buildMezzanine(builder);
  buildRollerDoor(builder);
  const margin = 0.25;
  return {
    bounds: {
      min: [margin - HALF_W, margin, margin - HALF_D],
      max: [HALF_W - margin, ROOM.height - margin, HALF_D - margin],
    },
    spawn: { position: [5.2, 0.05, 6.4], yaw: 0.5, pitch: -0.07 },
    pieces: builder.build(),
  };
}
