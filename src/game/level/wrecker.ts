import { IDENTITY, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { ANNEX } from './dimensions';
import { ALONG_X, DECOR, type LevelBuilder } from './LevelBuilder';
import { rigConsole } from './rigConsole';

/** Bola de demolición de «Grandes ensayos». Oscila a lo largo de X y pega en el muro al pasar por abajo. */
export const WRECKER = {
  /** De donde cuelga, y m de cable hasta el centro de la bola. */
  pivot: [-40, 7.5, -28.7],
  cable: 6,
  /** El muro: la cara que recibe el golpe, su centro en z y sus medidas. */
  wall: { x: -39.5, z: -28.7, wide: 3, high: 2.7 },
} as const satisfies {
  pivot: Vec3;
  cable: number;
  wall: { x: number; z: number; wide: number; high: number };
};
const [X, TOP, Z] = WRECKER.pivot;
/** Mamparas entre quien mira y los cascotes. */
const SCREEN = {
  west: ANNEX.x[0] + 0.4,
  east: -33.4,
  south: -25.1,
  north: -31.2,
  high: 2.6,
} as const;

export const watchesWrecker = ([x, y, z]: Vec3): boolean =>
  y < ANNEX.height && x > ANNEX.x[0] && x < -33 && z > -31.4 && z < -20.4;

const pane = (position: Vec3, width: number, depth: number): PlacedShape => ({
  shape: { kind: 'box', width, height: SCREEN.high, depth },
  position,
  rotation: IDENTITY,
});
export const WRECKER_PANES: readonly PlacedShape[] = [
  pane(
    [(SCREEN.west + SCREEN.east) / 2, SCREEN.high / 2, SCREEN.south],
    SCREEN.east - SCREEN.west - 0.1,
    0.05,
  ),
  pane(
    [SCREEN.east, SCREEN.high / 2, (SCREEN.south + SCREEN.north) / 2],
    0.05,
    SCREEN.south - SCREEN.north - 0.1,
  ),
];

export function buildWrecker(b: LevelBuilder): void {
  // La viga de la que cuelga, entre dos pies.
  const [from, to] = [X - 2.7, X + 2.7];
  for (const x of [from, to]) {
    for (const way of [-1, 1])
      b.box('lab-safety', [x, TOP / 2 + 0.1, Z + way * 1.9], [0.22, TOP + 0.2, 0.22]);
    b.box('lab-safety', [x, TOP + 0.1, Z], [0.2, 0.24, 3.6]);
  }
  b.box('lab-safety', [X, TOP + 0.32, Z], [to - from + 0.5, 0.2, 0.3]);
  b.cylinder('lab-graphite', [X, TOP + 0.1, Z], 0.12, 0.5, { ...ALONG_X, ...DECOR });
  // Los postes de las mamparas y su raya en el suelo.
  const { west, east, south, north, high } = SCREEN;
  for (let i = 0; i <= 3; i++)
    b.box('lab-graphite', [west + (i * (east - west)) / 3, high / 2, south], [0.09, high, 0.09]);
  for (let i = 1; i <= 2; i++)
    b.box('lab-graphite', [east, high / 2, south + (i * (north - south)) / 2], [0.09, high, 0.09]);
  b.box('lab-safety', [(west + east) / 2, 0.004, south + 0.3], [east - west, 0.008, 0.1], DECOR);
  rigConsole(b, 'wrecker', [X + 2.2, 0, south + 0.75], 'south', [
    ['SOLTAR', 'fire', 'Soltar la bola, o volver a subirla'],
    ['PESO', 'mass', 'Cambiar lo que pesa la bola'],
    ['ALTURA', 'height', 'Cambiar desde qué altura cae'],
    ['MURO', 'wall', 'Cambiar de qué es el muro'],
    ['NUEVO', 'renew', 'Levantar otro muro igual'],
  ]);
  b.sign({
    text: 'BOLA DE DEMOLICIÓN',
    subtitle: 'De 100 kg a 2 toneladas',
    position: [ANNEX.x[0] + 0.05, 4.6, Z],
    rotation: [0, Math.PI / 2, 0],
    width: 4,
    height: 0.9,
  });
}
