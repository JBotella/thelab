import type { Vec3 } from '@/core/math';
import { buildConsole, type ConsoleButton } from './console';
import { FIELDS, WALL } from './dimensions';
import { fieldsRoomSign } from './fields';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import type { CloudCommand } from './types';

/** La sala noroeste de «Campos y partículas». */
const FLOOR = 0;
const NORTH = FIELDS.z[0];
const [WEST, EAST] = [FIELDS.x[0], FIELDS.hall[0] - WALL];
/** El cristal de la cámara de niebla: el centro de su fondo negro, y sus medidas en m. */
export const CLOUD = {
  x: (WEST + EAST) / 2,
  y: FLOOR + 0.94,
  z: NORTH + 0.6,
  wide: 0.9,
  deep: 0.675,
} as const;
/** La misma imagen, ampliada en la pared del fondo. */
export const CLOUD_SCREEN = {
  x: CLOUD.x,
  y: FLOOR + 2.02,
  z: NORTH + 0.13,
  wide: 1.7,
  high: 1.275,
} as const;

export const watchesCloud = ([x, y, z]: Vec3): boolean =>
  y > 0 && y < FIELDS.low && x > WEST && x < EAST && z > NORTH && z < FIELDS.split;

const command =
  (name: CloudCommand, action: string): ConsoleButton['station'] =>
  (bounds) => ({ kind: 'cloud', command: name, action, bounds });
const BUTTONS: readonly ConsoleButton[] = [
  { text: 'FUENTE', material: 'lab-red', station: command('source', 'Cambiar la fuente') },
  { text: 'BLINDAJE', station: command('shield', 'Cambiar lo que se pone delante') },
  { text: 'IMÁN', station: command('magnet', 'Poner o quitar el imán') },
];

export function buildCloudRoom(b: LevelBuilder): void {
  fieldsRoomSign(b, 'CÁMARA DE NIEBLA', 'west', 'north');
  // La cámara: una mesa con el frío debajo, el fondo negro y las paredes de cristal.
  const { x, y, z, wide, deep } = CLOUD;
  b.box('lab-white', [x, FLOOR + 0.44, z], [wide + 0.16, 0.88, deep + 0.16]);
  b.box('lab-graphite', [x, FLOOR + 0.905, z], [wide + 0.1, 0.05, deep + 0.1]);
  for (const side of [-1, 1]) {
    b.box('glass', [x + side * (wide / 2 + 0.015), y + 0.09, z], [0.02, 0.18, deep + 0.05]);
    b.box('glass', [x, y + 0.09, z + side * (deep / 2 + 0.015)], [wide, 0.18, 0.02]);
  }
  // El marco de la pantalla.
  const { x: sx, y: sy, z: sz, wide: across, high } = CLOUD_SCREEN;
  b.box('lab-graphite', [sx, sy, sz - 0.035], [across + 0.1, high + 0.1, 0.05], DECOR);
  buildConsole(b, [x + 1.9, FLOOR, NORTH + 0.9], 'south', BUTTONS);
}
