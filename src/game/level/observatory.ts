import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import type { MaterialId } from '@/materials/catalog';
import { DOME, OBSERVATORY, PATH_EDGE, WALL, YARD } from './dimensions';
import { PLAZA } from './exhibits';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { exitLight, lightSwitch } from './switches';

const { x: ACROSS, z: ALONG, height: HEIGHT, door: DOOR } = OBSERVATORY;
const [WEST, EAST] = ACROSS;
const [NORTH, SOUTH] = ALONG;
/** Los dos ventanales del oeste. */
const PANES = [
  [1.2, 3.6],
  [5.4, 7.8],
] as const;
/** m de alto a los que cuelgan las luminarias. */
const LAMPS = 5.6;

/** El edificio de Astronomía. */
export function buildObservatory(b: LevelBuilder): void {
  const between = (material: MaterialId, from: Vec3, to: Vec3, options = {}) =>
    b.box(
      material,
      [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
      [to[0] - from[0], to[1] - from[1], to[2] - from[2]],
      options,
    );
  const wall = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1: number = HEIGHT) =>
    between('lab-wall', [x0, y0, z0], [x1, y1, z1]);
  const [west, east, north, south] = [WEST - WALL, EAST + WALL, NORTH - WALL, SOUTH + WALL];
  between('lab-floor', [west - 0.1, -0.5, north - 0.1], [east + 0.2, 0, south + 0.1]);
  // Hasta el camino y hasta el patio.
  between('lab-asphalt', [east + 0.2, -0.5, north], [PATH_EDGE.west, 0, YARD.from]);
  between('lab-asphalt', [east + 0.2, -0.5, YARD.from], [YARD.left, 0, DOME.z - 2]);

  wall(west, east, north, NORTH);
  wall(west, east, SOUTH, south);
  const pane = WEST - WALL / 2;
  let solid = 0;
  for (const [sill, top] of PANES) {
    wall(west, WEST, NORTH, SOUTH, solid, sill);
    solid = top;
    between(
      'glass',
      [pane - 0.03, sill - 0.02, NORTH - 0.02],
      [pane + 0.03, top + 0.02, SOUTH + 0.02],
    );
    for (let z = NORTH + 1.95; z < SOUTH - 1; z += 1.95)
      b.box('lab-graphite', [pane, (sill + top) / 2, z], [0.16, top - sill, 0.08]);
  }
  wall(west, WEST, NORTH, SOUTH, solid);
  const [from, to] = [DOOR.z - DOOR.width / 2, DOOR.z + DOOR.width / 2];
  wall(EAST, east, NORTH, from);
  wall(EAST, east, to, SOUTH);
  wall(EAST, east, from, to, DOOR.height);
  for (const side of [-1, 1])
    b.box(
      'lab-safety',
      [EAST + WALL / 2, DOOR.height / 2, DOOR.z + side * (DOOR.width / 2 - 0.04)],
      [WALL + 0.16, DOOR.height, 0.14],
    );
  b.box(
    'lab-safety',
    [EAST + WALL / 2, DOOR.height - 0.06, DOOR.z],
    [WALL + 0.14, 0.14, DOOR.width - 0.22],
  );
  between(
    'lab-graphite',
    [west - 0.5, HEIGHT, north + 0.02],
    [east + 0.5, HEIGHT + 0.3, south + 0.4],
  );
  between('lab-petrol', [WEST + 0.1, 0.01, NORTH], [EAST - 0.1, 1, NORTH + 0.06]);

  for (const x of [-42, -38.2, -34.4, -30.4]) {
    b.box(
      'lab-graphite',
      [x, HEIGHT - 0.13, (NORTH + SOUTH) / 2],
      [0.16, 0.24, SOUTH - NORTH - 0.04],
    );
    for (const z of [-2.5, 1.3, 5.1, 8.9]) {
      const at = x + 1.2;
      // Encima del círculo no: en la Luna se salta hasta ahí arriba.
      if (Math.abs(at - PLAZA.x) < PLAZA.radius + 0.5 && z > 2) continue;
      b.box('lab-graphite', [at, LAMPS, z], [0.28, 0.1, 2.5], DECOR);
      b.box('lab-lamp', [at, LAMPS - 0.065, z], [0.18, 0.04, 2.4], DECOR);
      for (const along of [-1, 1])
        b.cylinder(
          'lab-graphite',
          [at, (LAMPS + HEIGHT) / 2, z + along],
          0.012,
          HEIGHT - LAMPS - 0.12,
          DECOR,
        );
    }
  }
  b.sign({
    text: 'ASTRONOMÍA',
    subtitle: 'Órbitas, eclipses y otros mundos',
    position: [east + 0.09, DOOR.height + 0.95, DOOR.z],
    rotation: [0, Math.PI / 2, 0],
    width: 5.6,
    height: 1.1,
  });
  const beside = to + 0.45;
  lightSwitch(b, 'observatory', [east, 1.5, beside], [1, 0, 0]);
  lightSwitch(b, 'observatory', [EAST, 1.5, beside], [-1, 0, 0]);
  exitLight(b, [EAST - 0.03, DOOR.height + 0.25, DOOR.z], false);
}

/** Por dónde puede ir la cámara: dentro, por la puerta y por delante. */
export const observatoryZones = (margin: number): Bounds[] => [
  {
    min: [WEST + margin, margin, NORTH + margin],
    max: [EAST - margin, HEIGHT - margin, SOUTH - margin],
  },
  {
    min: [EAST - 1, margin, DOOR.z - DOOR.width / 2 + margin],
    max: [EAST + 1, DOOR.height - margin, DOOR.z + DOOR.width / 2 - margin],
  },
  {
    min: [EAST + WALL + margin, margin, NORTH],
    max: [PATH_EDGE.west + 1, 14, DOME.z],
  },
];
