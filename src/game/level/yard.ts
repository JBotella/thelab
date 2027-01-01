import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import type { MaterialId } from '@/materials/catalog';
import {
  BUILDING,
  COMPOUND,
  DOORWAY,
  ENERGY_FIELD,
  WINDSOCK,
  HALF_D,
  PATH,
  PATH_EDGE,
  WALL,
  YARD,
  YARD_CENTER_X,
} from './dimensions';
import { isNearCrash } from './crashTrack';
import { isNearCatapult } from './catapult';
import { isNearTunnel } from './windTunnel';
import { isNearRail } from './rail';
import { isNearRing } from './rings';
import { railEnd, RAILS } from '@/entities/mechanics/sled';
import { keepsClear, ROAD } from './road';
import { ALONG_X, DECOR, type LevelBuilder } from './LevelBuilder';

const CENTER_Z = (YARD.from + YARD.to) / 2;
const DEPTH = YARD.to - YARD.from;
/** Pista recta, con una marca cada 5 m. */
const TRACK = { x: -13, width: 5, from: 11, length: 25 } as const;
const BUILD_ZONE = { x: 4, z: 17, size: 12 } as const;

const paint = (b: LevelBuilder, x: number, z: number, w: number, d: number, m: MaterialId) =>
  b.box(m, [x, 0.003, z], [w, 0.008, d], DECOR);

/** Eje del camino, a trazos, y su borde de fuera. */
function buildPathLines(b: LevelBuilder) {
  const { west, east, north } = PATH_EDGE;
  const middle = { west: west + PATH / 2, east: east - PATH / 2, north: north + PATH / 2 };
  for (let z = middle.north + 2; z < HALF_D; z += 3) {
    for (const x of [middle.west, middle.east]) paint(b, x, z, 0.12, 1.4, 'lab-line');
  }
  for (let x = middle.west + 2; x < middle.east - 1; x += 3) {
    paint(b, x, middle.north, 1.4, 0.12, 'lab-line');
  }
  const long = YARD.from - north - 0.5;
  for (const x of [west + 0.4, east - 0.4]) {
    paint(b, x, north + 0.4 + long / 2, 0.1, long, 'lab-safety');
  }
  paint(b, (west + east) / 2, north + 0.4, east - west - 0.9, 0.1, 'lab-safety');
}

/** Por donde puede volar la cámara alrededor de la nave. */
export const pathZones = (margin: number): Bounds[] => {
  const { west, east, north } = PATH_EDGE;
  const top = 14;
  const wall = WALL + margin;
  return [
    {
      min: [west + margin, margin, north + margin],
      max: [BUILDING.west - wall, top, HALF_D + WALL + 1],
    },
    {
      min: [BUILDING.east + wall, margin, north + margin],
      max: [east - margin, top, HALF_D + WALL + 1],
    },
    {
      min: [west + margin, margin, north + margin],
      max: [east - margin, top, BUILDING.north - wall],
    },
  ];
};

