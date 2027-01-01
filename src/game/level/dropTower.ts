import type { Bounds } from '@/core/geometry';
import { IDENTITY, quatFromEuler, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { PATH_EDGE, YARD } from './dimensions';
import { buildConsole, type ConsoleButton } from './console';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import type { TowerCommand } from './types';

/**
 * Torre de caída, al este de la nave: al oeste taparía el cielo al telescopio. `x` y `z`: el eje del
 * tubo.
 */
export const TOWER = {
  x: 37,
  z: -3,
  radius: 0.95,
  /** Donde se pisa arriba, y hasta dónde llega el tubo. */
  deck: 20.4,
  from: 0.3,
  to: 23.3,
  /** m que se cronometran, y a qué altura está la barrera de luz que para el reloj. */
  drop: 20,
  gate: 1,
} as const;
/** Cabina del ascensor: se entra por el oeste y arriba se sale por el este, a la plataforma. */
export const LIFT = { west: 33.15, east: 34.55, half: 0.75, height: 2.3 } as const;
export const LIFT_X = (LIFT.west + LIFT.east) / 2;
/** Donde deja, abajo y arriba. */
export const LIFT_DOORS = {
  down: [32.1, 0.02, TOWER.z] as Vec3,
  up: [35.25, TOWER.deck + 0.02, TOWER.z] as Vec3,
} as const;

const { x: X, z: Z, radius: RADIUS, deck: DECK, from: FROM, to: TO } = TOWER;
/** Medio lado de la plataforma, y del hueco del tubo. */
const HALF = 2.4;
const HOLE = 1.06;
const BASE = { west: PATH_EDGE.east, east: X + 3.2, from: Z - 4, to: Z + 4 } as const;
/** Por dónde va la valla que la rodea. */
export const TOWER_YARD = {
  from: BASE.from + 0.1,
  to: BASE.to - 0.1,
  east: BASE.east - 0.1,
} as const;
/** Hueco en la valla del camino, en z. */
export const TOWER_GATE = { from: Z - 2.6, to: Z + 2.6 } as const;

export const isInTube = ([x, y, z]: Vec3): boolean =>
  y > FROM && y < TO && Math.hypot(x - X, z - Z) < RADIUS;
export const watchesTower = ([x, , z]: Vec3): boolean =>
  x > PATH_EDGE.east - 3 && x < X + 14 && z > Z - 13 && z < YARD.from;
/** Por aquí no cabe un árbol. */
export const isNearTower = (x: number, z: number) =>
  x > PATH_EDGE.east - 3 && x < X + 8 && z > Z - 10 && z < YARD.from;

/** El cristal, para la física: lo que cae dentro no sale, y nadie entra. */
const SIDES = 16;
export const TUBE_PANES: readonly PlacedShape[] = Array.from({ length: SIDES }, (_, i) => {
  const angle = (i / SIDES) * Math.PI * 2;
  const away = RADIUS + 0.05;
  return {
    shape: {
      kind: 'box',
      width: 2 * away * Math.tan(Math.PI / SIDES) + 0.02,
      height: TO - FROM,
      depth: 0.08,
    },
    position: [X + Math.sin(angle) * away, (FROM + TO) / 2, Z + Math.cos(angle) * away],
    rotation: quatFromEuler(0, angle, 0),
  };
});

const shape = (from: Vec3, to: Vec3): PlacedShape => ({
  shape: { kind: 'box', width: to[0] - from[0], height: to[1] - from[1], depth: to[2] - from[2] },
  position: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
  rotation: IDENTITY,
});
const { west: WEST, east: EAST, half: DEEP } = LIFT;
/** Puertas del hueco: la que no tiene delante la cabina está cerrada. */
export const LIFT_GATES = {
  down: shape([WEST, 0, Z - DEEP], [WEST + 0.06, LIFT.height, Z + DEEP]),
  up: shape([EAST - 0.06, DECK, Z - DEEP], [EAST, DECK + 1.2, Z + DEEP]),
} as const;
/** El suelo de la cabina, parada a esa altura. */
export const liftFloor = (y: number): PlacedShape =>
  shape([WEST, y - 0.1, Z - DEEP], [EAST, y, Z + DEEP]);

const command =
  (name: TowerCommand, action: string): ConsoleButton['station'] =>
  (bounds) => ({ kind: 'tower', command: name, action, bounds });
const BUTTONS: readonly ConsoleButton[] = [
  { text: 'SOLTAR', material: 'lab-red', station: command('drop', 'Soltar lo que hay arriba') },
  { text: 'CARGA', station: command('cargo', 'Cambiar lo que se suelta') },
  { text: 'BOMBA', station: command('pump', 'Sacar el aire del tubo, o dejarlo entrar') },
];

export function buildDropTower(b: LevelBuilder): void {
  const between = (material: Parameters<LevelBuilder['box']>[0], from: Vec3, to: Vec3) => {
    const { shape: size, position } = shape(from, to);
    if (size.kind === 'box') b.box(material, position, [size.width, size.height, size.depth]);
  };
  between('lab-asphalt', [BASE.west, -0.5, BASE.from], [BASE.east, 0, BASE.to]);

  // El tubo: su base, el colchón donde cae todo y la tapa de arriba.
  b.cylinder('lab-graphite', [X, FROM / 2, Z], RADIUS + 0.25, FROM);
  b.cylinder('foam', [X, FROM + 0.15, Z], RADIUS - 0.03, 0.3);
  b.cylinder('lab-graphite', [X, TO + 0.06, Z], RADIUS + 0.2, 0.12);
  // La bomba, y por donde saca el aire.
  between('lab-petrol', [X + 1.9, 0, Z - 0.6], [X + 2.9, 0.9, Z + 0.6]);
  b.cylinder('lab-graphite', [X + 2.4, 1.15, Z + 0.25], 0.22, 0.5);
  b.cylinder('steel', [X + 1.5, 0.15, Z - 0.2], 0.08, 0.9, { rotation: [0, 0, Math.PI / 2] });

  // Cuatro pies con sus cruces, alrededor del tubo.
  const leg = 1.75;
  for (const side of [-1, 1])
    for (const way of [-1, 1])
      b.box(
        'lab-graphite',
        [X + side * leg, (DECK - 0.2) / 2, Z + way * leg],
        [0.18, DECK - 0.2, 0.18],
      );
  const bays = 5;
  const tall = (DECK - 0.2) / bays;
  for (let i = 1; i < bays; i++) {
    for (const side of [-1, 1]) {
      b.box('lab-graphite', [X, i * tall, Z + side * leg], [leg * 2 - 0.18, 0.12, 0.1]);
      b.box('lab-graphite', [X + side * leg, i * tall, Z], [0.1, 0.12, leg * 2 - 0.18]);
    }
  }
  for (let i = 0; i < bays; i++) {
    // Solo por los lados de atrás: por delante se mira.
    const long = Math.hypot(tall, leg * 2) - 0.3;
    const tilt = (i % 2 ? 1 : -1) * Math.atan2(leg * 2, tall);
    b.box('lab-graphite', [X, (i + 0.5) * tall, Z + leg], [0.07, long, 0.06], {
      rotation: [0, 0, tilt],
      solid: false,
    });
    b.box('lab-graphite', [X + leg, (i + 0.5) * tall, Z], [0.06, long, 0.07], {
      rotation: [tilt, 0, 0],
      solid: false,
    });
  }

  // La plataforma, alrededor del tubo.
  const thick = [DECK - 0.2, DECK] as const;
  const slab = (x0: number, x1: number, z0: number, z1: number) =>
    between('steel', [x0, thick[0], z0], [x1, thick[1], z1]);
  slab(EAST, X - HOLE, Z - HALF, Z + HALF);
  slab(X + HOLE, X + HALF, Z - HALF, Z + HALF);
  slab(X - HOLE, X + HOLE, Z - HALF, Z - HOLE);
  slab(X - HOLE, X + HOLE, Z + HOLE, Z + HALF);
  // Barandillas, con el paso al ascensor.
  const rail = (x0: number, x1: number, z0: number, z1: number) => {
    for (const y of [0.4, 0.8, 1.15])
      between(
        'lab-safety',
        [x0 - 0.025, DECK + y - 0.025, z0 - 0.025],
        [x1 + 0.025, DECK + y + 0.025, z1 + 0.025],
      );
  };
  const [out, edge] = [HALF - 0.06, EAST + 0.06];
  rail(edge, X + out, Z - out, Z - out);
  rail(edge, X + out, Z + out, Z + out);
  rail(X + out, X + out, Z - out + 0.1, Z + out - 0.1);
  rail(edge, edge, Z - out + 0.1, Z - DEEP - 0.12);
  rail(edge, edge, Z + DEEP + 0.12, Z + out - 0.1);
  for (const [x, z] of [
    [X + out, Z - out],
    [X + out, Z + out],
    [edge, Z - out],
    [edge, Z + out],
    [edge, Z - DEEP - 0.08],
    [edge, Z + DEEP + 0.08],
  ] as const)
    b.box('lab-graphite', [x, DECK + 0.62, z], [0.08, 1.24, 0.08]);

  // El hueco del ascensor: cuatro guías y malla a los lados.
  const head = DECK + LIFT.height + 0.3;
  for (const x of [WEST + 0.05, EAST - 0.05])
    for (const side of [-1, 1])
      b.box('lab-graphite', [x, head / 2, Z + side * (DEEP + 0.06)], [0.1, head, 0.12]);
  for (const side of [-1, 1]) {
    between(
      'glass',
      [WEST + 0.12, 0.02, Z + side * (DEEP + 0.06) - 0.015],
      [EAST - 0.12, head - 0.02, Z + side * (DEEP + 0.06) + 0.015],
    );
    for (let i = 1; i < 9; i++)
      b.box(
        'lab-graphite',
        [LIFT_X, (i * head) / 9, Z + side * (DEEP + 0.06)],
        [EAST - WEST - 0.22, 0.07, 0.07],
      );
  }
  between(
    'lab-petrol',
    [WEST - 0.05, head, Z - DEEP - 0.2],
    [EAST + 0.05, head + 0.35, Z + DEEP + 0.2],
  );
  // Por detrás está cerrado abajo, y por delante arriba.
  between('lab-petrol', [EAST - 0.05, 0, Z - DEEP], [EAST, LIFT.height, Z + DEEP]);
  between('glass', [WEST + 0.02, DECK, Z - DEEP], [WEST + 0.05, DECK + LIFT.height, Z + DEEP]);

  buildConsole(b, [WEST + 0.4, 0, Z - 2.1], 'west', BUTTONS);
  buildConsole(b, [X + out - 0.16, DECK, Z], 'west', BUTTONS);
  const call = (
    at: Vec3,
    faces: 'east' | 'west',
    text: string,
    name: TowerCommand,
    action: string,
  ) =>
    buildConsole(b, at, faces, [{ text, material: 'lab-petrol', station: command(name, action) }]);
  call([WEST + 0.1, 0, Z + 1.3], 'west', 'SUBIR', 'up', 'Subir en el ascensor');
  call([edge + 0.14, DECK, Z + 1.3], 'east', 'BAJAR', 'down', 'Bajar en el ascensor');

  b.sign({
    text: 'TORRE DE CAÍDA',
    subtitle: '20 m, con aire o sin él',
    position: [WEST - 0.13, LIFT.height + 1, Z],
    rotation: [0, -Math.PI / 2, 0],
    width: 3,
    height: 0.8,
  });
  b.box('lab-graphite', [WEST - 0.03, LIFT.height + 1, Z], [0.04, 0.5, 1.5], DECOR);
}

export const towerZones = (margin: number): Bounds[] => [
  { min: [PATH_EDGE.east - 1, margin, Z - 9], max: [X + 10, 30, YARD.from - margin] },
];
