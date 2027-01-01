import { IDENTITY, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { buildConsole, type ConsoleButton } from './console';
import { BASEMENT, CELLAR } from './dimensions';
import { ALONG_X, ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';
import type { CannonCommand } from './types';

const FLOOR = BASEMENT.floor;
const [WEST, EAST] = CELLAR.rooms[2].x;
const NORTH = CELLAR.z[0];
/** Centro de la sala, a lo ancho. */
const CENTER = (WEST + EAST) / 2;
/** Los dos cañones del sótano, uno al lado del otro. Disparan hacia +X. */
export const CANNONS = {
  /** x de la culata y de la boca, y altura del eje. */
  from: 7.3,
  to: 11.3,
  y: FLOOR + 1.25,
  lanes: { rail: NORTH + 2.2, coil: NORTH + 0.95 },
  /** x de las tres dianas de cada calle. */
  targets: [14.5, 15.8, 17.1] as readonly number[],
} as const;
export type CannonKind = keyof typeof CANNONS.lanes;
/** Alto de una diana, y el banco en el que se apoyan. */
export const TARGET_SIZE = 0.5;
const BENCH = CANNONS.y - TARGET_SIZE * 0.64;
/** Mampara entre quien mira y las calles. */
const SCREEN = NORTH + 2.95;

/** El cristal de la mampara: lo dibuja la vista, muy claro. */
export const CANNON_PANE = {
  shape: { kind: 'box', width: EAST - WEST - 0.1, height: 1.4, depth: 0.05 },
  position: [CENTER, FLOOR + 1.5, SCREEN],
  rotation: IDENTITY,
} as const satisfies PlacedShape;

export const watchesCannons = ([x, y, z]: Vec3): boolean => y < -0.5 && x > WEST && z < CELLAR.z[1];

const command =
  (name: CannonCommand, action: string): ConsoleButton['station'] =>
  (bounds) => ({ kind: 'cannon', command: name, action, bounds });
const BUTTONS: readonly ConsoleButton[] = [
  { text: 'DISPARAR', material: 'lab-red', station: command('fire', 'Cargar y disparar') },
  { text: 'CAÑÓN', station: command('which', 'Elegir el de raíl, el de bobinas o los dos') },
  { text: 'ENERGÍA −', station: command('less', 'La mitad de energía') },
  { text: 'ENERGÍA +', station: command('more', 'El doble de energía') },
  { text: 'DIANAS', station: command('targets', 'Poner otras dianas') },
  { text: 'AJUSTES', station: command('settings', 'Ajustarlos a tu gusto') },
];

export function buildCannons(b: LevelBuilder): void {
  const { from, to, y, lanes, targets } = CANNONS;
  const [middle, long] = [(from + to) / 2, to - from];
  const stand = (z: number, top: number) => {
    for (const x of [from + 0.5, to - 0.5])
      b.box('lab-graphite', [x, (FLOOR + top) / 2, z], [0.3, top - FLOOR, 0.34]);
    b.box('lab-graphite', [middle, top - 0.05, z], [long + 0.1, 0.1, 0.42]);
  };
  // El de raíl: dos barras de cobre, sujetas por marcos para que no se separen.
  const { rail, coil } = lanes;
  stand(rail, y - 0.17);
  for (const side of [-1, 1]) b.box('copper', [middle, y, rail + side * 0.05], [long, 0.07, 0.045]);
  for (let i = 0; i <= 10; i++) {
    const x = from + 0.12 + (i * (long - 0.24)) / 10;
    for (const up of [-1, 1])
      b.box('lab-safety', [x, y + up * 0.095, rail], [0.09, 0.06, 0.34], DECOR);
    for (const side of [-1, 1])
      b.box('lab-safety', [x, y, rail + side * 0.13], [0.08, 0.13, 0.06], DECOR);
  }
  // Las bobinas: las dibuja la vista, que las enciende de una en una.
  stand(coil, y - 0.17);

  // El banco de condensadores, detrás de las culatas, con sus cables.
  for (let i = 0; i < 4; i++)
    for (const level of [0, 1]) {
      const at: Vec3 = [from - 0.55, FLOOR + 0.42 + level * 0.84, NORTH + 0.63 + i * 0.64];
      b.box('lab-petrol', at, [0.6, 0.78, 0.56]);
      for (const side of [-1, 1])
        b.cylinder('copper', [at[0], at[1] + 0.41, at[2] + side * 0.14], 0.03, 0.05, DECOR);
    }
  for (const z of Object.values(lanes))
    for (const side of [-1, 1])
      b.cylinder('copper', [from - 0.13, y, z + side * 0.05], 0.022, 0.28, {
        ...ALONG_X,
        ...DECOR,
      });

  // Banco de las dianas, y arena al fondo.
  const [first, last] = [targets[0]! - 0.5, targets.at(-1)! + 0.7];
  const wide = rail - coil + 0.9;
  const center = (rail + coil) / 2;
  b.box('steel', [(first + last) / 2, BENCH - 0.03, center], [last - first, 0.06, wide]);
  for (const x of [first + 0.15, last - 0.15])
    for (const side of [-1, 1])
      b.box(
        'lab-graphite',
        [x, (FLOOR + BENCH - 0.06) / 2, center + side * (wide / 2 - 0.1)],
        [0.1, BENCH - 0.06 - FLOOR, 0.1],
      );
  b.box('wood', [EAST - 0.5, FLOOR + 1.1, center], [0.8, 2.2, wide + 0.3]);
  // Metros desde la boca.
  for (let metres = 1; metres <= 5; metres++)
    b.box('lab-line', [to + metres, FLOOR + 0.003, center], [0.05, 0.008, wide], DECOR);

  b.box('concrete', [CENTER, FLOOR + 0.4, SCREEN], [EAST - WEST, 0.8, 0.14]);
  b.box('lab-graphite', [CENTER, FLOOR + 2.24, SCREEN], [EAST - WEST, 0.08, 0.12]);
  for (let i = 0; i <= 4; i++)
    b.box(
      'lab-graphite',
      [WEST + 0.05 + (i * (EAST - WEST - 0.1)) / 4, FLOOR + 1.5, SCREEN],
      [0.08, 1.42, 0.1],
    );

  buildConsole(b, [middle, FLOOR, SCREEN + 0.4], 'south', BUTTONS);
  b.sign({
    text: 'CAÑONES ELÉCTRICOS',
    subtitle: 'Delante, el de raíl; detrás, el de bobinas',
    position: [middle, FLOOR + 2.45, NORTH + 0.05],
    rotation: [0, 0, 0],
    width: 3.2,
    height: 0.66,
  });
  b.cylinder('lab-graphite', [from - 0.55, FLOOR + 1.85, center], 0.03, 2.2, {
    ...ALONG_Z,
    ...DECOR,
  });
}
