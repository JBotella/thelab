import type { Vec3 } from '@/core/math';
import { FIELDS } from './dimensions';
import type { LevelBuilder } from './LevelBuilder';
import { rigConsole } from './rigConsole';

/** El tokamak de la sala central de «Campos y partículas»: el centro de su anillo. */
export const REACTOR = { x: 5.5, y: 1.75, z: -36.7, major: 1.15, minor: 0.42 } as const;
const { x: X, z: Z } = REACTOR;
const BASE = 1.95;

export const watchesReactor = ([x, y, z]: Vec3): boolean =>
  y > 0 && y < FIELDS.height && x > -1.5 && x < FIELDS.hall[1] && z > -40 && z < FIELDS.z[1];

export function buildReactor(b: LevelBuilder): void {
  b.cylinder('concrete', [X, 0.3, Z], BASE, 0.6);
  b.cylinder('lab-graphite', [X, 1.8, Z], 0.36, 2.4);
  b.cylinder('copper', [X, 1.75, Z], 0.41, 1.5);
  for (let i = 0; i < 6; i++) {
    const angle = ((i + 0.5) / 6) * Math.PI * 2;
    b.box(
      'lab-graphite',
      [X + Math.cos(angle) * 1.5, 0.8, Z + Math.sin(angle) * 1.5],
      [0.16, 0.4, 0.16],
      { rotation: [0, -angle, 0] },
    );
  }
  rigConsole(b, 'reactor', [X - BASE - 0.75, 0, Z], 'west', [
    ['ENCENDER', 'start', 'Encender el plasma, o apagarlo'],
    ['IMÁN', 'field', 'Cambiar la fuerza del imán'],
    ['CALOR', 'power', 'Cambiar con cuánto se calienta'],
    ['GAS', 'gas', 'Cambiar cuánto gas lleva'],
    ['TAMAÑO', 'size', 'Calcularlo como si fuera más grande'],
  ]);
  b.sign({
    text: 'REACTOR DE PLASMA',
    subtitle: 'La fusión del Sol, encerrada en un imán',
    position: [X - 0.3, 4.9, FIELDS.z[1] - 0.05],
    rotation: [0, Math.PI, 0],
    width: 4.4,
    height: 0.85,
  });
}
