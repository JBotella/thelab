import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { BASEMENT, CELLAR, ROOM_DOOR, WALL } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { exitLight } from './switches';

const { floor: FLOOR, ceiling: CEILING } = BASEMENT;
const [WEST, EAST] = CELLAR.x;
const [NORTH, SOUTH] = CELLAR.z;
const HALF_DOOR = ROOM_DOOR.width / 2;
const TOP = FLOOR + ROOM_DOOR.height;
/** La puerta de dentro: entre la segunda sala y la tercera. */
const INNER = {
  x: [CELLAR.rooms[1].x[1], CELLAR.rooms[2].x[0]],
  z: [CELLAR.inner - HALF_DOOR, CELLAR.inner + HALF_DOOR],
} as const;

/** x de las luminarias de cada sala. */
const LAMPS = [
  [-9.6, -4.5],
  [0, 4],
  [8.2, 12.7, 17.2],
] as const;
const ROWS = [-15.4, -10.6] as const;

/** Debajo de los laboratorios, con su misma planta: otras tres salas. */
export function buildCellar(b: LevelBuilder): void {
  const between = (material: Parameters<LevelBuilder['box']>[0], from: Vec3, to: Vec3) =>
    b.box(
      material,
      [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
      [to[0] - from[0], to[1] - from[1], to[2] - from[2]],
    );
  const wall = (x0: number, x1: number, z0: number, z1: number, from: number = FLOOR) =>
    between('lab-wall', [x0, from, z0], [x1, CEILING, z1]);
  between('lab-floor', [WEST - WALL, FLOOR - 0.4, NORTH - WALL], [EAST + WALL, FLOOR, SOUTH]);
  wall(WEST - WALL, EAST + WALL, NORTH - WALL, NORTH);
  wall(WEST - WALL, WEST, NORTH, SOUTH);
  wall(EAST, EAST + WALL, NORTH, SOUTH);
  // La del sur es la del resto del sótano, que no llega hasta debajo del almacén.
  wall(BASEMENT.x[1] + WALL, EAST + WALL, SOUTH, SOUTH + WALL);
  wall(CELLAR.rooms[0].x[1], CELLAR.rooms[1].x[0], NORTH, SOUTH);
  const { x, z } = INNER;
  wall(x[0], x[1], NORTH, z[0]);
  wall(x[0], x[1], z[1], SOUTH);
  wall(x[0], x[1], z[0], z[1], TOP);

  CELLAR.rooms.forEach((room, i) => {
    // Zócalo en la pared del fondo.
    between('lab-petrol', [room.x[0], FLOOR, NORTH], [room.x[1], FLOOR + 1, NORTH + 0.06]);
    const lamps = LAMPS[i]!;
    for (const at of lamps)
      for (const deep of ROWS) {
        b.box('lab-graphite', [at, CEILING - 0.06, deep], [2.5, 0.1, 0.26], DECOR);
        b.box('lab-lamp', [at, CEILING - 0.125, deep], [2.4, 0.04, 0.16], DECOR);
      }
    // Vigas entre una luminaria y otra: sostienen los laboratorios.
    for (let k = 1; k < lamps.length; k++)
      b.box(
        'lab-graphite',
        [(lamps[k]! + lamps[k - 1]!) / 2, CEILING - 0.13, (NORTH + SOUTH) / 2],
        [0.24, 0.24, SOUTH - NORTH - 0.02],
      );
  });

  // Los marcos de las puertas, y adónde llevan.
  const middle = SOUTH + WALL / 2;
  for (const at of CELLAR.doors) {
    for (const side of [-1, 1])
      between(
        'lab-safety',
        [at + side * HALF_DOOR - 0.05, FLOOR, middle - 0.2],
        [at + side * HALF_DOOR + 0.05, TOP, middle + 0.2],
      );
    between(
      'lab-safety',
      [at - HALF_DOOR + 0.05, TOP - 0.05, middle - 0.19],
      [at + HALF_DOOR - 0.05, TOP + 0.05, middle + 0.19],
    );
    exitLight(b, [at + HALF_DOOR + 0.4, TOP, SOUTH - 0.03], true);
  }
  const across = (x[0] + x[1]) / 2;
  for (const at of z)
    between('lab-safety', [across - 0.2, FLOOR, at - 0.05], [across + 0.2, TOP, at + 0.05]);
  between(
    'lab-safety',
    [across - 0.19, TOP - 0.05, z[0] + 0.05],
    [across + 0.19, TOP + 0.05, z[1] - 0.05],
  );
  exitLight(b, [x[1] + 0.03, TOP, z[1] + 0.4], false);

  const signs = ['CÁMARA DE NIEBLA', 'CAÑONES ELÉCTRICOS'] as const;
  signs.forEach((text, i) =>
    b.sign({
      text,
      position: [CELLAR.doors[i]!, TOP + 0.3, BASEMENT.z[0] + 0.06],
      rotation: [0, 0, 0],
      width: 2.4,
      height: 0.36,
    }),
  );
  b.sign({
    text: 'CAÑONES ELÉCTRICOS',
    position: [x[0] - 0.06, TOP + 0.3, CELLAR.inner],
    rotation: [0, -Math.PI / 2, 0],
    width: 2.4,
    height: 0.36,
  });
}

/** Por donde puede ir la cámara: las salas y sus puertas. */
export const cellarZones = (margin: number): Bounds[] => [
  ...CELLAR.rooms.map(({ x }): Bounds => ({
    min: [x[0] + margin, FLOOR + margin, NORTH + margin],
    max: [x[1] - margin, CEILING - margin, SOUTH - margin],
  })),
  ...CELLAR.doors.map((at): Bounds => ({
    min: [at - HALF_DOOR + margin, FLOOR + margin, SOUTH - 1],
    max: [at + HALF_DOOR - margin, TOP - margin, BASEMENT.z[0] + 1],
  })),
  {
    min: [INNER.x[0] - 1, FLOOR + margin, INNER.z[0] + margin],
    max: [INNER.x[1] + 1, TOP - margin, INNER.z[1] - margin],
  },
];
