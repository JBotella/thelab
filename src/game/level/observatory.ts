import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import type { MaterialId } from '@/materials/catalog';
import { DOME, OBSERVATORY, PATH_EDGE, WALL, YARD } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { boundsAround, exitLight, lightSwitch, plate } from './switches';

const { x: ACROSS, z: ALONG, height: HEIGHT, door: DOOR, link: LINK } = OBSERVATORY;
const [WEST, EAST] = ACROSS;
const [NORTH, SOUTH] = ALONG;
/** Hasta dónde llega el paso, dentro ya del muro del planetario. */
const LINK_END = DOME.z - Math.sqrt((DOME.radius + 0.1) ** 2 - (LINK.half + 0.2) ** 2);
/** Ventanal del oeste. */
const GLASS = { from: 1.2, to: 3.6 } as const;

/** El edificio de Astronomía, con su paso al planetario. */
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
  const [left, right] = [LINK.x - LINK.half, LINK.x + LINK.half];
  wall(west, left, SOUTH, south);
  wall(right, east, SOUTH, south);
  wall(left, right, SOUTH, south, LINK.height);
  wall(west, WEST, NORTH, SOUTH, 0, GLASS.from);
  wall(west, WEST, NORTH, SOUTH, GLASS.to);
  const pane = WEST - WALL / 2;
  between(
    'glass',
    [pane - 0.03, GLASS.from - 0.02, NORTH - 0.02],
    [pane + 0.03, GLASS.to + 0.02, SOUTH + 0.02],
  );
  for (let z = NORTH + 1.9; z < SOUTH - 1; z += 1.9)
    b.box(
      'lab-graphite',
      [pane, (GLASS.from + GLASS.to) / 2, z],
      [0.16, GLASS.to - GLASS.from, 0.08],
    );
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

  // El paso: suelo, dos paredes y techo, hasta meterse en el muro del planetario.
  between(
    'lab-floor',
    [left - WALL + 0.02, -0.5, south + 0.1],
    [right + WALL - 0.02, 0.005, LINK_END + 0.3],
  );
  for (const [x0, x1] of [
    [left - WALL, left],
    [right, right + WALL],
  ] as const)
    wall(x0, x1, south, LINK_END, 0, LINK.height);
  between(
    'lab-graphite',
    [left - WALL - 0.05, LINK.height - 0.02, south + 0.01],
    [right + WALL + 0.05, LINK.height + 0.14, LINK_END + 0.25],
  );
  for (const side of [-1, 1])
    b.box(
      'lab-safety',
      [LINK.x + side * (LINK.half - 0.03), LINK.height / 2, SOUTH + WALL / 2],
      [0.12, LINK.height - 0.02, WALL + 0.1],
    );
  b.box(
    'lab-safety',
    [LINK.x, LINK.height - 0.05, SOUTH + WALL / 2],
    [LINK.half * 2 - 0.18, 0.12, WALL + 0.08],
  );

  for (const x of [-42, -38.2, -34.4, -30.4]) {
    b.box(
      'lab-graphite',
      [x, HEIGHT - 0.13, (NORTH + SOUTH) / 2],
      [0.16, 0.24, SOUTH - NORTH - 0.04],
    );
    for (const z of [5, 9]) {
      b.box('lab-graphite', [x + 1.2, HEIGHT - 0.3, z], [0.28, 0.1, 2.5], DECOR);
      b.box('lab-lamp', [x + 1.2, HEIGHT - 0.365, z], [0.18, 0.04, 2.4], DECOR);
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
  b.sign({
    text: 'PLANETARIO',
    position: [LINK.x, LINK.height + 0.4, SOUTH - 0.06],
    rotation: [0, Math.PI, 0],
    width: 2.4,
    height: 0.42,
  });
  const beside = to + 0.45;
  lightSwitch(b, 'observatory', [east, 1.5, beside], [1, 0, 0]);
  lightSwitch(b, 'observatory', [EAST, 1.5, beside], [-1, 0, 0]);
  lightSwitch(b, 'observatory', [right + 0.5, 1.5, SOUTH], [0, 0, -1]);
  const button: Vec3 = [left - 0.5, 1.3, SOUTH];
  plate(b, button, [0, 0, -1], 0.26, {
    kind: 'domeDoor',
    door: 1,
    action: 'la puerta del planetario',
    bounds: boundsAround(button, 0.26, [0, 0, -1]),
  });
  exitLight(b, [EAST - 0.03, DOOR.height + 0.25, DOOR.z], false);
}

/** Por dónde puede ir la cámara: dentro, por la puerta, por el paso y por delante. */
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
    min: [LINK.x - LINK.half + margin, margin, SOUTH - 1],
    max: [LINK.x + LINK.half - margin, DOME.spring - margin, DOME.z - DOME.radius + 1.5],
  },
  {
    min: [EAST + WALL + margin, margin, NORTH],
    max: [PATH_EDGE.west + 1, 14, DOME.z],
  },
];
