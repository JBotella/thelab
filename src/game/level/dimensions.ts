import type { Vec3 } from '@/core/math';

/** Dimensiones interiores de la nave, centrada en el origen. */
export const ROOM = { width: 24, depth: 16, height: 6 } as const;
export const HALF_W = ROOM.width / 2;
export const HALF_D = ROOM.depth / 2;
export const WALL = 0.3;

/** Hueco de la persiana en la pared sur. */
export const DOORWAY = { x: 4, width: 5, height: 4 } as const;

/** Sala pequeña a un lado de la nave: comparte con ella una pared, en la que está su puerta. */
export interface SideRoom {
  readonly name: string;
  /** Lado de la nave: -1, oeste; 1, este. */
  readonly side: 1 | -1;
  /** Paredes norte y sur, por dentro. */
  readonly from: number;
  readonly to: number;
  /** Centro de su puerta. */
  readonly door: number;
}

export const ROOM_WIDTH = 9;
export const ROOM_HEIGHT = 4.4;
export const ROOM_DOOR = { width: 1.6, height: 2.2 } as const;

export const PHYSICS = {
  name: 'FÍSICA',
  side: -1,
  from: -HALF_D,
  to: -WALL,
  door: -4,
} as const satisfies SideRoom;
export const ELECTRONICS = {
  name: 'ELECTRÓNICA',
  side: -1,
  from: 0,
  to: HALF_D,
  door: 1.1,
} as const satisfies SideRoom;
export const CHEMISTRY = {
  name: 'QUÍMICA',
  side: 1,
  from: -0.5,
  to: HALF_D,
  door: 5.35,
} as const satisfies SideRoom;
export const SIDE_ROOMS: readonly SideRoom[] = [PHYSICS, ELECTRONICS, CHEMISTRY];

/** X de la pared del fondo de las salas, por dentro. */
export const FAR_WALL = HALF_W + WALL + ROOM_WIDTH;
/** Centro del suelo de una sala. */
export const roomCenter = ({ side, from, to }: SideRoom): Vec3 => [
  side * (HALF_W + WALL + ROOM_WIDTH / 2),
  0,
  (from + to) / 2,
];

/** Patio, delante de la persiana. A la derecha, el campo de energías renovables. */
export const YARD = { left: -22, right: 38, from: HALF_D + 0.5, to: 38.5 } as const;
export const YARD_CENTER_X = (YARD.left + YARD.right) / 2;
/** Sitio despejado para placas y aspas. */
export const ENERGY_FIELD = { x: 28, z: 23, width: 16, depth: 26 } as const;
