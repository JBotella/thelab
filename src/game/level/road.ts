import type { Bounds } from '@/core/geometry';
import { IDENTITY, type Vec3 } from '@/core/math';
import { YARD } from './dimensions';
import { ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';
import type { Course } from '@/systems/vehicles/Sprint';
import type { SlidingGate } from './types';

/** Línea de la valla del fondo del patio. */
export const FENCE_Z = YARD.to - 0.2;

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

const isOnRoad = (x: number, z: number) => z > YARD.to && Math.abs(x - ROAD.x) < ROAD.width / 2 + 4;

/** Por aquí no cabe un árbol. */
export const keepsClear = isOnRoad;

/** Por donde puede volar la cámara al otro lado de la puerta. */
export const roadZones = (margin: number): Bounds[] => {
  const top = 14;
  const [left, right] = [GATE.x - GATE.width / 2, GATE.x + GATE.width / 2];
  return [
    {
      min: [left + margin, margin, YARD.to - 1],
      max: [right - margin, top, YARD.to + 2],
    },
    {
      min: [ROAD.x - 150, margin, YARD.to + margin],
      max: [ROAD.x + 150, top, ROAD_END + ROAD.turn + 40],
    },
  ];
};

function buildLand(b: LevelBuilder) {
  for (let i = LAND.x[0]; i <= LAND.x[1]; i++) {
    for (let j = LAND.z[0]; j <= LAND.z[1]; j++) {
      // Por debajo del asfalto y del suelo de la nave, para no competir con ellos.
      b.box('lab-grass', [i * TILE, -0.56, 20 + j * TILE], [TILE, 1, TILE]);
    }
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
  buildGateFrame(b);
}
