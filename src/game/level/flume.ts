import { IDENTITY, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { ANNEX } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { rigConsole } from './rigConsole';

/**
 * Canal de olas de «Grandes ensayos», junto a la pared del este. El agua va de la pala, al norte, a la
 * playa, al sur. Las distancias a lo largo se cuentan desde la pala.
 */
export const FLUME = {
  x: -28.9,
  /** z de la pala. */
  from: -45,
  long: 14,
  wide: 1.2,
  /** Altura de su fondo. */
  floor: 0.7,
  /** m de alto de los cristales. */
  high: 1.25,
  /** La cuesta: dónde empieza y dónde acaba, y la altura del llano de arriba. */
  slope: { from: 8, to: 11.5, rise: 0.42 },
  /** Compuerta de la presa. */
  gate: 4,
  /** El dique que protege el llano: dónde, y lo que sobresale. */
  wall: { at: 12, thick: 0.15, rise: 0.2 },
} as const;
const { x: X, from: FROM, long: LONG, wide: WIDE, floor: FLOOR, high: HIGH, slope: SLOPE } = FLUME;
const MIDDLE = FROM + LONG / 2;

export const watchesFlume = ([x, y, z]: Vec3): boolean =>
  y < ANNEX.height && x >= -33 && x < ANNEX.x[1] && z < -29 && z > ANNEX.z[0];

/** Un dique: m desde la pala a su centro, de grueso, y lo que sobresale. */
export interface Dike {
  readonly at: number;
  readonly thick: number;
  readonly rise: number;
}

/** Altura del fondo a esa distancia de la pala. */
export const flumeBed = (at: number, dike: Dike | null): number => {
  const { from, to, rise } = SLOPE;
  const ground = rise * Math.min(1, Math.max(0, (at - from) / (to - from)));
  return ground + (dike && Math.abs(at - dike.at) <= dike.thick / 2 ? dike.rise : 0);
};

export const FLUME_PANES: readonly PlacedShape[] = [-1, 1].map((side) => ({
  shape: { kind: 'box', width: 0.04, height: HIGH, depth: LONG },
  position: [X + (side * (WIDE + 0.06)) / 2, FLOOR + HIGH / 2, MIDDLE],
  rotation: IDENTITY,
}));

export function buildFlume(b: LevelBuilder): void {
  const wide = WIDE + 0.2;
  b.box('lab-petrol', [X, FLOOR - 0.06, MIDDLE], [wide, 0.12, LONG + 0.3]);
  for (let i = 0; i <= 5; i++)
    for (const side of [-1, 1])
      b.box(
        'lab-graphite',
        [X + side * (wide / 2 - 0.08), (FLOOR - 0.12) / 2, FROM + 0.1 + (i * (LONG - 0.2)) / 5],
        [0.12, FLOOR - 0.12, 0.12],
      );
  // Marco de arriba de los cristales.
  for (const side of [-1, 1])
    b.box(
      'lab-graphite',
      [X + (side * (WIDE + 0.06)) / 2, FLOOR + HIGH + 0.03, MIDDLE],
      [0.08, 0.06, LONG + 0.3],
    );
  for (const end of [FROM - 0.1, FROM + LONG + 0.1])
    b.box('lab-graphite', [X, FLOOR + (HIGH - 0.02) / 2, end], [wide - 0.02, HIGH - 0.02, 0.08]);
  // La cuesta y el llano.
  const { from, to, rise } = SLOPE;
  b.add(
    'concrete',
    { kind: 'wedge', width: WIDE - 0.01, height: rise, depth: to - from },
    [X, FLOOR + rise / 2, FROM + (from + to) / 2],
    { rotation: [0, Math.PI, 0] },
  );
  b.box(
    'concrete',
    [X, FLOOR + rise / 2, FROM + (to + LONG) / 2],
    [WIDE - 0.01, rise, LONG - to - 0.02],
  );
  // Metros en el marco.
  for (let metres = 1; metres < LONG; metres++)
    b.box(
      metres % 5 ? 'lab-line' : 'lab-safety',
      [X - (WIDE + 0.06) / 2 - 0.045, FLOOR + HIGH + 0.03, FROM + metres],
      [0.012, 0.05, 0.04],
      DECOR,
    );
  rigConsole(b, 'flume', [X - 1.5, 0, FROM + 1.6], 'west', [
    ['SOLTAR', 'start', 'Soltar el agua, o parar'],
    ['QUÉ', 'mode', 'Cambiar entre presa, oleaje y ola gigante'],
    ['ALTURA', 'size', 'Cambiar la altura del agua'],
    ['OBJETO', 'thing', 'Cambiar lo que se pone en el agua'],
    ['DIQUE', 'wall', 'Poner o quitar el dique'],
  ]);
  b.sign({
    text: 'CANAL DE OLAS',
    subtitle: 'Presas, oleaje y maremotos',
    position: [ANNEX.x[1] - 0.05, 4, MIDDLE],
    rotation: [0, -Math.PI / 2, 0],
    width: 4,
    height: 0.9,
  });
}
