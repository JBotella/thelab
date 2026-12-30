import type { Vec3 } from '@/core/math';
import { box, forwards, height, terminal, width } from '../building';
import { choice, quantity } from '../params';
import type { PartDefinition, Port } from '../types';

/** Entradas y salidas, en el orden de sus parejas. La primera, la batería, es la que las une. */
export const BOARD_LINES = [
  { id: 'battery', name: 'Batería', at: [-1.5, 1] },
  { id: 'sun', name: 'Sol', at: [-1.5, 0] },
  { id: 'wind', name: 'Viento', at: [-0.5, 0] },
  { id: 'water', name: 'Agua', at: [0.5, 0] },
  { id: 'steam', name: 'Vapor', at: [1.5, 0] },
  { id: 'out1', name: 'Salida 1', at: [-0.5, 1] },
  { id: 'out2', name: 'Salida 2', at: [0.5, 1] },
  { id: 'out3', name: 'Salida 3', at: [1.5, 1] },
] as const;
export const BOARD_SOURCES = 4;

const DEPTH = 0.2;
/** Partes de su alto a las que están las dos filas de bornes, y de su ancho entre dos parejas. */
const ROWS = [-0.13, -0.33] as const;
const APART = 0.24;

/** Dónde está cada pareja, en su cara delantera. */
export const lineAt = (at: readonly [number, number], w: number, h: number): Vec3 => [
  at[0] * w * APART,
  h * ROWS[at[1] as 0 | 1],
  (w * DEPTH) / 2,
];

export const switchboard: PartDefinition = {
  type: 'electric.switchboard',
  name: 'Cuadro eléctrico',
  keywords:
    'panel distribucion casa autoconsumo energia renovable regulador carga contador automatico',
  category: 'electricity',
  params: [
    width(1),
    height(1.3),
    quantity('rating', 'Corriente máxima por salida', 'A', 40, [0.1, 1000]),
    choice('surplus', 'Salida 3', ['Como las demás', 'Solo con lo que sobra']),
  ],
  defaultMaterial: 'plastic-white',
  mount: 'weld',
  shapes: ({ width: w, height: h }) => [
    box(w!, h! * 0.94, w! * DEPTH, [0, h! * 0.03, 0]),
    box(w! * 1.04, h! * 0.06, w! * DEPTH * 1.6, [0, h! * -0.47, 0]),
  ],
  electrical: ({ width: w, height: h, rating, surplus }) => {
    const size = w! * 0.02;
    const pairs = BOARD_LINES.map(({ id, name, at }): Port => {
      const [x, y, z] = lineAt(at, w!, h!);
      return forwards([
        terminal(`${id}+`, `${name} +`, [x - w! * 0.05, y, z], size),
        terminal(`${id}-`, `${name} −`, [x + w! * 0.05, y, z], size),
      ]);
    });
    const [[plus, minus], ...others] = pairs as [Port, ...Port[]];
    return {
      // Primero, las parejas tal cual; después, por dónde se une cada una a la batería.
      ports: [
        ...pairs,
        ...others.map(([a], i): Port => (i < BOARD_SOURCES ? [a, plus] : [plus, a])),
        ...others.map(([, b]): Port => [b, minus]),
      ],
      model: { kind: 'switchboard', rating: rating!, surplus: surplus === 1 },
    };
  },
  apparatus: () => ({ kind: 'switchboard' }),
  panel: ({ width: w, height: h }) => ({
    position: [0, h! * 0.24, (w! * DEPTH) / 2 + 0.001],
    width: w! * 0.92,
    height: h! * 0.46,
    fine: true,
  }),
  failure: { notice: 'ha saltado: se le pedía demasiada corriente', repair: 'Rearmar' },
};
