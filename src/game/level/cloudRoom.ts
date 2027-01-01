import type { Vec3 } from '@/core/math';
import { buildConsole, type ConsoleButton } from './console';
import { BASEMENT, CELLAR } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import type { CloudCommand } from './types';

const FLOOR = BASEMENT.floor;
const [WEST] = CELLAR.x;
const SOUTH = CELLAR.z[1];
/** Cuarto oscuro, en la esquina del sótano. */
const ROOM = { east: -7.5, north: 4.7, door: -10.5 } as const;
const HIGH = 2.6;
/** El cristal de la cámara de niebla: el centro de su fondo negro, y sus medidas en m. */
export const CLOUD = { x: -9.1, y: FLOOR + 0.94, z: 7.1, wide: 0.9, deep: 0.675 } as const;
/** La misma imagen, ampliada en la pared. */
export const CLOUD_SCREEN = {
  x: CLOUD.x,
  y: FLOOR + 2.02,
  z: SOUTH - 0.07,
  wide: 1.7,
  high: 1.275,
} as const;

export const watchesCloud = ([x, y, z]: Vec3): boolean =>
  y < -0.5 && x < ROOM.east && z > ROOM.north - 0.6;

const command =
  (name: CloudCommand, action: string): ConsoleButton['station'] =>
  (bounds) => ({ kind: 'cloud', command: name, action, bounds });
const BUTTONS: readonly ConsoleButton[] = [
  { text: 'FUENTE', material: 'lab-red', station: command('source', 'Cambiar la fuente') },
  { text: 'BLINDAJE', station: command('shield', 'Cambiar lo que se pone delante') },
  { text: 'IMÁN', station: command('magnet', 'Poner o quitar el imán') },
];

export function buildCloudRoom(b: LevelBuilder): void {
  const { east, north, door } = ROOM;
  const between = (material: Parameters<LevelBuilder['box']>[0], from: Vec3, to: Vec3) =>
    b.box(
      material,
      [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
      [to[0] - from[0], to[1] - from[1], to[2] - from[2]],
    );
  between(
    'lab-graphite',
    [east - 0.1, FLOOR, north],
    [east, BASEMENT.ceiling + 0.02, SOUTH + 0.02],
  );
  between('lab-graphite', [door, FLOOR, north], [east - 0.1, BASEMENT.ceiling, north + 0.1]);
  between('lab-graphite', [WEST, FLOOR + HIGH, north], [door, BASEMENT.ceiling, north + 0.1]);
  b.box('lab-safety', [door - 0.03, FLOOR + HIGH / 2, north + 0.05], [0.06, HIGH, 0.14]);
  b.sign({
    text: 'CÁMARA DE NIEBLA',
    subtitle: 'Se ve mejor a oscuras',
    position: [-9, FLOOR + 2.1, north - 0.06],
    rotation: [0, Math.PI, 0],
    width: 2,
    height: 0.5,
  });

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
  b.box('lab-graphite', [sx, sy, sz + 0.035], [across + 0.1, high + 0.1, 0.05], DECOR);
  buildConsole(b, [WEST + 0.35, FLOOR, 6.4], 'east', BUTTONS);
}
