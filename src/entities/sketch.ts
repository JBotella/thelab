import { curve, outlineFlaw, type Corner, type Outline, type Point2 } from '@/core/outline';
import type { PartParams } from './types';

/**
 * Lo que se dibuja de una pieza a medida, en m. X va a la derecha y Z abajo. Un perfil se ve desde
 * arriba y se le da grosor; uno de torno se ve de lado, y gira alrededor de X = 0.
 */
export type SketchKind = 'profile' | 'turned';

export interface Sketch {
  readonly corners: readonly Corner[];
  readonly holes: readonly SketchHole[];
  /** Por el primer agujero pasa un eje: la pieza se monta y gira por ahí. */
  readonly hub?: boolean;
}

export interface SketchHole {
  readonly center: Point2;
  readonly radius: number;
}

export const MAX_POINTS = 40;
export const MAX_HOLES = 8;
/** Lo más que se curva un lado, respecto a su largo: medio círculo. */
export const MAX_BULGE = 0.5;
/** m: menos no se puede fabricar ni manejar. */
export const MIN_SIZE = 0.005;
const HOLE_SIDES = 20;

const straight = (...points: Point2[]): Corner[] => points.map((at) => ({ at }));

/** Lo que sale si se coloca sin haber dibujado nada: una escuadra y una polea. */
export const DEFAULT_SKETCH: Readonly<Record<SketchKind, Sketch>> = {
  profile: {
    corners: straight(
      [-0.25, -0.25],
      [-0.1, -0.25],
      [-0.1, 0.1],
      [0.25, 0.1],
      [0.25, 0.25],
      [-0.25, 0.25],
    ),
    holes: [],
  },
  turned: {
    corners: straight(
      [0, -0.1],
      [0.3, -0.1],
      [0.3, -0.06],
      [0.24, -0.03],
      [0.24, 0.03],
      [0.3, 0.06],
      [0.3, 0.1],
      [0, 0.1],
    ),
    holes: [],
  },
};

const ellipse = ([x, z]: Point2, [rx, rz]: Point2): Outline =>
  Array.from({ length: HOLE_SIDES }, (_, i) => {
    const angle = (i / HOLE_SIDES) * 2 * Math.PI;
    return [x + Math.cos(angle) * rx, z + Math.sin(angle) * rz];
  });

export const holeOutline = ({ center, radius }: SketchHole): Outline =>
  ellipse(center, [radius, radius]);

function rangeOf(outline: Outline, axis: 0 | 1): [number, number] {
  const values = outline.map((point) => point[axis]);
  return [Math.min(...values), Math.max(...values)];
}

export function outlineBounds(outline: Outline): { center: Point2; size: Point2 } {
  const [[left, right], [top, bottom]] = [rangeOf(outline, 0), rangeOf(outline, 1)];
  return { center: [(left + right) / 2, (top + bottom) / 2], size: [right - left, bottom - top] };
}

/** Punto del dibujo que será el centro de la pieza, y sus medidas: ancho y fondo, o radio y alto. */
export function sketchFrame(sketch: Sketch, kind: SketchKind): { origin: Point2; size: Point2 } {
  const outline = curve(sketch.corners);
  const { center, size } = outlineBounds(outline);
  if (kind === 'turned') {
    return { origin: [0, center[1]], size: [rangeOf(outline, 0)[1], size[1]] };
  }
  return { origin: (sketch.hub && sketch.holes[0]?.center) || center, size };
}

/** Por qué no se puede hacer la pieza; null si se puede. */
export function sketchFlaw(sketch: Sketch, kind: SketchKind): string | null {
  const outline = curve(sketch.corners);
  const flaw = outlineFlaw(outline, sketch.holes.map(holeOutline));
  if (flaw) return flaw;
  if (kind === 'turned' && rangeOf(outline, 0)[0] < -1e-6) return 'Se sale al otro lado del eje.';
  return Math.min(...outlineBounds(outline).size) < MIN_SIZE ? 'Es demasiado estrecha.' : null;
}

/** Medidas de cada clase de pieza entre las que se reparte el dibujo. */
const SIZES = { profile: ['width', 'depth'], turned: ['radius', 'height'] } as const;

/**
 * El dibujo va en los parámetros, respecto a las medidas de la pieza: así estirarla, copiarla,
 * deshacer o guardarla es lo mismo que en cualquier otra. Las curvas van respecto a como se
 * dibujaron (`aspect`), y se estiran con lo demás.
 */
export function sketchParams(sketch: Sketch, kind: SketchKind): PartParams {
  const { origin, size } = sketchFrame(sketch, kind);
  const [wide, deep] = size;
  const place = ([x, z]: Point2) => [(x - origin[0]) / wide, (z - origin[1]) / deep] as const;
  const params: Record<string, number> = {
    [SIZES[kind][0]]: wide,
    [SIZES[kind][1]]: deep,
    aspect: deep / wide,
  };
  sketch.corners.forEach(({ at, round, bulge }, i) => {
    [params[`x${i}`], params[`z${i}`]] = place(at);
    if (round) params[`r${i}`] = round / wide;
    if (bulge) params[`b${i}`] = bulge;
  });
  sketch.holes.forEach(({ center, radius }, i) => {
    [params[`hx${i}`], params[`hz${i}`]] = place(center);
    params[`hw${i}`] = radius / wide;
    params[`hd${i}`] = radius / deep;
  });
  if (sketch.hub && sketch.holes.length > 0) params.hub = 1;
  return params;
}

