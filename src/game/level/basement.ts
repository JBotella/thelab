import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { BASEMENT, BUILDING, CELLAR, ROOM_DOOR, STAIRWELL, WALL } from './dimensions';
import { BASEMENT_TABLES } from './experiments/tables';
import { ALONG_X, ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';
import { buildDirectory } from './directory';
import { buildFlight } from './flight';
import { exitLight, lightSwitch } from './switches';

const { x: ACROSS, z: ALONG, floor: FLOOR, ceiling: CEILING } = BASEMENT;
const [WEST, EAST] = ACROSS;
const [NORTH, SOUTH] = ALONG;
/** Túnel de tiro: desde aquí hacia el este, contra la pared sur. */
const TUNNEL = { x: -7, z: -1.5 } as const;
/** Cámara ignífuga, en la esquina noreste. Su puerta da al oeste, y su ventana, al sur. */
const CHAMBER = { x: 5.4, z: -3.2, door: [-5.2, -3.9], doorTop: 2.2 } as const;
/** x de los arcos del túnel. */
const ARCHES = [-7, -4.2, -1.4, 3.3, 6.1, 8.9] as const;
const HEIGHT = CEILING - FLOOR;
const MIDDLE = (CEILING + FLOOR) / 2;

/** Caja entre dos esquinas. */
const between = (b: LevelBuilder, material: Parameters<LevelBuilder['box']>[0], a: Vec3, c: Vec3) =>
  b.box(
    material,
    a.map((n, i) => (n + c[i]!) / 2) as unknown as Vec3,
    a.map((n, i) => Math.abs(c[i]! - n)) as unknown as Vec3,
  );

function buildShell(b: LevelBuilder) {
  between(
    b,
    'lab-floor',
    [WEST - WALL, FLOOR - 0.4, NORTH - WALL],
    [EAST + WALL, FLOOR, SOUTH + WALL],
  );
  const wall = (x0: number, x1: number, z0: number, z1: number) =>
    between(b, 'lab-wall', [x0, FLOOR, z0], [x1, CEILING, z1]);
  // La del norte, con las puertas de las salas de debajo de los laboratorios.
  const half = ROOM_DOOR.width / 2;
  const [first] = CELLAR.doors;
  const [from, to] = CELLAR.open;
  wall(WEST - WALL, first - half, NORTH - WALL, NORTH);
  wall(first + half, from, NORTH - WALL, NORTH);
  wall(to, EAST + WALL, NORTH - WALL, NORTH);
  between(
    b,
    'lab-wall',
    [first - half, FLOOR + ROOM_DOOR.height, NORTH - WALL],
    [first + half, CEILING, NORTH],
  );
  // Donde se abre el paso a los cañones, una viga en lugar de la pared.
  between(b, 'lab-graphite', [from, CEILING - 0.24, NORTH - WALL], [to, CEILING, NORTH]);
  wall(WEST - WALL, EAST + WALL, SOUTH, SOUTH + WALL);
  wall(WEST - WALL, WEST, NORTH, SOUTH);
  wall(EAST, EAST + WALL, NORTH, SOUTH);
}

function buildStairwell(b: LevelBuilder) {
  const { x, z } = STAIRWELL;
  const steps = 19;
  const run = 0.3;
  buildFlight(b, {
    x: (x[0] + x[1]) / 2,
    top: 0,
    bottom: FLOOR,
    start: z[0],
    steps,
    run,
    down: 1,
    rails: [1],
  });
  // Barandilla del hueco: por el lado abierto y por el fondo.
  for (const h of [0.55, 1.05]) {
    const long = z[1] - z[0];
    b.cylinder('lab-safety', [x[1] + 0.06, h, (z[0] + z[1]) / 2], 0.025, long, ALONG_Z);
    b.cylinder('lab-safety', [(x[0] + x[1]) / 2, h, z[1] + 0.06], 0.025, x[1] - x[0], ALONG_X);
  }
  for (let i = 0; i <= 3; i++) {
    const at = z[0] + (i * (z[1] - z[0])) / 3;
    b.cylinder('lab-safety', [x[1] + 0.06, 0.53, at], 0.025, 1.06);
  }
  buildDirectory(b, {
    title: 'SÓTANO ↓',
    sections: [
      ...BASEMENT_TABLES.map(({ title }) => title),
      'Cañones eléctricos',
      'Hipervelocidad',
      'Ondas de choque',
    ],
    // Entre la franja naranja de la pared y las vigas del altillo.
    at: [BUILDING.west, 2.29, -6.72],
    tight: true,
  });
  lightSwitch(b, 'basement', [BUILDING.west, 1.5, -5.25], [1, 0, 0]);
  lightSwitch(b, 'basement', [WEST, FLOOR + 1.5, 0.9], [1, 0, 0]);
  exitLight(b, [WEST + 0.03, FLOOR + 2.4, 1.4], false);
}

/** Pared baja con cristal blindado, arcos de acero, metros en el suelo y parabalas al fondo. */
function buildTunnel(b: LevelBuilder) {
  const { x, z } = TUNNEL;
  between(b, 'concrete', [x, FLOOR, z - 0.12], [EAST, FLOOR + 1, z + 0.12]);
  between(b, 'glass', [x + 0.1, FLOOR + 1, z - 0.03], [EAST, FLOOR + 2.32, z + 0.03]);
  between(b, 'lab-graphite', [x, FLOOR + 2.3, z - 0.1], [EAST, FLOOR + 2.45, z + 0.1]);
  for (let at: number = x; at < EAST; at += 3) {
    between(b, 'lab-graphite', [at, FLOOR + 1, z - 0.09], [at + 0.1, FLOOR + 2.3, z + 0.09]);
  }
  // Arcos: lo que lo hace parecer un túnel. Dejan libre el tablero de la mesa.
  for (const at of ARCHES) {
    b.box('lab-safety', [at + 0.05, CEILING - 0.1, (z + SOUTH) / 2], [0.12, 0.16, SOUTH - z]);
    b.box('lab-safety', [at + 0.05, MIDDLE, SOUTH - 0.04], [0.12, HEIGHT, 0.08]);
  }
  for (let metres = 0; metres <= 10; metres++) {
    const at = -4 + metres;
    b.box('lab-line', [at, FLOOR + 0.003, z + 0.9], [metres % 5 ? 0.04 : 0.1, 0.008, 1.2], DECOR);
    if (metres % 5) continue;
    b.sign({
      text: `${metres} m`,
      position: [at, FLOOR + 0.62, z + 0.165],
      rotation: [0, 0, 0],
      width: 0.5,
      height: 0.24,
    });
  }
  // Cajón de arena detrás de una chapa abierta.
  between(b, 'steel', [9.3, FLOOR, 0.1], [10.7, FLOOR + 0.9, SOUTH]);
  between(b, 'wood', [9.4, FLOOR + 0.9, 0.2], [10.7, FLOOR + 2.1, SOUTH - 0.1]);
  b.sign({
    text: 'TÚNEL DE TIRO',
    position: [x + 1.7, FLOOR + 2.72, z - 0.06],
    rotation: [0, Math.PI, 0],
    width: 2.6,
    height: 0.42,
  });
}

/** Hormigón grueso, puerta abierta de acero, ventana blindada y extractor. */
function buildChamber(b: LevelBuilder) {
  const { x, z, door, doorTop } = CHAMBER;
  const [near, far] = door;
  const west = (z0: number, z1: number, y0: number = FLOOR, y1: number = CEILING) =>
    between(b, 'concrete', [x - 0.3, y0, z0], [x, y1, z1]);
  west(NORTH, near);
  west(far, z);
  west(near, far, FLOOR + doorTop);
  const sill = [FLOOR + 1.1, FLOOR + 2.1] as const;
  const pane = [7, 10.4] as const;
  const south = (x0: number, x1: number, y0: number, y1: number) =>
    between(b, 'concrete', [x0, y0, z - 0.3], [x1, y1, z]);
  // La esquina es de la pared oeste.
  south(x, pane[0], FLOOR, CEILING);
  south(pane[1], EAST, FLOOR, CEILING);
  south(pane[0], pane[1], FLOOR, sill[0]);
  south(pane[0], pane[1], sill[1], CEILING);
  between(b, 'glass', [pane[0], sill[0], z - 0.2], [pane[1], sill[1], z - 0.1]);
  // La hoja, abierta contra la pared de fuera.
  between(
    b,
    'lab-graphite',
    [x - 0.42, FLOOR + 0.02, near - 1.4],
    [x - 0.32, FLOOR + doorTop, near - 0.05],
  );
  between(b, 'lab-safety', [x - 0.45, FLOOR + 1, near - 0.3], [x - 0.42, FLOOR + 1.3, near - 0.2]);
  // Extractor sobre la mesa.
  const hood = (x + EAST) / 2;
  b.add('steel', { kind: 'cone', radius: 0.55, height: 0.4 }, [hood, CEILING - 0.35, -6.2], DECOR);
  b.cylinder('steel', [hood, CEILING - 0.08, -6.2], 0.16, 0.16, DECOR);
  b.sign({
    text: 'CÁMARA IGNÍFUGA',
    position: [x - 0.36, FLOOR + doorTop + 0.36, (near + far) / 2],
    rotation: [0, -Math.PI / 2, 0],
    width: 2.3,
    height: 0.4,
  });
}

/** Cada tramo, con sus luminarias a lo largo de X. */
function buildBasementLamps(b: LevelBuilder) {
  for (const [z, places] of [
    [0.3, [-4, 0.4, 4.8, 9]],
    [-4.8, [-6.5, -2, 2.5]],
    [-5, [8.7]],
  ] as const) {
    for (const x of places) {
      b.box('lab-graphite', [x, CEILING - 0.06, z], [2.5, 0.1, 0.26], DECOR);
      b.box('lab-lamp', [x, CEILING - 0.125, z], [2.4, 0.04, 0.16], DECOR);
    }
  }
}

/** Laboratorio de balística: bajo la nave, con su escalera debajo de la plataforma del altillo. */
export function buildBasement(b: LevelBuilder): void {
  buildShell(b);
  buildStairwell(b);
  buildTunnel(b);
  buildRack(b);
  buildChamber(b);
  buildBasementLamps(b);
}

/** Lo que dice el soporte del cañón de mano. */
export const GUN_RACK = 'Coger el cañón de mano';

/** El cañón que se coge, colgado en la pared, a la entrada del túnel. */
function buildRack(b: LevelBuilder) {
  const [x, y, z] = [-9.4, FLOOR + 1.35, SOUTH - 0.03];
  b.box('lab-petrol', [x, y, z], [1.3, 0.7, 0.06], DECOR);
  for (const side of [-1, 1])
    b.box('lab-safety', [x + side * 0.22, y - 0.03, z - 0.09], [0.04, 0.05, 0.14], DECOR);
  const gun = { solid: false, tool: 'gun' };
  const out = z - 0.11;
  b.box('lab-graphite', [x + 0.1, y + 0.04, out], [0.34, 0.1, 0.08], gun);
  b.cylinder('steel', [x - 0.24, y + 0.05, out], 0.02, 0.36, { ...ALONG_X, ...gun });
  b.box('lab-safety', [x + 0.22, y - 0.07, out], [0.07, 0.15, 0.06], gun);
  b.stations.push({
    kind: 'gun',
    tool: 'gun',
    action: GUN_RACK,
    bounds: { min: [x - 0.65, y - 0.4, z - 0.25], max: [x + 0.65, y + 0.4, SOUTH] },
  });
  b.sign({
    text: 'CAÑÓN DE MANO',
    position: [x, y + 0.24, z - 0.036],
    rotation: [0, Math.PI, 0],
    width: 1.1,
    height: 0.16,
  });
}

/** Por donde puede volar la cámara: el hueco de la escalera y cada parte. */
export const basementZones = (margin: number): Bounds[] => {
  const [low, high] = [FLOOR + margin, CEILING - margin];
  const zone = (min: Vec3, max: Vec3): Bounds => ({ min, max });
  const { x, z } = STAIRWELL;
  return [
    zone([x[0] + margin, high - 1, z[0] + margin], [x[1] - margin, 1.5, z[1] - margin]),
    zone([WEST + margin, low, NORTH + margin], [CHAMBER.x - 0.3 - margin, high, TUNNEL.z - margin]),
    zone([WEST + margin, low, TUNNEL.z - 1], [TUNNEL.x - margin, high, SOUTH - margin]),
    zone([TUNNEL.x - 1, low, TUNNEL.z + margin], [EAST - margin, high, SOUTH - margin]),
    zone(
      [CHAMBER.x - 1, low, CHAMBER.door[0] + margin],
      [CHAMBER.x + 1, FLOOR + CHAMBER.doorTop - margin, CHAMBER.door[1] - margin],
    ),
    zone(
      [CHAMBER.x + margin, low, NORTH + margin],
      [EAST - margin, high, CHAMBER.z - 0.3 - margin],
    ),
    zone([WEST + margin, low, CHAMBER.z + margin], [EAST - margin, high, TUNNEL.z - margin]),
  ];
};
