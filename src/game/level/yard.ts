import type { Vec3 } from '@/core/math';
import type { MaterialId } from '@/materials/catalog';
import {
  DOORWAY,
  ENERGY_FIELD,
  FAR_WALL,
  HALF_D,
  HALF_W,
  WALL,
  YARD,
  YARD_CENTER_X,
} from './dimensions';
import { ALONG_X, ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';

const CENTER_Z = (YARD.from + YARD.to) / 2;
const DEPTH = YARD.to - YARD.from;
/** Pista recta, con una marca cada 5 m. */
const TRACK = { x: -13, width: 5, from: 11, length: 25 } as const;
const BUILD_ZONE = { x: 4, z: 17, size: 12 } as const;

const paint = (b: LevelBuilder, x: number, z: number, w: number, d: number, m: MaterialId) =>
  b.box(m, [x, 0.003, z], [w, 0.008, d], DECOR);

function buildGround(b: LevelBuilder) {
  b.box('lab-asphalt', [YARD_CENTER_X, -0.25, CENTER_Z], [YARD.right - YARD.left, 0.5, DEPTH]);
  // Por debajo del asfalto y del suelo de la nave, para no competir con ellos.
  b.box('lab-grass', [0, -0.56, 20], [260, 1, 260]);

  const { x, z, size } = BUILD_ZONE;
  for (const side of [-1, 1]) {
    paint(b, x, z + (side * size) / 2, size + 0.12, 0.12, 'lab-safety');
    paint(b, x + (side * size) / 2, z, 0.12, size - 0.12, 'lab-safety');
  }
}

function buildTrack(b: LevelBuilder) {
  const { x, width, from, length } = TRACK;
  for (const side of [-1, 1]) {
    paint(b, x + (side * width) / 2, from + length / 2, 0.12, length + 0.12, 'lab-line');
  }
  for (let meters = 0; meters <= length; meters += 5) {
    const material = meters === 0 ? 'lab-safety' : 'lab-line';
    paint(b, x, from + meters, width - 0.12, meters === 0 ? 0.3 : 0.1, material);
    b.signs.push({
      text: meters === 0 ? 'SALIDA' : `${meters} m`,
      position: [x + width / 2 + 0.85, 0.02, from + meters],
      rotation: [-Math.PI / 2, 0, 0],
      width: 1.4,
      height: 0.5,
    });
  }

  // Muro de choque, con franjas de aviso.
  const wallZ = from + length + 1.2;
  b.box('concrete', [x, 1.2, wallZ], [width, 2.4, 0.8]);
  for (let i = 0; i < 5; i++) {
    b.box('lab-safety', [x - 2 + i, 1.2, wallZ - 0.405], [0.4, 2, 0.02], DECOR);
  }
}

/** Rampas, baches y escalones para probar vehículos. */
function buildObstacles(b: LevelBuilder) {
  const ramp = { x: 14, width: 3, height: 1.2 };
  const { width, height } = ramp;
  const gentle = { kind: 'wedge', width, height, depth: 5 } as const;
  b.add('concrete', gentle, [ramp.x, height / 2, 28], { rotation: [0, Math.PI, 0] });
  b.box('concrete', [ramp.x, height / 2, 32], [width, height, 3]);
  b.add('concrete', { ...gentle, depth: 2.6 }, [ramp.x, height / 2, 34.8]);

  // Cilindros medio enterrados que asoman 12 cm.
  for (let i = 0; i < 7; i++) {
    b.cylinder('lab-safety', [-5.5, -0.18, 26 + i * 1.3], 0.3, 4, ALONG_X);
  }
  for (const [i, step] of [0.1, 0.2, 0.3, 0.45].entries()) {
    b.box('concrete', [1 + i * 2.2, step / 2, 31], [1.6, step, 1.6]);
  }
}

function buildContainers(b: LevelBuilder) {
  const containers: readonly [number, MaterialId][] = [
    [13, 'lab-petrol'],
    [20, 'lab-safety'],
  ];
  for (const [z, material] of containers) {
    const x = 14.8;
    b.box(material, [x, 1.35, z], [2.4, 2.6, 6]);
    for (const dx of [-1.1, 1.1]) b.box('lab-graphite', [x + dx, 0.025, z], [0.2, 0.05, 5.9]);
    for (let i = 0; i < 14; i++) {
      for (const side of [-1, 1]) {
        b.box(material, [x + side * 1.21, 1.35, z - 2.6 + i * 0.4], [0.04, 2.3, 0.18], DECOR);
      }
    }
  }
}

function buildFence(b: LevelBuilder) {
  const run = (from: Vec3, length: number, alongX: boolean) => {
    const posts = Math.round(length / 3);
    for (let i = 0; i <= posts; i++) {
      const along = (i * length) / posts;
      const post: Vec3 = alongX ? [from[0] + along, 1.1, from[2]] : [from[0], 1.1, from[2] + along];
      b.box('lab-graphite', post, [0.09, 2.2, 0.09]);
    }
    const middle = (y: number): Vec3 =>
      alongX ? [from[0] + length / 2, y, from[2]] : [from[0], y, from[2] + length / 2];
    for (let i = 0; i < 6; i++) {
      const rail = alongX ? ALONG_X : ALONG_Z;
      b.cylinder(i === 5 ? 'lab-safety' : 'steel', middle(0.3 + i * 0.36), 0.022, length, rail);
    }
  };
  const [left, right] = [YARD.left + 0.2, YARD.right - 0.2];
  const start = HALF_D + 0.65;
  const end = YARD.to - 0.2;
  run([left, 0, end], right - left, true);
  for (const x of [left, right]) run([x, 0, start], end - start, false);
  // Hasta la esquina de las salas.
  const corner = FAR_WALL + WALL;
  run([left, 0, start], -corner - left, true);
  run([corner, 0, start], right - corner, true);
}

function buildLampPosts(b: LevelBuilder) {
  for (const [x, z] of [
    [-9, 13],
    [-9, 33],
    [11.5, 25],
    [18.5, 24],
  ] as const) {
    b.cylinder('lab-graphite', [x, 2.5, z], 0.07, 5);
    b.box('lab-graphite', [x, 5.05, z], [0.9, 0.1, 0.3], DECOR);
    b.box('lab-lamp', [x, 4.985, z], [0.8, 0.04, 0.22], DECOR);
  }
}

/** Arbolado al otro lado de la valla. Siempre el mismo, aunque no parezca regular. */
function buildTrees(b: LevelBuilder) {
  for (let i = 0; i < 46; i++) {
    const wobble = ((i * 7919) % 100) / 100;
    const other = ((i * 104729) % 100) / 100;
    const along = i / 46;
    const distance = 8 + wobble * 22;
    // Recorre los tres lados abiertos del patio.
    const [x, z] =
      along < 0.3
        ? [YARD.left - distance, 2 + (along / 0.3) * 42]
        : along < 0.7
          ? [
              YARD.left - 8 + ((along - 0.3) / 0.4) * (YARD.right - YARD.left + 16),
              YARD.to + distance,
            ]
          : [YARD.right + distance, 2 + ((along - 0.7) / 0.3) * 42];
    const height = 5 + other * 4;
    const base: Vec3 = [x + other * 3, 0, z + wobble * 2];
    b.cylinder('lab-bark', [base[0], 0.8, base[2]], 0.18, 1.9, DECOR);
    for (const [level, size] of [1, 0.75, 0.5].entries()) {
      b.add(
        'lab-foliage',
        { kind: 'cone', radius: height * 0.26 * size, height: height * 0.45 },
        [base[0], 1.4 + height * (0.2 + level * 0.22), base[2]],
        DECOR,
      );
    }
  }
}

/** Zona despejada para placas solares y aspas, con cimientos y una manga de viento. */
function buildEnergyField(b: LevelBuilder) {
  const { x, z, width, depth } = ENERGY_FIELD;
  for (const side of [-1, 1]) {
    paint(b, x, z + (side * depth) / 2, width + 0.12, 0.12, 'lab-safety');
    paint(b, x + (side * width) / 2, z, 0.12, depth - 0.12, 'lab-safety');
  }
  for (let i = 0; i < 6; i++) {
    const base: Vec3 = [x + (i % 2 ? 4.5 : -0.5), 0.06, z + 2 + Math.floor(i / 2) * 4];
    b.box('concrete', base, [3, 0.12, 2]);
  }
  const pole: Vec3 = [x + width / 2 - 0.8, 2.5, z - depth / 2 + 0.8];
  b.cylinder('lab-graphite', pole, 0.05, 5);
  // Lo que el viento del laboratorio empuja: hacia la nave.
  for (let i = 0; i < 4; i++) {
    const material = i % 2 ? 'lab-white' : 'lab-safety';
    b.cylinder(material, [pole[0], 4.8, pole[2] - 0.25 - i * 0.35], 0.2 - i * 0.03, 0.35, {
      ...ALONG_Z,
      solid: false,
    });
  }
  // De cara a quien sale por la persiana.
  const sign: Vec3 = [x - width / 2, 1.7, z - depth / 2 + 3];
  for (const dz of [-1.3, 1.3]) {
    b.box('lab-graphite', [sign[0] + 0.14, 1, sign[2] + dz], [0.08, 2, 0.08]);
  }
  b.sign({
    text: 'RENOVABLES',
    subtitle: 'Sol y viento',
    position: sign,
    rotation: [0, -Math.PI / 2, 0],
    width: 3,
    height: 0.8,
  });
}

function buildFacade(b: LevelBuilder) {
  const z = HALF_D + WALL;
  const { x, width } = DOORWAY;
  const [left, right] = [x - width / 2 - 0.2, x + width / 2 + 0.2];
  const corner = HALF_W + WALL + 0.02;
  for (const [from, to] of [
    [-corner, left],
    [right, corner],
  ] as const) {
    b.box('lab-petrol', [(from + to) / 2, 0.6, z + 0.02], [to - from, 1.2, 0.06]);
    b.box('lab-safety', [(from + to) / 2, 1.225, z + 0.03], [to - from, 0.05, 0.08]);
  }
  for (const side of [left + 0.12, right - 0.12]) {
    b.box('lab-safety', [side, 2.1, z + 0.02], [0.2, 4.2, 0.14]);
  }
  b.box('lab-graphite', [x, 4.28, z + 0.45], [width + 1, 0.1, 0.9]);
  b.sign({
    text: 'THE LAB',
    subtitle: 'Build. Experiment. Discover.',
    position: [x, 5.2, z + 0.08],
    rotation: [0, 0, 0],
    width: 5,
    height: 1.25,
  });
}

export function buildYard(b: LevelBuilder) {
  buildGround(b);
  buildTrack(b);
  buildObstacles(b);
  buildContainers(b);
  buildEnergyField(b);
  buildFence(b);
  buildLampPosts(b);
  buildTrees(b);
  buildFacade(b);
}
