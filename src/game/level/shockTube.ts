import { IDENTITY, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { BASEMENT, CELLAR, ROOM_DOOR } from './dimensions';
import { ALONG_X, type LevelBuilder } from './LevelBuilder';
import { rigConsole } from './rigConsole';

const { floor: FLOOR } = BASEMENT;
/** El tubo de choque, en la segunda sala de debajo de los laboratorios: la onda corre hacia +X. */
export const SHOCK_TUBE = {
  y: FLOOR + 1.35,
  z: -15.5,
  /** x del principio, de la membrana y de la boca. */
  from: -1.5,
  membrane: 0.5,
  mouth: 3.9,
  /** m de medio lado del tubo, que es cuadrado. */
  half: 0.42,
  /** Cámara en la que va lo que se prueba. */
  chamber: [3.9, 5.6],
} as const;
const {
  y: Y,
  z: Z,
  from: FROM,
  membrane: MEMBRANE,
  mouth: MOUTH,
  half: HALF,
  chamber: CHAMBER,
} = SHOCK_TUBE;
const ROOM = CELLAR.rooms[1];

export const watchesShockTube = ([x, y, z]: Vec3): boolean =>
  y < 0 && x > ROOM.x[0] && x < ROOM.x[1] && z > CELLAR.z[0] && z < CELLAR.z[1];

const pane = (from: number, to: number, low: number, high: number, z: number): PlacedShape => ({
  shape: { kind: 'box', width: to - from, height: high - low, depth: 0.03 },
  position: [(from + to) / 2, (low + high) / 2, z],
  rotation: IDENTITY,
});
/** El costado del tubo y el de la cámara. */
export const SHOCK_TUBE_PANES: readonly PlacedShape[] = [
  pane(MEMBRANE + 0.06, MOUTH - 0.06, Y - HALF, Y + HALF, Z + HALF),
  pane(CHAMBER[0] + 0.08, CHAMBER[1], FLOOR + 0.02, FLOOR + 2.4, Z + 0.95),
];

export function buildShockTube(b: LevelBuilder): void {
  // La parte a presión, cerrada; y la otra, con el costado de cristal.
  b.cylinder('lab-red', [(FROM + MEMBRANE) / 2, Y, Z], 0.5, MEMBRANE - FROM, ALONG_X);
  b.cylinder('lab-graphite', [FROM + 0.05, Y, Z], 0.56, 0.1, ALONG_X);
  b.box('lab-graphite', [MEMBRANE, Y, Z], [0.1, 1.16, 1.16]);
  const middle = (MEMBRANE + MOUTH) / 2;
  const long = MOUTH - MEMBRANE;
  for (const side of [-1, 1])
    b.box('steel', [middle, Y + side * (HALF + 0.04), Z], [long - 0.1, 0.08, HALF * 2 + 0.14]);
  b.box('lab-graphite', [middle, Y, Z - HALF - 0.02], [long - 0.1, HALF * 2, 0.06]);
  for (const x of [-1, 0.1, 1.5, 3])
    b.box('lab-graphite', [x, (FLOOR + Y - 0.52) / 2, Z], [0.16, Y - 0.52 - FLOOR, 0.7]);
  // El marco de la boca, hasta el suelo.
  for (const side of [-1, 1]) {
    b.box('lab-petrol', [MOUTH, FLOOR + 1.2, Z + side * 0.72], [0.12, 2.4, 0.5]);
    const [low, high] = side < 0 ? [FLOOR, Y - HALF - 0.02] : [Y + HALF + 0.02, FLOOR + 2.4];
    b.box('lab-petrol', [MOUTH, (low + high) / 2, Z], [0.12, high - low, 0.94]);
  }
  b.box(
    'lab-petrol',
    [(CHAMBER[0] + CHAMBER[1]) / 2 + 0.06, FLOOR + 1.2, Z - 0.94],
    [CHAMBER[1] - CHAMBER[0] - 0.14, 2.4, 0.06],
  );
  rigConsole(b, 'shockTube', [1.2, FLOOR, Z + 1.85], 'south', [
    ['DISPARAR', 'fire', 'Romper la membrana'],
    ['PRESIÓN', 'pressure', 'Cambiar la presión'],
    ['GAS', 'gas', 'Cambiar el gas que empuja'],
    ['BLANCO', 'target', 'Cambiar lo que recibe la onda'],
  ]);
  b.sign({
    text: 'ONDAS DE CHOQUE',
    subtitle: 'El aire, convertido en un martillo',
    position: [1.6, FLOOR + 2.6, CELLAR.z[0] + 0.05],
    rotation: [0, 0, 0],
    width: 4,
    height: 0.8,
  });
  b.sign({
    text: 'ONDAS DE CHOQUE',
    position: [CELLAR.doors[1], FLOOR + ROOM_DOOR.height + 0.3, CELLAR.hall[1] + 0.06],
    rotation: [0, 0, 0],
    width: 2.4,
    height: 0.36,
  });
}