function buildGround(b: LevelBuilder) {
  b.box('lab-asphalt', [YARD_CENTER_X, -0.25, CENTER_Z], [YARD.right - YARD.left, 0.5, DEPTH]);
  // El camino que rodea la nave. Empieza donde acaba su losa.
  const { west, east, north } = PATH_EDGE;
  const slab = {
    west: BUILDING.west - 0.5,
    east: BUILDING.east + 0.5,
    north: BUILDING.north - 0.5,
  };
  const pave = (x0: number, x1: number, z0: number, z1: number) =>
    b.box('lab-asphalt', [(x0 + x1) / 2, -0.25, (z0 + z1) / 2], [x1 - x0, 0.5, z1 - z0]);
  pave(west, slab.west, north, YARD.from);
  pave(slab.east, east, north, YARD.from);
  pave(slab.west, slab.east, north, slab.north);
  buildPathLines(b);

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

/** x y z de cada farola. */
export const LAMP_POSTS = [
  [-9, 13],
  [-9, 33],
  [11.5, 25],
  [18.5, 17],
  [PATH_EDGE.west + 0.7, -3],
  [7.5, PATH_EDGE.north + 0.7],
  [PATH_EDGE.east - 0.7, -7],
] as const;

function buildLampPosts(b: LevelBuilder) {
  for (const [x, z] of LAMP_POSTS) {
    b.cylinder('lab-graphite', [x, 2.5, z], 0.07, 5);
    b.box('lab-graphite', [x, 5.05, z], [0.9, 0.1, 0.3], DECOR);
    b.box('lab-lamp', [x, 4.985, z], [0.8, 0.04, 0.22], DECOR);
  }
}

/** Arbolado al otro lado de la valla, por sus cuatro lados. Siempre el mismo. */
function buildTrees(b: LevelBuilder) {
  const { west, east, north, south } = COMPOUND;
  const [wide, deep] = [east - west + 24, south - north + 24];
  const count = 104;
  for (let i = 0; i < count; i++) {
    const wobble = ((i * 7919) % 100) / 100;
    const other = ((i * 104729) % 100) / 100;
    const away = 7 + wobble * 20;
    let along = (i / count) * 2 * (wide + deep);
    let spot: readonly [number, number];
    if (along < wide) spot = [west - 12 + along, south + away];
    else if ((along -= wide) < deep) spot = [east + away, south + 12 - along];
    else if ((along -= deep) < wide) spot = [east + 12 - along, north - away];
    else spot = [west - away, north - 12 + along - wide];
    const [x, z] = [spot[0] + other * 3, spot[1] + wobble * 2];
    const isFree = ![
      keepsClear,
      isNearRing,
      isNearRail,
      isNearCrash,
      isNearTunnel,
      isNearCatapult,
    ].some((near) => near(x, z));
    if (isFree) plantTree(b, x, z, 5 + other * 4);
  }
  // Y unos pocos dentro, donde no estorban.
  for (const [x, z, height] of [
    [-44, -50.9, 7],
    [-37, -51, 5.5],
    [-30.5, -50.8, 6.5],
    [24, -37, 7],
    [30, -46, 6],
    [35, -33, 5.5],
    [25, -51, 6.5],
    [36, -22, 6],
  ] as const)
    plantTree(b, x, z, height);
}

/** A los dos lados de la carretera. */
function buildAvenue(b: LevelBuilder) {
  for (let i = 0; i < 90; i++) {
    const wobble = ((i * 7919) % 100) / 100;
    const away = ROAD.width / 2 + 7 + wobble * 22;
    const x = ROAD.x + (i % 2 ? away : -away);
    const z = YARD.to + 45 + i * 22;
    if (![isNearRail, isNearCrash, isNearTunnel, isNearCatapult].some((near) => near(x, z)))
      plantTree(b, x, z, 5 + wobble * 4);
  }
  // Donde ya no hay carretera, junto a la vía: sin ellos no se nota lo deprisa que se va.
  for (let i = 0; ; i++) {
    const wobble = ((i * 7919) % 100) / 100;
    const z = ROAD.from + ROAD.length + ROAD.turn + 60 + i * 40;
    if (z > railEnd(RAILS[2])) break;
    const away = 18 + wobble * 22;
    const x = RAILS[1].x + (i % 2 ? away : -away);
    if (!isNearCatapult(x, z)) plantTree(b, x, z, 5 + wobble * 4);
  }
}

/** La mitad, pinos; los demás, de copa redonda o altos y finos. Siempre los mismos. */
const KINDS = ['pine', 'oak', 'pine', 'poplar', 'pine', 'oak'] as const;
function plantTree(b: LevelBuilder, x: number, z: number, height: number) {
  const at = b.trees.length;
  const kind = KINDS[(at * 7 + (at >> 2)) % KINDS.length]!;
  // Los pinos son más altos que los robles.
  const tall = height * (kind === 'oak' ? 0.95 : 1.15);
  b.trees.push({ x, z, height: tall, kind, turn: (at * 2.399963) % (Math.PI * 2) });
}

/** Zona despejada para placas solares y aspas, con cimientos y el mástil de la manga de viento. */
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
  // La manga la mueve el viento: la dibuja `WindView`.
  b.cylinder('lab-graphite', [WINDSOCK[0], 2.5, WINDSOCK[2]], 0.05, 5);
  // De cara a la persiana, y lo bastante al fondo para que entre en la vista al salir por ella.
  const sign: Vec3 = [x - width / 2 - 1, 2.5, z + 3];
  const turn = Math.atan2(DOORWAY.x - sign[0], HALF_D - sign[2]);
  const rotation: Vec3 = [0, turn, 0];
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  for (const along of [-2, 2]) {
    // Por detrás del cartel.
    const post: Vec3 = [
      sign[0] + along * cos - 0.14 * sin,
      1.5,
      sign[2] - along * sin - 0.14 * cos,
    ];
    b.box('lab-graphite', post, [0.1, 3, 0.1], { rotation });
  }
  b.sign({
    text: 'RENOVABLES',
    subtitle: 'Sol y viento',
    position: sign,
    rotation,
    width: 5,
    height: 1.35,
  });
}

function buildFacade(b: LevelBuilder) {
  const z = HALF_D + WALL;
  const { x, width } = DOORWAY;
  const [left, right] = [x - width / 2 - 0.2, x + width / 2 + 0.2];
  const corner = WALL + 0.02;
  for (const [from, to] of [
    [BUILDING.west - corner, left],
    [right, BUILDING.east + corner],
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
    position: [x, 5.9, z + 0.08],
    rotation: [0, 0, 0],
    width: 5,
    height: 1.25,
  });
}

export function buildYard(b: LevelBuilder) {
  buildGround(b);
  buildTrack(b);
  buildObstacles(b);
  buildEnergyField(b);
  buildLampPosts(b);
  buildTrees(b);
  buildAvenue(b);
  buildFacade(b);
}
