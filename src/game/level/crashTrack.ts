import type { Vec3 } from '@/core/math';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { ROAD } from './road';
import type { CrashCommand } from './types';

/** Pista de choques: un cable tira del coche hacia el sur, contra un muro. */
export const CRASH = { x: -42, start: 78, wall: 134, width: 8 } as const;
/** Donde se espera al coche: m a cada lado y a lo largo de la salida. */
export const CRASH_BAY = { aside: 2.5, along: 4 } as const;
/** El camino desde la carretera. */
const WAY = { from: 116, to: 120 } as const;
const [FROM, TO] = [CRASH.start - 6, CRASH.wall + 4];
/** De frente al muro, donde se mira. */
const CONSOLE = { x: CRASH.x + CRASH.width / 2 + 1.2, z: 122 } as const;

/** Por aquí no cabe un árbol. */
export const isNearCrash = (x: number, z: number) =>
  (Math.abs(x - CRASH.x) < CRASH.width / 2 + 5 && z > FROM - 5 && z < TO + 5) ||
  (x > CRASH.x && x < ROAD.x && z > WAY.from - 4 && z < WAY.to + 6);

/** Se está mirando la prueba. */
export const watchesCrash = ([x, , z]: Vec3) =>
  Math.abs(x - CRASH.x) < 16 && z > FROM - 8 && z < TO + 12;

const BUTTONS: readonly (readonly [CrashCommand, string, string])[] = [
  ['launch', 'CHOCAR', 'Lanzar el coche contra el muro'],
  ['car', 'COCHE', 'Poner el coche en la salida, con un maniquí'],
  ['slower', '−10 km/h', 'Chocar más despacio'],
  ['faster', '+10 km/h', 'Chocar más deprisa'],
  ['belt', 'CINTURÓN', 'Cambiar el cinturón'],
  ['airbag', 'AIRBAG', 'Poner o quitar el airbag'],
  ['helmet', 'CASCO', 'Poner o quitar el casco'],
  ['nose', 'MORRO', 'Morro que se aplasta, o rígido'],
];

export function buildCrashTrack(b: LevelBuilder): void {
  const { x, wall, start, width } = CRASH;
  b.box('lab-asphalt', [x, -0.25, (FROM + TO) / 2], [width, 0.5, TO - FROM]);
  const edge = ROAD.x - ROAD.width / 2;
  const west = x + width / 2;
  b.box(
    'lab-asphalt',
    [(edge + west) / 2, -0.25, (WAY.from + WAY.to) / 2],
    [edge - west, 0.5, WAY.to - WAY.from],
  );
  // Sitio para quien mira.
  b.box('lab-asphalt', [west + 1.6, -0.25, WAY.to + 3], [3.2, 0.5, 6]);

  const paint = (at: Vec3, size: Vec3, material: 'lab-line' | 'lab-safety' = 'lab-line') =>
    b.box(material, at, size, DECOR);
  // El carril del cable, y una marca cada 10 m.
  paint([x, 0.003, (start + wall) / 2], [0.12, 0.008, wall - start]);
  for (let z = start; z < wall - 2; z += 10) paint([x, 0.004, z], [3, 0.008, 0.12]);
  for (const side of [-1, 1])
    paint([x + side * 1.6, 0.004, start], [0.12, 0.008, CRASH_BAY.along * 1.5], 'lab-safety');

  b.box('concrete', [x, 1.25, wall + 0.9], [5, 2.5, 1.8]);
  for (let i = 0; i < 10; i++) {
    b.box(
      i % 2 ? 'lab-safety' : 'lab-graphite',
      [x - 2.25 + i * 0.5, 2.3, wall - 0.012],
      [0.5, 0.3, 0.02],
      DECOR,
    );
  }

  // Los mandos miran al camino.
  const wide = BUTTONS.length * 0.5;
  for (const side of [-1, 1])
    b.box('lab-graphite', [CONSOLE.x, 0.5, CONSOLE.z + side * 1.5], [0.12, 1, 0.12]);
  b.box('lab-graphite', [CONSOLE.x, 1.2, CONSOLE.z], [0.16, 0.44, wide]);
  BUTTONS.forEach(([command, text, action], i) => {
    // De izquierda a derecha para quien está al este.
    const at = CONSOLE.z - (i - (BUTTONS.length - 1) / 2) * 0.5;
    b.box(
      command === 'launch' ? 'lab-red' : 'lab-safety',
      [CONSOLE.x + 0.1, 1.12, at],
      [0.05, 0.14, 0.2],
      DECOR,
    );
    b.sign({
      text,
      position: [CONSOLE.x + 0.086, 1.32, at],
      rotation: [0, Math.PI / 2, 0],
      width: 0.42,
      height: 0.12,
    });
    b.stations.push({
      kind: 'crash',
      command,
      action,
      bounds: {
        min: [CONSOLE.x - 0.1, 0.98, at - 0.25],
        max: [CONSOLE.x + 0.15, 1.44, at + 0.25],
      },
    });
  });

  const sign: Vec3 = [edge - 3.4, 2.4, WAY.from - 1];
  for (const side of [-1.8, 1.8])
    b.box('lab-graphite', [sign[0] + side, 1.3, sign[2] + 0.13], [0.1, 2.6, 0.1]);
  b.sign({
    text: 'PRUEBAS DE CHOQUE',
    subtitle: 'Por aquí a la derecha',
    position: sign,
    rotation: [0, Math.PI, 0],
    width: 4.4,
    height: 1.2,
  });
}
