import type { Bounds } from '@/core/geometry';
import { IDENTITY, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { buildConsole, type ConsoleButton } from './console';
import { ALONG_X, DECOR, type LevelBuilder } from './LevelBuilder';
import type { PressCommand } from './types';

/** Prensa hidráulica de «Grandes ensayos». `x` y `z`: su centro; es más larga a lo largo de Z. */
export const PRESS = {
  x: -37.5,
  z: -10.9,
  /** Medio plato. */
  half: { x: 1.3, z: 2.35 },
  /** Donde se apoya un coche, y el yunque para lo pequeño. */
  bed: 0.3,
  anvil: 1.2,
  /** Lo que baja del plato el punzón con el que se aprieta lo pequeño: así queda a la vista. */
  punch: 0.5,
  /** Altura de la cara de abajo del plato, arriba del todo. */
  top: 2.5,
  /** N: 2000 toneladas. */
  most: 19.62e6,
} as const;
/** Grosor del plato, y por dónde pasa la viga que aguanta los cilindros. */
export const HEAD = 0.55;
const BEAM = { from: 4.9, to: 5.8 } as const;
/** Columnas, a los lados del plato. */
const POST = { x: 1.75, z: 1.7 } as const;

/** Lo que mide de alto una pieza y, si no cabe en el yunque aunque sea baja, de ancho. */
interface Sized {
  readonly height: number;
  readonly wide?: number;
}
/** m de lado del yunque y del punzón. */
export const ANVIL_WIDE = 0.96;
const isSmall = ({ height, wide = 0 }: Sized) => height <= 1 && wide <= ANVIL_WIDE;
/** Sobre qué va una pieza: las pequeñas, en el yunque. */
export const supportOf = (one: Sized): number => (isSmall(one) ? PRESS.anvil : PRESS.bed);
/** m del plato a la cara que toca esa pieza. */
export const punchOf = (one: Sized): number => (isSmall(one) ? PRESS.punch : 0);

/** Cabe debajo del plato. */
export const fitsPress = ({ min, max }: Bounds): boolean =>
  max[0] - min[0] <= PRESS.half.x * 2 &&
  max[2] - min[2] <= PRESS.half.z * 2 &&
  max[1] - min[1] <= PRESS.top - PRESS.bed - 0.1;
/** Está encima de la bancada. */
export const isOnPress = ([x, y, z]: Vec3): boolean =>
  Math.abs(x - PRESS.x) < PRESS.half.x &&
  Math.abs(z - PRESS.z) < PRESS.half.z &&
  y > 0 &&
  y < PRESS.top + 0.5;

/** Dónde se deja lo que se saca: el centro de cada sitio, en el suelo, entre la prensa y la puerta. */
export const PRESS_OUT: readonly Vec3[] = [0, 1, 2].map((i) => [
  PRESS.x + 4.3 + i * 2.7,
  0,
  PRESS.z + 1.5,
]);

/** Pantallas: lo que salta no llega a quien mira. Las dibuja la vista, muy claras. */
const pane = (position: Vec3, width: number, depth: number): PlacedShape => ({
  shape: { kind: 'box', width, height: 2.5, depth },
  position,
  rotation: IDENTITY,
});
export const PRESS_PANES: readonly PlacedShape[] = [-1, 1].flatMap((side) => [
  pane([PRESS.x + side * 2.25, 1.35, PRESS.z], 0.05, PRESS.half.z * 2 + 0.24),
  pane([PRESS.x, 1.35, PRESS.z + side * (PRESS.half.z + 0.17)], 4.38, 0.05),
]);

/** m que puede medir de lado una pieza hecha a medida: mínimo, máximo y paso. */
export const PRESS_SIZES = [0.03, 1.5, 0.01] as const;

export const watchesPress = ([x, y, z]: Vec3): boolean =>
  y < 9 && Math.abs(x - PRESS.x) < 10.4 && Math.abs(z - PRESS.z) < 8;

const command =
  (name: PressCommand, action: string): ConsoleButton['station'] =>
  (bounds) => ({ kind: 'press', command: name, action, bounds });
const BUTTONS: readonly ConsoleButton[] = [
  { text: 'PRENSAR', material: 'lab-red', station: command('press', 'Bajar el plato') },
  { text: 'SUBIR', station: command('raise', 'Parar y subir el plato') },
  { text: 'PIEZA', station: command('piece', 'Cambiar lo que se aplasta') },
  { text: 'LA MÍA', station: command('mine', 'Aplastar una pieza tuya') },
  { text: 'QUITAR', station: command('out', 'Sacar tu pieza de la prensa, entera') },
  { text: 'AJUSTES', station: command('settings', 'Ajustarla a tu gusto') },
];

export function buildPress(b: LevelBuilder): void {
  const { x, z, half, bed } = PRESS;
  // La bancada.
  b.box('lab-graphite', [x, (bed - 0.06) / 2, z], [half.x * 2 + 1.5, bed - 0.06, half.z * 2 + 0.3]);
  b.box('steel', [x, bed - 0.03, z], [half.x * 2, 0.06, half.z * 2]);
  for (const side of [-1, 1]) {
    for (const way of [-1, 1])
      b.cylinder(
        'steel',
        [x + side * POST.x, BEAM.from / 2 + 0.1, z + way * POST.z],
        0.2,
        BEAM.from - 0.2,
      );
    b.box(
      'lab-safety',
      [x + side * (half.x + 0.72), 0.005, z],
      [0.1, 0.008, half.z * 2 + 1],
      DECOR,
    );
  }
  // La viga de arriba, con los cilindros y el depósito de aceite.
  b.box(
    'lab-petrol',
    [x, (BEAM.from + BEAM.to) / 2, z],
    [POST.x * 2 + 0.7, BEAM.to - BEAM.from, POST.z * 2 + 0.8],
  );
  for (const way of [-1, 1]) b.cylinder('lab-graphite', [x, 6.15, z + way * 1.1], 0.42, 0.7);
  b.cylinder('steel', [x, 6.1, z], 0.05, 1.3, { rotation: [Math.PI / 2, 0, 0], solid: false });
  b.box('lab-petrol', [x - 3.1, 0.7, z + 1.2], [1, 1.4, 1.8]);
  b.cylinder('lab-graphite', [x - 3.1, 1.62, z + 1.2], 0.25, 0.44);
  b.cylinder('steel', [x - 2.5, 0.12, z + 1.2], 0.05, 0.3, ALONG_X);
  // Los postes de las pantallas.
  for (const side of [-1, 1]) {
    for (const way of [-1, 1])
      b.box('lab-graphite', [x + side * 2.25, 1.35, z + way * (half.z + 0.17)], [0.1, 2.7, 0.1]);
  }

  buildConsole(b, [x + 3.5, 0, z - 3.1], 'east', BUTTONS);
  b.sign({
    text: 'PRENSA DE 2000 t',
    position: [x + POST.x + 0.35 + 0.09, (BEAM.from + BEAM.to) / 2, z],
    rotation: [0, Math.PI / 2, 0],
    width: 3.4,
    height: 0.62,
  });
}
