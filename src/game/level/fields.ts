import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { FIELDS, PATH_EDGE, ROOM_DOOR, WALL } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { exitLight, lightSwitch } from './switches';

const { x: ACROSS, z: ALONG, hall: HALL, split: SPLIT, height: HEIGHT, low: LOW, door } = FIELDS;
const [WEST, EAST] = ACROSS;
const [NORTH, SOUTH] = ALONG;
const SLAB = 0.3;
const HALF_DOOR = ROOM_DOOR.width / 2;
/** Banda de cristal de la sala central, por encima de las azoteas de los lados. */
const GLAZING = [6.3, 7.6] as const;
/** Hueco en la valla del camino, en x. */
export const FIELDS_GATE = { from: door.x - 2.6, to: door.x + 2.6 } as const;
/** z de los pórticos de la sala central. */
const FRAMES = [-50, -46, -42, -38, -34.5] as const;
/** z de las puertas de las salas, de la del norte a la del sur. */
const DOORS = [FIELDS.doors.north, FIELDS.doors.south] as const;
/** Las dos alas: dónde está su tabique con la sala central, y hacia dónde queda el ala. */
const WINGS = [
  { inner: HALL[0], outer: WEST, way: -1, zone: 'darkrooms' },
  { inner: HALL[1], outer: EAST, way: 1, zone: 'fields' },
] as const;

/** Alrededor no hay árboles. */
export const isNearFields = (x: number, z: number) =>
  x > WEST - 5 && x < EAST + 5 && z > NORTH - 5 && z < PATH_EDGE.north + 3;

export function buildFields(b: LevelBuilder): void {
  /** Caja entre dos esquinas, en cualquier orden. */
  const between = (
    material: Parameters<LevelBuilder['box']>[0],
    from: Vec3,
    to: Vec3,
    options = {},
  ) =>
    b.box(
      material,
      [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
      [Math.abs(to[0] - from[0]), to[1] - from[1], Math.abs(to[2] - from[2])],
      options,
    );
  const wall = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1: number = LOW) =>
    between('lab-wall', [x0, y0, z0], [x1, y1, z1]);
  between('lab-floor', [WEST - 0.5, -0.5, NORTH - 0.5], [EAST + 0.5, 0, SOUTH + 0.5]);
  between('lab-asphalt', [door.x - 2.9, -0.5, SOUTH + 0.5], [door.x + 2.9, 0, PATH_EDGE.north]);

  // La sala central: las paredes del norte y del sur, con la puerta.
  const [left, right] = [door.x - door.width / 2, door.x + door.width / 2];
  const [hallWest, hallEast] = [HALL[0] - WALL, HALL[1] + WALL];
  wall(hallWest, hallEast, NORTH - WALL, NORTH, 0, HEIGHT);
  wall(hallWest, left, SOUTH, SOUTH + WALL, 0, HEIGHT);
  wall(right, hallEast, SOUTH, SOUTH + WALL, 0, HEIGHT);
  wall(left, right, SOUTH, SOUTH + WALL, door.height, HEIGHT);
  for (const [x, way] of [
    [left, 1],
    [right, -1],
  ] as const)
    b.box(
      'lab-safety',
      [x + way * 0.04, door.height / 2, SOUTH + WALL / 2],
      [0.14, door.height, WALL + 0.16],
    );
  b.box(
    'lab-safety',
    [door.x, door.height - 0.06, SOUTH + WALL / 2],
    [door.width - 0.22, 0.14, WALL + 0.14],
  );
  const [sill, top] = GLAZING;
  for (const { inner, outer, way, zone } of WINGS) {
    // El tabique, con una puerta a cada sala, y cristal por encima de la azotea.
    const face = inner + way * WALL;
    let from: number = NORTH;
    for (const at of DOORS) {
      wall(inner, face, from, at - HALF_DOOR, 0, sill);
      wall(inner, face, at - HALF_DOOR, at + HALF_DOOR, ROOM_DOOR.height, sill);
      from = at + HALF_DOOR;
      for (const side of [-1, 1])
        b.box(
          'lab-safety',
          [inner + (way * WALL) / 2, ROOM_DOOR.height / 2, at + side * HALF_DOOR],
          [WALL + 0.1, ROOM_DOOR.height, 0.1],
        );
      b.box(
        'lab-safety',
        [inner + (way * WALL) / 2, ROOM_DOOR.height, at],
        [WALL + 0.08, 0.1, ROOM_DOOR.width - 0.1],
      );
      const beside = at + HALF_DOOR + 0.4;
      lightSwitch(b, zone, [inner, 1.5, beside], [-way, 0, 0]);
      lightSwitch(b, zone, [face, 1.5, beside], [way, 0, 0]);
      exitLight(b, [face + way * 0.03, ROOM_DOOR.height + 0.25, at], false);
    }
    wall(inner, face, from, SOUTH, 0, sill);
    wall(inner, face, NORTH, SOUTH, top, HEIGHT);
    const pane = inner + (way * WALL) / 2;
    between(
      'glass',
      [pane - 0.03, sill - 0.02, NORTH - 0.02],
      [pane + 0.03, top + 0.02, SOUTH + 0.02],
    );
    for (let z = NORTH + 2; z < SOUTH; z += 4)
      b.box('lab-graphite', [pane, (sill + top) / 2, z], [0.18, top - sill, 0.1]);

    // El ala: sus tres paredes, el tabique entre las dos salas y su azotea.
    wall(outer, outer + way * WALL, NORTH - WALL, SOUTH + WALL);
    wall(face, outer, NORTH - WALL, NORTH);
    wall(face, outer, SOUTH, SOUTH + WALL);
    wall(face, outer, SPLIT - WALL / 2, SPLIT + WALL / 2);
    between('lab-graphite', [face, LOW, NORTH - 0.6], [outer + way * 0.9, LOW + SLAB, SOUTH + 0.6]);
    const center = (face + outer) / 2;
    for (const z of [NORTH + 2.4, SPLIT - 2.4, SPLIT + 2.4, SOUTH - 2.4])
      for (const along of [-2, 2]) {
        b.box('lab-graphite', [center + along, LOW - 0.06, z], [2.5, 0.1, 0.26], DECOR);
        b.box('lab-lamp', [center + along, LOW - 0.125, z], [2.4, 0.04, 0.16], DECOR);
      }
    // Zócalo por el lado de fuera de cada sala.
    between(
      'lab-petrol',
      [outer, 0, NORTH + 0.02],
      [outer - way * 0.06, 1, SPLIT - WALL / 2 - 0.02],
    );
    between(
      'lab-petrol',
      [outer, 0, SPLIT + WALL / 2 + 0.02],
      [outer - way * 0.06, 1, SOUTH - 0.02],
    );
  }

  // La cubierta de la sala central, con sus pórticos y luminarias.
  between(
    'lab-graphite',
    [hallWest - 0.4, HEIGHT, NORTH - 0.7],
    [hallEast + 0.4, HEIGHT + SLAB, SOUTH + 0.7],
  );
  const [center, span] = [(HALL[0] + HALL[1]) / 2, HALL[1] - HALL[0]];
  for (const z of FRAMES) {
    b.box('lab-graphite', [center, HEIGHT - 0.14, z], [span - 0.1, 0.26, 0.16]);
    b.box('lab-graphite', [center, HEIGHT - 1.1, z], [span - 0.1, 0.12, 0.14]);
    for (let i = 0; i < 13; i++)
      b.box('lab-graphite', [HALL[0] + 1 + i, HEIGHT - 0.62, z], [0.06, 1.25, 0.06], {
        rotation: [0, 0, (i % 2 ? 1 : -1) * Math.atan2(1, 0.8)],
        solid: false,
      });
  }
  for (const z of [-48, -44, -40, -36.2])
    for (const x of [center - 3.6, center + 3.6]) {
      b.box('lab-graphite', [x, HEIGHT - 1.6, z], [2.8, 0.1, 0.3], DECOR);
      b.box('lab-lamp', [x, HEIGHT - 1.66, z], [2.7, 0.04, 0.2], DECOR);
      for (const along of [-1.1, 1.1])
        b.cylinder('lab-graphite', [x + along, HEIGHT - 0.78, z], 0.012, 1.55, DECOR);
    }
  // Zócalo de la pared del fondo.
  between('lab-petrol', [HALL[0] + 0.1, 0, NORTH], [HALL[1] - 0.1, 1.2, NORTH + 0.06]);
  between('lab-safety', [HALL[0] + 0.1, 1.2, NORTH], [HALL[1] - 0.1, 1.25, NORTH + 0.08]);

  b.sign({
    text: 'CAMPOS Y PARTÍCULAS',
    subtitle: 'Alta tensión, imanes, plasma, radiación y luz',
    position: [door.x, door.height + 1.5, SOUTH + WALL + 0.09],
    rotation: [0, 0, 0],
    width: 9,
    height: 1.5,
  });
  const beside = right + 0.6;
  lightSwitch(b, 'fields', [beside, 1.5, SOUTH + WALL], [0, 0, 1]);
  lightSwitch(b, 'fields', [beside, 1.5, SOUTH], [0, 0, -1]);
  exitLight(b, [door.x, door.height + 0.3, SOUTH - 0.03], true);
}