function listOf<T>(limit: number, read: (i: number) => T | null): T[] {
  const list: T[] = [];
  for (let i = 0; i < limit; i++) {
    const item = read(i);
    if (item === null) break;
    list.push(item);
  }
  return list;
}

/** Con el dibujo de serie si la pieza no tiene ninguno. */
const drawnIn = (params: PartParams, kind: SketchKind): PartParams =>
  params.x0 === undefined ? { ...sketchParams(DEFAULT_SKETCH[kind], kind), ...params } : params;

/** Esquinas tal como se dibujaron, con la pieza de 1 m de ancho. */
const cornersIn = (drawn: PartParams, aspect: number) =>
  listOf(MAX_POINTS, (i): Corner | null => {
    const [x, z] = [drawn[`x${i}`], drawn[`z${i}`]];
    if (x === undefined || z === undefined) return null;
    return { at: [x, z * aspect], round: drawn[`r${i}`] ?? 0, bulge: drawn[`b${i}`] ?? 0 };
  });

const aspectOf = (drawn: PartParams, [wide, deep]: Point2) => drawn.aspect ?? deep / wide;

interface Outlines {
  readonly outline: Outline;
  readonly holes: readonly Outline[];
}

const known: Readonly<Record<SketchKind, WeakMap<PartParams, Outlines>>> = {
  profile: new WeakMap(),
  turned: new WeakMap(),
};

/** Contornos de una pieza con las medidas que tenga ahora. Se piden mucho: se recuerdan. */
export function outlinesOf(params: PartParams, kind: SketchKind): Outlines {
  const before = known[kind].get(params);
  if (before) return before;
  const drawn = drawnIn(params, kind);
  const [wide, deep] = SIZES[kind].map((key) => drawn[key]!) as unknown as Point2;
  const aspect = aspectOf(drawn, [wide, deep]);
  const outlines: Outlines = {
    outline: curve(cornersIn(drawn, aspect)).map(([x, z]): Point2 => [
      x * wide,
      (z * deep) / aspect,
    ]),
    holes: listOf(MAX_HOLES, (i): Outline | null => {
      const [x, z, w, d] = ['hx', 'hz', 'hw', 'hd'].map((key) => drawn[key + i]);
      if (x === undefined || z === undefined || !w || !d) return null;
      return ellipse([x * wide, z * deep], [w * wide, d * deep]);
    }),
  };
  known[kind].set(params, outlines);
  return outlines;
}

/** El dibujo de una pieza, para retocarlo. Lo redondo que se ha estirado vuelve a ser redondo. */
export function sketchOf(params: PartParams, kind: SketchKind): Sketch {
  const drawn = drawnIn(params, kind);
  const [wide, deep] = SIZES[kind].map((key) => drawn[key]!) as unknown as Point2;
  const aspect = aspectOf(drawn, [wide, deep]);
  return {
    corners: cornersIn(drawn, aspect).map(({ at: [x, z], round, bulge }) => ({
      at: [x * wide, (z * deep) / aspect],
      ...(round ? { round: round * wide } : {}),
      ...(bulge ? { bulge } : {}),
    })),
    holes: outlinesOf(params, kind).holes.map((hole) => {
      const { center, size } = outlineBounds(hole);
      return { center, radius: Math.min(...size) / 2 };
    }),
    ...(drawn.hub ? { hub: true } : {}),
  };
}

/** Los números de un dibujo guardado. Si está dañado, ninguno: sale el de serie. */
export function parseSketch(
  given: Readonly<Record<string, unknown>>,
  kind: SketchKind,
): PartParams {
  const isValid = (key: string, value: unknown) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return false;
    if (key === 'hub') return value === 1;
    if (key === 'aspect') return value > 1e-4 && value < 1e4;
    if (/^b\d{1,2}$/.test(key)) return Math.abs(value) <= MAX_BULGE;
    return /^(x|z|r|hx|hz|hw|hd)\d{1,2}$/.test(key) && Math.abs(value) <= 1 + 1e-9;
  };
  const numbers = Object.fromEntries(
    Object.entries(given).filter(([key, value]) => isValid(key, value)),
  ) as PartParams;
  if (numbers.x0 === undefined) return {};
  const [wide, deep] = SIZES[kind];
  const { outline, holes } = outlinesOf(
    { ...numbers, [wide]: 1, [deep]: numbers.aspect ?? 1 },
    kind,
  );
  const isBeyond = kind === 'turned' && rangeOf(outline, 0)[0] < -1e-6;
  return outlineFlaw(outline, holes) === null && !isBeyond ? numbers : {};
}
