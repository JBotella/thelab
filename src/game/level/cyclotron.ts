import type { Vec3 } from '@/core/math';
import { FIELDS, WALL } from './dimensions';
import { fieldsRoomSign } from './fields';
import { ALONG_X, DECOR, type LevelBuilder } from './LevelBuilder';
import { rigConsole } from './rigConsole';

/**
 * El ciclotrón, en la sala sureste de «Campos y partículas». El plano en el que dan vueltas. Da la cara
 * al norte, que es por donde se entra: el hierro del imán queda al fondo.
 */
export const CYCLOTRON = {
  x: 12.6,
  y: 1.02,
  z: -37.6,
  /** m de radio en el que salen. */
  radius: 0.8,
  /** m del centro al blanco, hacia −X. */
  target: 1.95,
} as const;
const { x: X, y: Y, z: Z, radius: RADIUS, target: TARGET } = CYCLOTRON;

export const watchesCyclotron = ([x, y, z]: Vec3): boolean =>
  y > 0 &&
  y < FIELDS.low &&
  x > FIELDS.hall[1] + WALL &&
  x < FIELDS.x[1] &&
  z > FIELDS.split &&
  z < FIELDS.z[1];

export function buildCyclotron(b: LevelBuilder): void {
  fieldsRoomSign(b, 'CICLOTRÓN', 'east', 'south');
  // El imán: dos polos y el hierro que los une por detrás. El de arriba, levantado para que se vea.
  const pole = RADIUS + 0.18;
  b.cylinder('lab-petrol', [X, 0.42, Z], pole, 0.84);
  b.cylinder('copper', [X, 0.66, Z], pole + 0.14, 0.26);
  const high = 2.55;
  b.cylinder('lab-petrol', [X, high + 0.3, Z], pole - 0.1, 0.6);
  b.cylinder('copper', [X, high + 0.22, Z], pole + 0.04, 0.24);
  b.box('lab-petrol', [X, high + 0.72, Z + 0.75], [1.5, 0.3, 2.3]);
  b.box('lab-petrol', [X, (high + 0.58) / 2, Z + 1.58], [1.5, high + 0.56, 0.62]);
  // La caja de vacío donde dan vueltas.
  b.cylinder('steel', [X, Y - 0.14, Z], RADIUS + 0.1, 0.08);
  // El tubo de salida y el blanco.
  const from = RADIUS * 0.5;
  b.cylinder(
    'lab-graphite',
    [X - (from + TARGET) / 2 - 0.3, Y - 0.16, Z + RADIUS],
    0.03,
    TARGET - from - 0.4,
    {
      ...ALONG_X,
      ...DECOR,
    },
  );
  b.box('lab-graphite', [X - TARGET - 0.12, Y / 2 - 0.08, Z + RADIUS], [0.3, Y - 0.16, 0.36]);
  b.box('lab-safety', [X - TARGET - 0.14, Y + 0.06, Z + RADIUS], [0.2, 0.34, 0.34]);
  rigConsole(b, 'cyclotron', [X, 0, Z - 1.75], 'north', [
    ['DISPARAR', 'start', 'Soltar partículas en el centro'],
    ['PARTÍCULA', 'kind', 'Cambiar de partícula'],
    ['IMÁN', 'field', 'Cambiar la fuerza del imán'],
    ['VOLTAJE', 'volts', 'Cambiar el empujón de cada media vuelta'],
    ['FRECUENCIA', 'tune', 'Cambiar el ritmo de los empujones'],
  ]);
  b.sign({
    text: 'CICLOTRÓN',
    subtitle: 'El imán las hace girar, y el voltaje las empuja',
    // Enfrente según se entra: detrás de la máquina lo taparía el imán.
    position: [FIELDS.x[1] - 0.05, 3.2, FIELDS.doors.south],
    rotation: [0, -Math.PI / 2, 0],
    width: 4.4,
    height: 0.85,
  });
}