/** El rótulo de una sala, encima de su puerta y por el lado de la sala central. */
export function fieldsRoomSign(
  b: LevelBuilder,
  text: string,
  side: 'west' | 'east',
  room: 'north' | 'south',
): void {
  const isWest = side === 'west';
  b.sign({
    text,
    position: [
      isWest ? HALL[0] + 0.06 : HALL[1] - 0.06,
      ROOM_DOOR.height + 0.4,
      FIELDS.doors[room],
    ],
    rotation: [0, isWest ? Math.PI / 2 : -Math.PI / 2, 0],
    width: 2.8,
    height: 0.42,
  });
}

/** Por dónde puede ir la cámara: cada sala, sus puertas y la explanada. */
export const fieldsZones = (margin: number): Bounds[] => [
  {
    min: [HALL[0] + margin, margin, NORTH + margin],
    max: [HALL[1] - margin, HEIGHT - margin, SOUTH - margin],
  },
  ...WINGS.flatMap(({ inner, outer, way }) => {
    const face = inner + way * WALL;
    const [from, to] = [Math.min(face, outer), Math.max(face, outer)];
    return [
      ...[
        [NORTH, SPLIT - WALL / 2],
        [SPLIT + WALL / 2, SOUTH],
      ].map(([z0, z1]): Bounds => ({
        min: [from + margin, margin, z0! + margin],
        max: [to - margin, LOW - margin, z1! - margin],
      })),
      ...DOORS.map((at): Bounds => ({
        min: [Math.min(inner, face) - 1, margin, at - HALF_DOOR + margin],
        max: [Math.max(inner, face) + 1, ROOM_DOOR.height - margin, at + HALF_DOOR - margin],
      })),
    ];
  }),
  {
    min: [door.x - door.width / 2 + margin, margin, SOUTH - 1],
    max: [door.x + door.width / 2 - margin, door.height - margin, SOUTH + 1],
  },
  {
    min: [WEST - 4, margin, SOUTH + WALL + margin],
    max: [EAST + 4, 14, PATH_EDGE.north + 1],
  },
];
