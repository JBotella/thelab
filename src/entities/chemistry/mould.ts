import { gearOutline, outerRadius, rootRadius } from '@/core/gear';
import { deepestPoint, oriented, outlineArea, type Outline, type Point2 } from '@/core/outline';
import type { PlacedShape, Shape } from '@/core/shapes';
import { box, depth, height, placed, width } from '../building';
import { choice, length, quantity } from '../params';
import { outlineBounds, outlinesOf } from '../sketch';
import type { ChemicalModel, Interior, PartDefinition, PartParams } from '../types';

/** Lados con los que se dibuja un hueco redondo. */
const ROUND = 32;

interface Pattern {
  /** La pieza que sale, del alto que se pida. */
  readonly shape: (height: number) => Extract<Shape, { height: number }>;
  readonly piece: { readonly type: string; readonly params: PartParams };
  readonly hole: Outline;
  readonly deep: number;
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
      ...{ hole, deep: size!, interior: { profile: around(radius) } },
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
      ...{ hole, deep: outerRadius(gear) * 2, interior: { profile: around(rootRadius(gear)) } },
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
    deep: radius,
    interior: {
      profile: around(Math.sqrt((size! * radius) / Math.PI)),
      rect: { width: size!, depth: radius },
    },
  };
}

const wallOf = ({ size, height: h }: PartParams) => Math.max(size! * 0.1, h! * 0.4);

/** Un bloque con su suelo y un hueco. Lo que está en `cores` queda de pie dentro de él. */
function blockAround(
  hole: Outline,
  [wide, deep]: Point2,
  h: number,
  wall: number,
  cores: readonly Outline[] = [],
): PlacedShape[] {
  const [x, z] = [wide / 2 + wall, deep / 2 + wall];
  const outline: Outline = [
    [-x, -z],
    [x, -z],
    [x, z],
    [-x, z],
  ];
  const upright = (contour: Outline, holes: readonly Outline[]) =>
    placed({ kind: 'extrusion', outline: oriented(contour), holes, height: h }, [0, wall / 2, 0]);
  return [
    box(x * 2, wall, z * 2, [0, h / -2, 0]),
    upright(outline, [oriented(hole, true)]),
    ...cores.map((core) => upright(core, [])),
  ];
}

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
    const { hole, deep } = patternOf(params);
    const [wall, h] = [wallOf(params), params.height!];
    return blockAround(hole, [params.size!, deep], h, wall);
  },
  chemical: (params) => {
    const { shape, piece, interior } = patternOf(params);
    const bottom = (wallOf(params) - params.height!) / 2;
    return { kind: 'mould', shape, piece, interior: { ...interior, bottom } };
  },
};

interface Drawn {
  readonly outline: Outline;
  readonly holes: readonly Outline[];
  readonly size: Point2;
}
const drawings = new WeakMap<PartParams, { drawn: Drawn; model: ChemicalModel }>();

/** El contorno dibujado, con su centro en el del molde aunque la pieza gire por otro sitio. */
function centred(params: PartParams): Drawn {
  const { outline, holes } = outlinesOf(params, 'profile');
  const { center, size } = outlineBounds(outline);
  const moved = (ring: Outline): Outline =>
    ring.map(([x, z]) => [x - center[0], z - center[1]] as const);
  return { outline: moved(outline), holes: holes.map(moved), size };
}

const drawnWall = (h: number, [wide, deep]: Point2) =>
  Math.max(Math.max(wide, deep) * 0.1, h * 0.4);

/** Se pide en cada paso, y buscar por dónde se vierte cuesta: se recuerda. */
function drawingOf(params: PartParams) {
  const known = drawings.get(params);
  if (known) return known;
  const drawn = centred(params);
  const { outline, holes, size } = drawn;
  const h = params.height!;
  const radius = Math.sqrt(outlineArea(outline, holes) / Math.PI);
  const model: ChemicalModel = {
    kind: 'mould',
    shape: (tall) => ({ kind: 'extrusion', outline, holes, height: tall }),
    piece: { type: 'custom.profile', params },
    gate: deepestPoint(outline, holes),
    interior: {
      bottom: (drawnWall(h, size) - h) / 2,
      profile: [
        [radius, 0],
        [radius, h],
      ],
      rect: { width: size[0], depth: size[1] },
    },
  };
  const drawing = { drawn, model };
  drawings.set(params, drawing);
  return drawing;
}

/** El hueco lo dibuja el jugador, en la misma hoja que una pieza a medida. */
export const sketchMould: PartDefinition = {
  type: 'chemistry.sketch-mould',
  name: 'Molde a medida',
  keywords: 'fundir colada verter metal dibujar propio contorno fabricar crisol pieza',
  category: 'chemistry',
  params: [width(0.1), { ...height(0.015), label: 'Grosor de la pieza' }, depth(0.1)],
  defaultMaterial: 'ceramic',
  sketch: 'profile',
  shapes: (params) => {
    const { outline, holes, size } = drawingOf(params).drawn;
    const h = params.height!;
    return blockAround(outline, size, h, drawnWall(h, size), holes);
  },
  chemical: (params) => drawingOf(params).model,
};
