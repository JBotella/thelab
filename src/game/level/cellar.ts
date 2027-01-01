import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { BASEMENT, CELLAR, CELLAR_DOOR, WALL } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { exitLight } from './switches';

const { floor: FLOOR, ceiling: CEILING } = BASEMENT;
const [WEST, EAST] = CELLAR.x;
const [NORTH, SOUTH] = CELLAR.z;

/** Lo que hay al otro lado de la pared sur del sótano, debajo de la mitad sur de la nave. */
export function buildCellar(b: LevelBuilder): void {
  const between = (material: Parameters<LevelBuilder['box']>[0], from: Vec3, to: Vec3) =>
    b.box(
      material,
      [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
      [to[0] - from[0], to[1] - from[1], to[2] - from[2]],
    );
  between('lab-floor', [WEST - WALL, FLOOR - 0.4, NORTH], [EAST + WALL, FLOOR, SOUTH + WALL]);
  between('lab-wall', [WEST - WALL, FLOOR, SOUTH], [EAST + WALL, CEILING, SOUTH + WALL]);
  between('lab-wall', [WEST - WALL, FLOOR, NORTH], [WEST, CEILING, SOUTH]);
  between('lab-wall', [EAST, FLOOR, NORTH], [EAST + WALL, CEILING, SOUTH]);
  // Zócalo.
  for (const [from, to] of [
    [
      [WEST + 0.07, SOUTH - 0.06],
      [EAST - 0.07, SOUTH],
    ],
    [
      [WEST, NORTH + 0.01],
      [WEST + 0.06, SOUTH - 0.07],
    ],
    [
      [EAST - 0.06, NORTH + 0.01],
      [EAST, SOUTH - 0.07],
    ],
  ] as const)
    between('lab-petrol', [from[0], FLOOR, from[1]], [to[0], FLOOR + 1, to[1]]);
  // Vigas a lo ancho: sostienen la nave.
  for (const x of [-7.2, -2.4, 2.4, 7.2])
    b.box(
      'lab-graphite',
      [x, CEILING - 0.13, (NORTH + SOUTH) / 2],
      [0.24, 0.24, SOUTH - NORTH - 0.02],
    );

  // El marco de la puerta, y adónde lleva.
  const { x, top } = CELLAR_DOOR;
  const middle = (NORTH + BASEMENT.z[1]) / 2;
  for (const at of x)
    between('lab-safety', [at - 0.05, FLOOR, middle - 0.2], [at + 0.05, FLOOR + top, middle + 0.2]);
  between(
    'lab-safety',
    [x[0] + 0.05, FLOOR + top - 0.05, middle - 0.19],
    [x[1] - 0.05, FLOOR + top + 0.05, middle + 0.19],
  );
  b.sign({
    text: 'PARTÍCULAS Y CAMPOS',
    position: [(x[0] + x[1]) / 2, FLOOR + top + 0.42, BASEMENT.z[1] - 0.06],
    rotation: [0, Math.PI, 0],
    width: 2.4,
    height: 0.36,
  });
  exitLight(b, [WEST + 0.03, FLOOR + 2.4, NORTH + 0.9], false);

  for (const z of [3.6, 6.3])
    for (const at of [-9.6, -4.8, 0, 4.8, 9.6]) {
      b.box('lab-graphite', [at, CEILING - 0.06, z], [2.5, 0.1, 0.26], DECOR);
      b.box('lab-lamp', [at, CEILING - 0.125, z], [2.4, 0.04, 0.16], DECOR);
    }
}

/** Por donde puede ir la cámara: la puerta y la sala. */
export const cellarZones = (margin: number): Bounds[] => [
  {
    min: [CELLAR_DOOR.x[0] + margin, FLOOR + margin, BASEMENT.z[1] - 1],
    max: [CELLAR_DOOR.x[1] - margin, FLOOR + CELLAR_DOOR.top - margin, NORTH + 1],
  },
  {
    min: [WEST + margin, FLOOR + margin, NORTH + margin],
    max: [EAST - margin, CEILING - margin, SOUTH - margin],
  },
];
