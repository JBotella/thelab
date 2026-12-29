import type { Vec3 } from '@/core/math';
import {
  BUILDING,
  CHEMISTRY,
  DOORWAY,
  HALF_D,
  HALF_W,
  PHYSICS,
  ROOM,
  ROOM_DOOR,
  ROOM_HEIGHT,
  SIDE_ROOMS,
  UPPER_FLOOR,
  WALL,
  type SideRoom,
  STAIRWELL,
} from './dimensions';

/**
 * Lo que tapa la luz en el edificio: muros, forjado y cubierta, con sus huecos. Las luces pequeñas
 * no llevan mapa de sombras, porque cada una costaría seis dibujos de la escena. Esto basta para
 * que no atraviesen paredes, y el shader (`zoneLight`) sale de aquí.
 */

type Range = readonly [number, number];
/** Mínimo y máximo en los dos ejes que no son el suyo, por orden: x, y, z. */
type Rect = readonly [Range, Range];

export interface Barrier {
  /** 0, x; 1, y; 2, z: el eje que lo atraviesa. */
  readonly axis: 0 | 1 | 2;
  /** Dónde está el medio de su grosor. */
  readonly at: number;
  readonly solid: Rect;
  readonly openings: readonly Rect[];
  /** Su hueco se abre desde el suelo hasta donde esté la persiana. */
  readonly shutter?: boolean;
}

const { west, east, north, south } = BUILDING;
const HALF = WALL / 2;
/** m de cada hueco en el que la luz va de nada a toda: una bombilla no es un punto. */
export const SOFT_EDGE = 0.12;

/** Ventanas: a lo largo de su pared, todas de 3 m; y alto de sus bordes. */
export const WINDOW_WIDTH = 3;
const UPPER_WINDOWS: Range = [UPPER_FLOOR + 0.9, UPPER_FLOOR + 2.5];
/**
 * Reparto de la pared del fondo de la segunda planta, a tramos iguales desde su centro: las ventanas
 * van en los enteros, y las mesas, en medio.
 */
export const northSpot = (place: number): number => (west + east) / 2 + place * 7.8;
export const WINDOWS = {
  west: { heights: [1.35, 3], centers: [-12.4] },
  east: { heights: UPPER_WINDOWS, centers: [-11.5, -4, 3.5] },
  north: { heights: UPPER_WINDOWS, centers: [-1, 0, 1].map(northSpot) },
} as const satisfies Record<string, { heights: Range; centers: readonly number[] }>;

/** Lucernarios de la cubierta. */
export const SKYLIGHT = { x: [-8.3, 8.3], z: [-2.4, 2.4], width: 1.6 } as const;

const around = (center: number, width: number): Range => [center - width / 2, center + width / 2];
const glazed = ({ centers }: { centers: readonly number[] }): Range[] =>
  centers.map((center) => around(center, WINDOW_WIDTH));
const doors = (wall: SideRoom['wall']): Range[] =>
  SIDE_ROOMS.filter((room) => room.wall === wall).map(({ door }) => around(door, ROOM_DOOR.width));

const X: Range = [west - WALL, east + WALL];
const Z: Range = [north - WALL, south + WALL];
const FULL: Range = [0, ROOM.height + HALF];
/** Medio del forjado, que cierra las salas por arriba. */
const SLAB = (ROOM_HEIGHT + UPPER_FLOOR) / 2;
const EVERYWHERE: Range = [-3000, 3000];
const LOW: Range = [0, SLAB];
const DOOR: Range = [0, ROOM_DOOR.height];

export const BARRIERS: readonly Barrier[] = [
  {
    axis: 0,
    at: west - HALF,
    solid: [FULL, Z],
    openings: glazed(WINDOWS.west).map((z): Rect => [WINDOWS.west.heights, z]),
  },
  {
    axis: 0,
    at: east + HALF,
    solid: [FULL, Z],
    openings: glazed(WINDOWS.east).map((z): Rect => [WINDOWS.east.heights, z]),
  },
  {
    axis: 2,
    at: north - HALF,
    solid: [X, FULL],
    openings: glazed(WINDOWS.north).map((x): Rect => [x, WINDOWS.north.heights]),
  },
  {
    axis: 2,
    at: south + HALF,
    solid: [X, FULL],
    openings: [[around(DOORWAY.x, DOORWAY.width), [0, DOORWAY.height]]],
    shutter: true,
  },
  {
    axis: 2,
    at: -HALF_D - HALF,
    solid: [X, LOW],
    openings: doors('north').map((x): Rect => [x, DOOR]),
  },
  {
    axis: 0,
    at: HALF_W + HALF,
    solid: [LOW, [-HALF_D - HALF, Z[1]]],
    openings: doors('east').map((z): Rect => [DOOR, z]),
  },
  ...[CHEMISTRY, PHYSICS].map(({ x }): Barrier => ({
    axis: 0,
    at: x[0] - HALF,
    solid: [LOW, [Z[0], -HALF_D - HALF]],
    openings: [],
  })),
  { axis: 1, at: SLAB, solid: [X, [Z[0], -HALF_D]], openings: [] },
  // El suelo, que tapa el sótano; su único hueco es el de la escalera.
  { axis: 1, at: -0.25, solid: [EVERYWHERE, EVERYWHERE], openings: [[STAIRWELL.x, STAIRWELL.z]] },
  {
    axis: 1,
    at: SLAB,
    solid: [
      [HALF_W, X[1]],
      [-HALF_D, Z[1]],
    ],
    openings: [],
  },
  {
    axis: 1,
    at: ROOM.height + HALF,
    solid: [X, Z],
    openings: SKYLIGHT.z.map((z): Rect => [SKYLIGHT.x, around(z, SKYLIGHT.width)]),
  },
];

/** Los otros dos ejes de cada uno. */
const ACROSS = [
  [1, 2],
  [0, 2],
  [0, 1],
] as const;

const smooth = (depth: number) => {
  const t = Math.min(1, Math.max(0, depth / SOFT_EDGE));
  return t * t * (3 - 2 * t);
};

/** Parte de la luz que va de un punto a otro sin que la tape el edificio, de 0 a 1. */
export function lightBetween(from: Vec3, to: Vec3, doorLift: number): number {
  let share = 1;
  for (const { axis, at, solid, openings, shutter } of BARRIERS) {
    const [a, b] = [from[axis] - at, to[axis] - at];
    if (a * b >= 0) continue;
    const t = a / (a - b);
    const [u, v] = ACROSS[axis].map((i) => from[i] + (to[i] - from[i]) * t) as [number, number];
    if (u < solid[0][0] || u > solid[0][1] || v < solid[1][0] || v > solid[1][1]) continue;
    const depths = openings.map(([[u0, u1], [v0, v1]]) =>
      Math.min(u - u0, u1 - u, v - v0 + (v0 === 0 ? 1 : 0), (shutter ? doorLift : v1) - v),
    );
    share *= smooth(Math.max(-1, ...depths));
  }
  return share;
}
