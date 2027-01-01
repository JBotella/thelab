import type { Vec3 } from '@/core/math';
import { RAILS } from '@/entities/mechanics/sled';
import { ALONG_X, DECOR, type LevelBuilder } from './LevelBuilder';
import type { CatapultCommand } from './types';

/** Catapulta de contrapeso, pasadas las vías: lanza hacia +Z. `z` es la de su eje. */
export const CATAPULT = { x: 46, z: 72, reach: 700 } as const;
/** Las medidas que no cambian, en m y kg. */
export const CATAPULT_FRAME = { axle: 4.2, long: 6, short: 1.6, beam: 180, hanger: 1.1 } as const;
/** Baja, para que se vea la carga por encima. */
const CONSOLE = { x: CATAPULT.x + 5.2, z: CATAPULT.z - 1 } as const;
/** El camino, a continuación del de las vías. */
const WAY = { from: 54, to: 58, west: RAILS.at(-1)!.x - 1.15 } as const;

/** Por aquí no cabe un árbol. */
export const isNearCatapult = (x: number, z: number) =>
  (Math.abs(x - CATAPULT.x) < 16 && z > WAY.from - 5 && z < CATAPULT.z + CATAPULT.reach) ||
  (x > WAY.west && x < CATAPULT.x && z > WAY.from - 5 && z < WAY.to + 5);
export const watchesCatapult = ([x, , z]: Vec3) =>
  Math.abs(x - CATAPULT.x) < 22 && z > WAY.from - 6 && z < CATAPULT.z + 60;

const BUTTONS: readonly (readonly [CatapultCommand, string, string])[] = [
  ['fire', 'LANZAR', 'Soltar el contrapeso'],
  ['arm', 'ARMAR', 'Bajar el brazo y poner la carga'],
  ['ride', 'SUBIRTE', 'Lanzarte tú, con paracaídas'],
  ['cargo', 'CARGA', 'Cambiar lo que se lanza'],
  ['lighter', '−500 kg', 'Quitar contrapeso'],
  ['heavier', '+500 kg', 'Poner más contrapeso'],
  ['shorter', 'HONDA −', 'Acortar la honda medio metro'],
  ['longer', 'HONDA +', 'Alargar la honda medio metro'],
  ['lower', 'GANCHO −', 'Soltar la honda más tarde, con un tiro más tumbado'],
  ['higher', 'GANCHO +', 'Soltar la honda antes, con un tiro más alto'],
  ['settings', 'AJUSTES', 'Ajustarla a tu gusto'],
];

export function buildCatapult(b: LevelBuilder): void {
  const { x, z, reach } = CATAPULT;
  const { axle } = CATAPULT_FRAME;
  b.box(
    'lab-asphalt',
    [(WAY.west + x + 8) / 2, -0.25, (WAY.from + WAY.to) / 2],
    [x + 8 - WAY.west, 0.5, WAY.to - WAY.from],
  );
  b.box('lab-asphalt', [x + 2, -0.25, 69], [11.9, 0.5, 22]);
  // Dos caballetes, con el brazo por en medio.
  const lean = 0.42;
  const post = axle / Math.cos(lean);
  for (const side of [-0.95, 0.95]) {
    for (const way of [-1, 1])
      b.box(
        'wood',
        [x + side, axle / 2, z + (way * axle * Math.tan(lean)) / 2],
        [0.2, post, 0.24],
        {
          rotation: [way * -lean, 0, 0],
        },
      );
    b.box('wood', [x + side * 1.002, 0.13, z - 1.2], [0.24, 0.22, 8.6]);
    b.box('wood', [x + side * 1.004, 1.2, z], [0.14, 0.18, 2.6]);
    b.cylinder('steel', [x + side * 1.12, axle, z], 0.13, 0.16, ALONG_X);
  }
  for (const at of [-5.2, 2.8]) b.box('wood', [x, 0.12, z + at], [2.3, 0.16, 0.26]);
  b.cylinder('steel', [x, axle, z], 0.07, 2.3, { ...ALONG_X, ...DECOR });
  // Dónde ha caído: un cartel cada 25 m, y luego cada 50.
  for (let far = 25; far < reach - 60; far += far < 200 ? 25 : 50) {
    b.box('lab-line', [x, 0.004, z + far], [9, 0.008, 0.16], DECOR);
    b.box('lab-graphite', [x - 6, 0.8, z + far + 0.06], [0.08, 1.6, 0.08], DECOR);
    b.sign({
      text: `${far} m`,
      position: [x - 6, 1.7, z + far],
      rotation: [0, Math.PI, 0],
      width: far < 100 ? 1.2 : 1.6,
      height: 0.5,
    });
  }

  const wide = BUTTONS.length * 0.5;
  for (const side of [-1, 1])
    b.box('lab-graphite', [CONSOLE.x, 0.27, CONSOLE.z + side * 1.7], [0.12, 0.54, 0.12]);
  b.box('lab-graphite', [CONSOLE.x, 0.74, CONSOLE.z], [0.16, 0.44, wide]);
  BUTTONS.forEach(([command, text, action], i) => {
    const at = CONSOLE.z - (i - (BUTTONS.length - 1) / 2) * 0.5;
    b.box(
      command === 'fire' ? 'lab-red' : 'lab-safety',
      [CONSOLE.x + 0.1, 0.66, at],
      [0.05, 0.14, 0.2],
      DECOR,
    );
    b.sign({
      text,
      position: [CONSOLE.x + 0.086, 0.86, at],
      rotation: [0, Math.PI / 2, 0],
      width: 0.42,
      height: 0.12,
    });
    b.stations.push({
      kind: 'catapult',
      command,
      action,
      bounds: {
        min: [CONSOLE.x - 0.1, 0.52, at - 0.25],
        max: [CONSOLE.x + 0.15, 0.98, at + 0.25],
      },
    });
  });
  const sign: Vec3 = [x - 4.4, 2.5, WAY.to + 0.9];
  for (const side of [-1.4, 1.4])
    b.cylinder('lab-graphite', [sign[0] + side, 1.4, sign[2] + 0.13], 0.05, 2.8);
  b.sign({
    text: 'CATAPULTA',
    subtitle: 'De contrapeso',
    position: sign,
    rotation: [0, Math.PI, 0],
    width: 3.4,
    height: 1,
  });
}
