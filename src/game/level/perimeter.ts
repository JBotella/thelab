import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import {
  ANNEX,
  COMPOUND,
  DOME,
  FIELDS,
  LOOP,
  OBSERVATORY,
  PATH_EDGE,
  WALL,
  YARD,
} from './dimensions';
import { ALONG_X, ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';
import { GATE, ROAD } from './road';

const HALF = LOOP.width / 2;
const SIDES = {
  west: [LOOP.west - HALF, LOOP.west + HALF],
  east: [LOOP.east - HALF, LOOP.east + HALF],
  north: [LOOP.north - HALF, LOOP.north + HALF],
  south: [YARD.to, LOOP.south + HALF],
} as const;
/** Ramales: x e y de sus bordes, de la carretera a cada sitio. */
const BRANCHES = [
  // Al camino de la nave, por el noroeste y por el este.
  [-23.4, -17.4, SIDES.north[1], PATH_EDGE.north],
  [PATH_EDGE.east, SIDES.east[0], -20, -14],
  // Al planetario y al telescopio, desde el patio.
  [SIDES.west[1], YARD.left, 25.3, 29.7],
] as const;

/** Una sola valla, con la puerta a la carretera larga. */
function buildFence(b: LevelBuilder): void {
  const run = (from: readonly [number, number], length: number, alongX: boolean) => {
    const at = (along: number, y: number): Vec3 =>
      alongX ? [from[0] + along, y, from[1]] : [from[0], y, from[1] + along];
    const posts = Math.max(1, Math.round(length / 3.5));
    for (let i = 0; i <= posts; i++)
      b.box('lab-graphite', at((i * length) / posts, 1.1), [0.09, 2.2, 0.09]);
    for (let i = 0; i < 6; i++)
      b.cylinder(
        i === 5 ? 'lab-safety' : 'steel',
        at(length / 2, 0.3 + i * 0.36),
        0.022,
        length,
        alongX ? ALONG_X : ALONG_Z,
      );
  };
  const { west, east, north, south } = COMPOUND;
  const [left, right] = [GATE.x - GATE.width / 2, GATE.x + GATE.width / 2];
  run([west, south], left - west, true);
  run([right, south], east - right, true);
  run([west, north], east - west, true);
  for (const x of [west, east]) run([x, north], south - north, false);
}

function buildLoop(b: LevelBuilder): void {
  const pave = (x0: number, x1: number, z0: number, z1: number) =>
    b.box('lab-asphalt', [(x0 + x1) / 2, -0.25, (z0 + z1) / 2], [x1 - x0, 0.5, z1 - z0]);
  const { west, east, north, south } = SIDES;
  pave(west[0], east[1], north[0], north[1]);
  pave(west[0], west[1], north[1], south[1]);
  pave(east[0], east[1], north[1], south[1]);
  // La del sur, a cada lado de la carretera larga, que ya la cruza.
  pave(west[1], ROAD.x - ROAD.width / 2, south[0], south[1]);
  pave(ROAD.x + ROAD.width / 2, east[0], south[0], south[1]);
  for (const [x0, x1, z0, z1] of BRANCHES) pave(x0, x1, z0, z1);

  const paint = (x: number, z: number, w: number, d: number) =>
    b.box('lab-line', [x, 0.003, z], [w, 0.008, d], DECOR);
  const clear = 7;
  for (let x = LOOP.west + clear; x < LOOP.east - 4; x += 4) {
    paint(x, LOOP.north, 1.8, 0.12);
    if (Math.abs(x - ROAD.x) > ROAD.width / 2 + 1.5) paint(x, LOOP.south, 1.8, 0.12);
  }
  for (let z = LOOP.north + clear; z < LOOP.south - 4; z += 4)
    for (const x of [LOOP.west, LOOP.east]) paint(x, z, 0.12, 1.8);
  // La línea de fuera, seguida.
  const edge = 0.35;
  const [far, near] = [west[0] + edge, east[1] - edge];
  const [top, low] = [north[0] + edge, south[1] - edge];
  paint((far + near) / 2, top, near - far, 0.1);
  for (const x of [far, near]) paint(x, (top + low) / 2, 0.1, low - top - 0.1);
  for (const [x0, x1] of [
    [far, ROAD.x - ROAD.width / 2 - 0.1],
    [ROAD.x + ROAD.width / 2 + 0.1, near],
  ] as const)
    paint((x0 + x1) / 2, low, x1 - x0, 0.1);
}

export function buildPerimeter(b: LevelBuilder): void {
  buildLoop(b);
  buildFence(b);
}

/** Por donde puede volar la cámara entre unos edificios y otros. */
export const perimeterZones = (margin: number): Bounds[] => {
  const { west, east, north, south } = COMPOUND;
  const gap = WALL + margin + 0.1;
  const box = (x0: number, x1: number, z0: number, z1: number): Bounds => ({
    min: [x0 + margin, margin, z0 + margin],
    max: [x1 - margin, 14, z1 - margin],
  });
  return [
    box(west, east, north, FIELDS.z[0] - gap),
    box(west, ANNEX.x[0] - gap, north, south),
    box(PATH_EDGE.east - 1, east, north, south),
    box(west, FIELDS.x[0] - gap, north, ANNEX.z[0] - gap),
    box(ANNEX.x[1] + gap, FIELDS.x[0] - gap, north, PATH_EDGE.north + 1),
    box(FIELDS.x[1] + gap, east, north, PATH_EDGE.north + 1),
    box(west, DOME.x - DOME.radius - gap, OBSERVATORY.z[1] + gap, south),
    box(west, YARD.left + 1, DOME.z + DOME.radius + gap, 30),
    box(west, east, YARD.to - 1, south),
  ];
};
