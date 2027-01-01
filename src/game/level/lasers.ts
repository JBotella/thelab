import type { Vec3 } from '@/core/math';
import { FIELDS, WALL } from './dimensions';
import { fieldsRoomSign } from './fields';
import { ALONG_X, DECOR, type LevelBuilder } from './LevelBuilder';
import { rigConsole } from './rigConsole';

/** La mesa de láseres, en la sala suroeste de «Campos y partículas»: el haz va por y y z hacia −X. */
export const LASERS = {
  y: 1.25,
  z: -36.6,
  /** x de la boca del láser, de lo que se le pone delante y de la pantalla. */
  from: -8.6,
  target: -10.9,
  screen: -14.9,
  /** m de ancho y de alto de la pantalla. */
  wide: 5,
  high: 1.5,
} as const;
const { y: Y, z: Z, from: FROM, target: TARGET, screen: SCREEN, wide: WIDE, high: HIGH } = LASERS;
/** m del objeto a la pantalla. */
export const THROW = TARGET - SCREEN;

export const watchesLasers = ([x, y, z]: Vec3): boolean =>
  y > 0 &&
  y < FIELDS.low &&
  x < FIELDS.hall[0] - WALL &&
  x > FIELDS.x[0] &&
  z > FIELDS.split &&
  z < FIELDS.z[1];

export function buildLasers(b: LevelBuilder): void {
  fieldsRoomSign(b, 'LÁSERES', 'west', 'south');
  const [left, right] = [TARGET - 0.5, FROM + 0.7];
  const middle = (left + right) / 2;
  b.box('lab-graphite', [middle, 0.92, Z], [right - left, 0.12, 1]);
  for (const x of [left + 0.25, right - 0.25]) b.box('lab-petrol', [x, 0.43, Z], [0.3, 0.86, 0.8]);
  // El láser y el soporte de lo que se pone delante.
  b.box('lab-white', [FROM + 0.25, Y, Z], [0.5, 0.14, 0.14]);
  b.box('lab-graphite', [FROM + 0.25, 1.08, Z], [0.3, 0.2, 0.08]);
  b.cylinder('lab-safety', [FROM - 0.01, Y, Z], 0.03, 0.04, { ...ALONG_X, ...DECOR });
  b.box('lab-white', [SCREEN - 0.05, Y + 0.2, Z], [0.06, HIGH, WIDE + 0.1]);
  rigConsole(b, 'lasers', [-10, 0, Z - 1.5], 'north', [
    ['LÁSER', 'start', 'Encender o apagar el láser'],
    ['COLOR', 'color', 'Cambiar el color'],
    ['DELANTE', 'target', 'Cambiar lo que tiene delante'],
    ['AJUSTAR', 'adjust', 'Cambiar su medida, o mover el espejo'],
    ['HUMO', 'smoke', 'Echar humo para ver el haz'],
  ]);
}
