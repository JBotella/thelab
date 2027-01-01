import type { PlacedShape } from '@/core/shapes';
import { IDENTITY, type Vec3 } from '@/core/math';
import { BASEMENT, CELLAR, ROOM_DOOR } from './dimensions';
import { ALONG_X, DECOR, type LevelBuilder } from './LevelBuilder';
import { rigConsole } from './rigConsole';

const { floor: FLOOR } = BASEMENT;
/** El cañón de gas, en la primera sala de debajo de los laboratorios: dispara hacia +X. */
export const GAS_GUN = {
  y: FLOOR + 1.3,
  z: -15.6,
  /** x de la boca, y de la primera chapa. */
  muzzle: -5.5,
  target: -4,
  /** Cámara de tiro. */
  chamber: [-5.4, -2.5],
  half: 0.55,
} as const;
/** La pantalla de la pared: el corte del blanco, ampliado. */
export const GAS_GUN_SCREEN = { x: -4, y: FLOOR + 2.58, width: 3, height: 0.96 } as const;
const { y: Y, z: Z, muzzle: MUZZLE, chamber: CHAMBER, half: HALF } = GAS_GUN;

export const watchesGasGun = ([x, y, z]: Vec3): boolean =>
  y < 0 &&
  x > CELLAR.rooms[0].x[0] &&
  x < CELLAR.rooms[0].x[1] &&
  z > CELLAR.z[0] &&
  z < CELLAR.z[1];

/** El cristal de la cámara de tiro. */
export const GAS_GUN_PANES: readonly PlacedShape[] = [
  {
    shape: {
      kind: 'box',
      width: CHAMBER[1] - CHAMBER[0] - 0.1,
      height: HALF * 2 - 0.1,
      depth: 0.03,
    },
    position: [(CHAMBER[0] + CHAMBER[1]) / 2, Y, Z + HALF],
    rotation: IDENTITY,
  },
];

export function buildGasGun(b: LevelBuilder): void {
  const tube = (
    material: Parameters<LevelBuilder['cylinder']>[0],
    from: number,
    to: number,
    radius: number,
  ) => b.cylinder(material, [(from + to) / 2, Y, Z], radius, to - from, ALONG_X);
  // De izquierda a derecha: la pólvora, el émbolo que aplasta el gas, el cuello y el tubo fino.
  tube('lab-red', -11.6, -11.1, 0.2);
  tube('steel', -11.1, -8.4, 0.13);
  tube('lab-graphite', -8.4, -7.6, 0.24);
  tube('steel', -7.6, MUZZLE + 0.12, 0.05);
  for (const x of [-10.8, -9, -8, -6.4]) {
    b.box('lab-graphite', [x, (FLOOR + Y - 0.28) / 2, Z], [0.14, Y - 0.28 - FLOOR, 0.3]);
    b.box('lab-safety', [x, Y - 0.2, Z], [0.2, 0.16, 0.34]);
  }
  // La cámara de tiro: una caja con cristal delante.
  const middle = (CHAMBER[0] + CHAMBER[1]) / 2;
  const long = CHAMBER[1] - CHAMBER[0];
  for (const side of [-1, 1]) {
    b.box('lab-petrol', [middle, Y + side * HALF, Z], [long + 0.1, 0.08, HALF * 2 + 0.1]);
    b.box(
      'lab-petrol',
      [middle + (side * long) / 2, Y, Z],
      [0.08, HALF * 2 - 0.08, HALF * 2 + 0.08],
    );
    b.box(
      'lab-graphite',
      [middle + side * 1.2, (FLOOR + Y - HALF) / 2 - 0.02, Z],
      [0.16, Y - HALF - FLOOR - 0.04, 0.9],
    );
  }
  b.box('lab-white', [middle, Y, Z - HALF], [long - 0.08, HALF * 2 - 0.08, 0.06]);
  const screen = GAS_GUN_SCREEN;
  b.box(
    'lab-graphite',
    [screen.x, screen.y, CELLAR.z[0] + 0.03],
    [screen.width + 0.1, screen.height + 0.1, 0.06],
    DECOR,
  );
  b.sign({
    text: 'CORTE ×7 · 60 000 VECES MÁS LENTO',
    position: [screen.x + 0.7, screen.y - 0.41, CELLAR.z[0] + 0.09],
    rotation: [0, 0, 0],
    width: 1.5,
    height: 0.11,
  });
  rigConsole(b, 'gasGun', [-6.6, FLOOR, Z + 1.9], 'south', [
    ['DISPARAR', 'fire', 'Disparar la bolita'],
    ['GAS', 'gas', 'Cambiar el gas que empuja'],
    ['CARGA', 'charge', 'Cambiar la presión'],
    ['BOLITA', 'ball', 'Cambiar el tamaño de la bolita'],
    ['BLANCO', 'target', 'Cambiar lo que recibe el golpe'],
  ]);
  b.sign({
    text: 'HIPERVELOCIDAD',
    subtitle: 'Basura espacial contra escudos de satélite',
    position: [-8.9, FLOOR + 2.55, CELLAR.z[0] + 0.05],
    rotation: [0, 0, 0],
    width: 4.2,
    height: 0.8,
  });
  b.sign({
    text: 'HIPERVELOCIDAD',
    position: [CELLAR.doors[0], FLOOR + ROOM_DOOR.height + 0.3, BASEMENT.z[0] + 0.06],
    rotation: [0, 0, 0],
    width: 2.4,
    height: 0.36,
  });
}
