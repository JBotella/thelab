import { gearOutline, outerRadius, rootRadius } from '@/core/gear';
import { oriented, type Outline } from '@/core/outline';
import type { Shape } from '@/core/shapes';
import { box, height, placed } from '../building';
import { choice, length, quantity } from '../params';
import type { Interior, PartDefinition, PartParams } from '../types';

/** Lados con los que se dibuja un hueco redondo. */
const ROUND = 32;

interface Pattern {
  /** La pieza que sale, del alto que se pida. */
  readonly shape: (height: number) => Extract<Shape, { height: number }>;
  readonly piece: { readonly type: string; readonly params: PartParams };
  readonly hole: Outline;
  readonly depth: number;
  readonly interior: Omit<Interior, 'bottom'>;
}

function patternOf({ pattern, size, height: h, teeth }: PartParams): Pattern {
  const radius = size! / 2;
  const around = (r: number): Interior['profile'] => [
    [r, 0],
    [r, h!],
  ];
  if (pattern === 1) {
    const hole = Array.from({ length: ROUND }, (_, i): readonly [number, number] => {
      const angle = (i / ROUND) * 2 * Math.PI;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    });
    return {
      shape: (tall) => ({ kind: 'cylinder', radius, height: tall }),
      piece: { type: 'primitive.cylinder', params: { radius, height: h! } },
      ...{ hole, depth: size!, interior: { profile: around(radius) } },
    };
  }
  if (pattern === 2) {
    const gear = { teeth: teeth!, module: size! / (teeth! + 2) };
    // El ángulo de un engranaje crece hacia -Z.
    const hole = gearOutline(gear).map(
      ({ angle, radius: r }) => [Math.cos(angle) * r, Math.sin(angle) * -r] as const,
    );
    return {
      shape: (tall) => ({ kind: 'gear', ...gear, height: tall }),
      piece: { type: 'mechanics.gear', params: { ...gear, height: h! } },
      ...{ hole, depth: outerRadius(gear) * 2, interior: { profile: around(rootRadius(gear)) } },
    };
  }
  const [x, z] = [radius, radius / 2];
  return {
    shape: (tall) => ({ kind: 'box', width: size!, height: tall, depth: radius }),
    piece: { type: 'primitive.box', params: { width: size!, height: h!, depth: radius } },
    hole: [
      [-x, -z],
      [x, -z],
      [x, z],
      [-x, z],
    ],
    depth: radius,
    interior: {
      profile: around(Math.sqrt((size! * radius) / Math.PI)),
      rect: { width: size!, depth: radius },
    },
  };
}

const wallOf = ({ size, height: h }: PartParams) => Math.max(size! * 0.1, h! * 0.4);

export const mould: PartDefinition = {
  type: 'chemistry.mould',
  name: 'Molde',
  keywords: 'fundir colada verter metal lingote engranaje disco fabricar crisol',
  category: 'chemistry',
  params: [
    choice('pattern', 'Lo que sale', ['Lingote', 'Disco', 'Engranaje']),
    length('size', 'Tamaño de la pieza', 0.08, [0, 2]),
    { ...height(0.02), label: 'Grosor de la pieza' },
    { ...quantity('teeth', 'Dientes, si es un engranaje', '', 16, [8, 60]), integer: true },
  ],
  defaultMaterial: 'ceramic',
  shapes: (params) => {
    const { hole, depth } = patternOf(params);
    const [wall, h] = [wallOf(params), params.height!];
    const [x, z] = [params.size! / 2 + wall, depth / 2 + wall];
    const outline: Outline = [
      [-x, -z],
      [x, -z],
      [x, z],
      [-x, z],
    ];
    return [
      box(x * 2, wall, z * 2, [0, h / -2, 0]),
      placed(
        {
          kind: 'extrusion',
          outline: oriented(outline),
          holes: [oriented(hole, true)],
          height: h,
        },
        [0, wall / 2, 0],
      ),
    ];
  },
  chemical: (params) => {
    const { shape, piece, interior } = patternOf(params);
    const bottom = (wallOf(params) - params.height!) / 2;
    return { kind: 'mould', shape, piece, interior: { ...interior, bottom } };
  },
};
