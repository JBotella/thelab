/** Dimensiones interiores de la nave, centrada en el origen. */
export const ROOM = { width: 24, depth: 16, height: 6 } as const;
export const HALF_W = ROOM.width / 2;
export const HALF_D = ROOM.depth / 2;
export const WALL = 0.3;

/** Hueco de la persiana en la pared sur. */
export const DOORWAY = { x: 4, width: 5, height: 4 } as const;

/** Patio de pruebas, delante de la persiana. */
export const YARD = { halfWidth: 18, from: HALF_D + 0.5, to: 38.5 } as const;
