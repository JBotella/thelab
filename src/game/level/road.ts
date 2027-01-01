import type { Bounds } from '@/core/geometry';
import { IDENTITY, type Vec3 } from '@/core/math';
import { railEnd, RAILS } from '@/entities/mechanics/sled';
import { BASEMENT, CELLAR, COMPOUND, WALL, YARD } from './dimensions';
import { ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';
import type { JumpTrack } from '@/systems/vehicles/Jump';
import type { Course } from '@/systems/vehicles/Sprint';
import type { SlidingGate } from './types';

/** Línea de la valla del sur, en la que está la puerta. */
export const FENCE_Z = COMPOUND.south;

const post = (x: number, z: number) => ({
  shape: { kind: 'box', width: 0.26, height: 0.36, depth: 0.14 } as const,
  position: [x, 1.2, z] as Vec3,
  rotation: IDENTITY,
});

/** Entre la pista y la valla del oeste, a continuación del camino que rodea la nave. */
export const GATE: SlidingGate = {
  x: -20.6,
  // Corre por fuera de la valla.
  z: FENCE_Z + 0.16,
  width: 10,
  height: 2.2,
  thickness: 0.08,
  controls: [post(-25.6, FENCE_Z - 3), post(-26.3, FENCE_Z + 1)],
};

/** Recta de pruebas, desde la puerta hacia el sur. */
export const ROAD = { x: GATE.x, width: 10, from: YARD.to, length: 2000, turn: 40 } as const;
/** Tramo cronometrado: 1 km, con sitio de sobra para frenar. */
export const COURSE: Course = {
  start: ROAD.from + 100,
  split: 400,
  length: 1000,
  halfWidth: ROAD.width / 2 + 1.2,
};
const ROAD_END = ROAD.from + ROAD.length;
/** m de hierba alrededor de todo, en losas: con una sola, el choque perdería precisión. */
const TILE = 500;
const LAND = { x: [-6, 5], z: [-5, 10] } as const;
/** Hacia el sur, una franja más, hasta pasado el final de la vía más larga. */
const STRIP = { x: [-1, 1], to: 21 } as const;

/** Pista de saltos, paralela a la carretera y más allá de sus árboles. */
const RUNWAY = { width: 12, from: ROAD.from + 14, link: 12, landing: 500 } as const;
export const JUMP: JumpTrack = {
  x: ROAD.x - 45,
  halfWidth: RUNWAY.width / 2,
  lip: RUNWAY.from + 325,
  ramp: 45,
};
/** Inclinación de la rampa en su borde. */
const STEEPEST = (16 * Math.PI) / 180;

const isOnRoad = (x: number, z: number) =>
  z > YARD.to &&
  (Math.abs(x - ROAD.x) < ROAD.width / 2 + 4 ||
    Math.abs(x - JUMP.x) < RUNWAY.width / 2 + 4 ||
    // El camino que las une.
    (x > JUMP.x && x < ROAD.x && z < RUNWAY.from + RUNWAY.link + 4));

/** Por aquí no cabe un árbol. */
export const keepsClear = isOnRoad;

/** Por donde puede volar la cámara al otro lado de la puerta. */
export const roadZones = (margin: number): Bounds[] => {
  const top = 14;
  const [left, right] = [GATE.x - GATE.width / 2, GATE.x + GATE.width / 2];
  return [
    {
      min: [left + margin, margin, FENCE_Z - 1],
      max: [right - margin, top, FENCE_Z + 2],
    },
    {
      min: [ROAD.x - 150, margin, FENCE_Z + margin],
      max: [ROAD.x + 150, top, railEnd(RAILS[2]) + 60],
    },
  ];
};

/** La losa en la que está la nave, con el hueco del sótano. */
function buildCutTile(b: LevelBuilder) {
  const [x0, x1, z0, z1] = [-TILE / 2, TILE / 2, 20 - TILE / 2, 20 + TILE / 2];
  const [west, east] = [CELLAR.x[0] - WALL, CELLAR.x[1] + WALL];
  const [north, south] = [CELLAR.z[0] - WALL, BASEMENT.z[1] + WALL];
  for (const [a, c, e, g] of [
    [x0, x1, z0, north],
    [x0, x1, south, z1],
    [x0, west, north, south],
    [east, x1, north, south],
    // Debajo del almacén no hay sótano.
    [BASEMENT.x[1] + WALL, east, BASEMENT.z[0], south],
  ] as const) {
    b.box('lab-grass', [(a + c) / 2, -0.56, (e + g) / 2], [c - a, 1, g - e]);
  }
}

function buildLand(b: LevelBuilder) {
  const tile = (i: number, j: number) =>
    b.box('lab-grass', [i * TILE, -0.56, 20 + j * TILE], [TILE, 1, TILE]);
  for (let i: number = LAND.x[0]; i <= LAND.x[1]; i++) {
    for (let j: number = LAND.z[0]; j <= LAND.z[1]; j++) {
      // Por debajo del asfalto y del suelo de la nave, para no competir con ellos.
      if (i === 0 && j === 0) buildCutTile(b);
      else tile(i, j);
    }
  }
  for (let i: number = STRIP.x[0]; i <= STRIP.x[1]; i++) {
    for (let j = LAND.z[1] + 1; j <= STRIP.to; j++) tile(i, j);
  }
}

function buildAsphalt(b: LevelBuilder) {
  const { x, width, from, length, turn } = ROAD;
  const piece = 100;
  for (let z = from; z < ROAD_END; z += piece) {
    b.box('lab-asphalt', [x, -0.25, z + piece / 2], [width, 0.5, piece]);
  }
  // Al final, sitio de sobra para dar la vuelta.
  b.box('lab-asphalt', [x, -0.25, ROAD_END + turn / 2], [turn, 0.5, turn]);

  const paint = (at: number, z: number, w: number, d: number) =>
    b.box('lab-line', [at, 0.003, z], [w, 0.008, d], DECOR);
  for (const side of [-1, 1]) {
    paint(x + side * (width / 2 - 0.3), from + length / 2, 0.14, length - 1);
  }
  for (let z = from + 8; z < ROAD_END - 4; z += 12) paint(x, z, 0.14, 4);
}

/** Hitos cada 50 m y, cada 250, un cartel con lo que se lleva recorrido. */
function buildMarkers(b: LevelBuilder) {
  const { x, width, from, length } = ROAD;
  for (let meters = 50; meters <= length; meters += 50) {
    for (const side of [-1, 1]) {
      const at = x + side * (width / 2 + 0.7);
      b.box('lab-white', [at, 0.45, from + meters], [0.12, 0.9, 0.12], DECOR);
      b.box('lab-safety', [at, 0.96, from + meters], [0.13, 0.12, 0.13], DECOR);
    }
  }
  for (let meters = 250; meters <= length; meters += 250) {
    // A la derecha de quien se aleja, y de cara a él.
    const at: Vec3 = [x - width / 2 - 2.2, 2, from + meters];
    b.box('lab-graphite', [at[0], 1, at[2] + 0.13], [0.1, 2, 0.1], DECOR);
    b.sign({
      text: meters < 1000 ? `${meters} m` : `${(meters / 1000).toLocaleString('es')} km`,
      position: at,
      rotation: [0, Math.PI, 0],
      width: 2,
      height: 0.8,
    });
  }
}

/** Pórticos de la salida, los 400 m y la meta, y una línea a cuadros en el suelo. */
function buildCourse(b: LevelBuilder) {
  const { x, width } = ROAD;
  const { start, split, length } = COURSE;
  const height = 6;
  const side = width / 2 + 1.4;
  for (const [text, at] of [
    ['SALIDA', 0],
    [`${split} m`, split],
    ['META', length],
  ] as const) {
    const z = start + at;
    for (const way of [-1, 1]) {
      b.box('lab-graphite', [x + way * side, height / 2, z], [0.2, height, 0.2]);
    }
    b.box('lab-safety', [x, height, z], [side * 2 + 0.4, 0.25, 0.25]);
    b.sign({
      text,
      position: [x, height - 0.75, z],
      rotation: [0, Math.PI, 0],
      width: 4,
      height: 1.1,
    });
    const squares = 20;
    const size = width / squares;
    for (let i = 0; i < squares * 2; i++) {
      const [column, row] = [i % squares, Math.floor(i / squares)];
      const material = (column + row) % 2 ? 'lab-white' : 'lab-graphite';
      const at: Vec3 = [x - width / 2 + (column + 0.5) * size, 0.006, z + (row - 0.5) * size];
      b.box(material, at, [size, 0.012, size], DECOR);
    }
  }
}

/**
 * Rampa curva: de llano a `STEEPEST`. Tan tendida para no aplastar la suspensión a 200 km/h, y cada
 * losa empieza bajo la anterior: así, si roza el chasis, no hay un canto en el que engancharse.
 */
function buildRamp(b: LevelBuilder) {
  const { x, lip, ramp } = JUMP;
  const radius = ramp / Math.sin(STEEPEST);
  const slabs = 24;
  const thickness = 0.24;
  const overlap = 4;
  const at = (angle: number) => [radius * (1 - Math.cos(angle)), radius * Math.sin(angle)] as const;
  for (let i = 0; i < slabs; i++) {
    const angle = ((i + 0.5) / slabs) * STEEPEST;
    const [y, z] = at(angle);
    const long = (radius * STEEPEST) / slabs;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const center: Vec3 = [
      x,
      y - (cos * thickness + sin * overlap) / 2,
      lip - ramp + z + (sin * thickness - cos * overlap) / 2,
    ];
    const material = i >= slabs - 2 ? 'lab-safety' : 'lab-graphite';
    b.box(material, center, [RUNWAY.width, thickness, long + overlap], {
      rotation: [-angle, 0, 0],
    });
  }
  for (const share of [0.5, 0.75, 0.97]) {
    const [y, z] = at(share * STEEPEST);
    const height = y - thickness * 1.2;
    for (const side of [-1, 0, 1]) {
      const post: Vec3 = [x + side * (RUNWAY.width / 2 - 0.4), height / 2, lip - ramp + z];
      b.box('lab-graphite', post, [0.25, height, 0.25]);
    }
  }
}

/** Pista de saltos: carrera, rampa y donde caer, con los metros a la vista. */
function buildJump(b: LevelBuilder) {
  const { x, lip, ramp } = JUMP;
  const { width, from, link, landing } = RUNWAY;
  const right = ROAD.x - ROAD.width / 2;
  const left = x + width / 2;
  b.box('lab-asphalt', [(left + right) / 2, -0.25, from + link / 2], [right - left, 0.5, link]);
  const end = lip + landing;
  const piece = 100;
  for (let z = from; z < end; z += piece) {
    const long = Math.min(piece, end - z);
    b.box('lab-asphalt', [x, -0.25, z + long / 2], [width, 0.5, long]);
  }
  for (let z = from + link + 7; z < lip - ramp - 6; z += 12) {
    b.box('lab-line', [x, 0.003, z], [0.14, 0.008, 4], DECOR);
  }
  for (let meters = 10; meters <= landing - 10; meters += 10) {
    const isMain = meters % 50 === 0;
    const material = isMain ? 'lab-safety' : 'lab-line';
    b.box(material, [x, 0.003, lip + meters], [width - 0.6, 0.008, isMain ? 0.4 : 0.14], DECOR);
    if (!isMain) continue;
    const at: Vec3 = [x - width / 2 - 2.2, 2, lip + meters];
    b.box('lab-graphite', [at[0], 1, at[2] + 0.13], [0.1, 2, 0.1], DECOR);
    b.sign({
      text: `${meters} m`,
      position: at,
      rotation: [0, Math.PI, 0],
      width: 2,
      height: 0.8,
    });
  }
  const sign: Vec3 = [right - 5, 2.4, from + link + 1];
  for (const side of [-1.5, 1.5]) {
    b.box('lab-graphite', [sign[0] + side, 1.3, sign[2] + 0.13], [0.1, 2.6, 0.1]);
  }
  b.sign({
    text: 'SALTOS',
    subtitle: 'Rampa, por aquí a la derecha',
    position: sign,
    rotation: [0, Math.PI, 0],
    width: 3.8,
    height: 1.1,
  });
  buildRamp(b);
}

/** Carril, postes, cajas de mandos y cartel. La hoja se mueve: la ponen la simulación y la vista. */
function buildGateFrame(b: LevelBuilder) {
  const { x, z, width, height, controls } = GATE;
  b.box('lab-graphite', [x + width / 2, 0.012, z], [width * 2, 0.02, 0.1], DECOR);
  // Los que guían la hoja al correr, uno a cada lado de ella.
  for (const side of [-1, 1]) {
    b.box(
      'lab-safety',
      [x + width / 2 + 0.52, height / 2 + 0.2, z + side * 0.13],
      [0.11, 2.6, 0.09],
    );
  }
  b.box('lab-safety', [x - width / 2 - 0.1, height / 2 + 0.2, z], [0.12, 2.6, 0.2]);
  for (const [i, { shape, position }] of controls.entries()) {
    const outward = i === 0 ? -1 : 1;
    const [cx, cy, cz] = position;
    b.add('lab-graphite', shape, position, DECOR);
    b.box('lab-graphite', [cx, 0.5, cz], [0.1, 1.04, 0.1]);
    for (const [dy, material] of [
      [0.07, 'lab-screen'],
      [-0.07, 'lab-safety'],
    ] as const) {
      const button: Vec3 = [cx, cy + dy, cz + outward * 0.075];
      b.cylinder(material, button, 0.04, 0.03, { ...ALONG_Z, solid: false });
    }
  }
  const sign: Vec3 = [x + width / 2 + 3.2, 3.3, FENCE_Z - 0.1];
  for (const side of [-1.8, 1.8]) {
    b.box('lab-graphite', [sign[0] + side, 1.85, sign[2] + 0.13], [0.1, 3.7, 0.1]);
  }
  b.sign({
    text: 'CARRETERA',
    subtitle: 'Recta de pruebas de 2 km',
    position: sign,
    rotation: [0, Math.PI, 0],
    width: 4.6,
    height: 1.2,
  });
}

export function buildRoad(b: LevelBuilder) {
  buildLand(b);
  buildAsphalt(b);
  buildMarkers(b);
  buildCourse(b);
  buildJump(b);
  buildGateFrame(b);
}
