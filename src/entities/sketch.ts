import { outlineFlaw, type Outline, type Point2 } from '@/core/outline';
import type { PartParams } from './types';

/** Lo que se dibuja de una pieza a medida, en m. Visto desde arriba: X a la derecha y Z abajo. */
export interface Sketch {
  readonly outline: Outline;
  readonly holes: readonly SketchHole[];
}

export interface SketchHole {
  readonly center: Point2;
  readonly radius: number;
}

export const MAX_POINTS = 40;
export const MAX_HOLES = 8;
/** m: menos no se puede fabricar ni manejar. */
export const MIN_SIZE = 0.005;
const HOLE_SIDES = 20;

/** Una escuadra: es lo que sale si se coloca sin haber dibujado nada. */
export const DEFAULT_SKETCH: Sketch = {
  outline: [
    [-0.25, -0.25],
    [-0.1, -0.25],
    [-0.1, 0.1],
    [0.25, 0.1],
    [0.25, 0.25],
    [-0.25, 0.25],
  ],
  holes: [],
};

const ellipse = ([x, z]: Point2, [rx, rz]: Point2): Outline =>
  Array.from({ length: HOLE_SIDES }, (_, i) => {
    const angle = (i / HOLE_SIDES) * 2 * Math.PI;
    return [x + Math.cos(angle) * rx, z + Math.sin(angle) * rz];
  });

export const holeOutline = ({ center, radius }: SketchHole): Outline =>
  ellipse(center, [radius, radius]);

export function sketchBounds({ outline }: Sketch): { center: Point2; size: Point2 } {
  const [low, high] = [Math.min, Math.max].map((pick) =>
    [0, 1].map((axis) => pick(...outline.map((point) => point[axis as 0]))),
  ) as [number[], number[]];
  return {
    center: [(low[0]! + high[0]!) / 2, (low[1]! + high[1]!) / 2],
    size: [high[0]! - low[0]!, high[1]! - low[1]!],
  };
}

/** Por qué no se puede hacer la pieza; null si se puede. */
export function sketchFlaw(sketch: Sketch): string | null {
  const flaw = outlineFlaw(sketch.outline, sketch.holes.map(holeOutline));
  if (flaw) return flaw;
  return Math.min(...sketchBounds(sketch).size) < MIN_SIZE ? 'Es demasiado estrecha.' : null;
}

/**
 * El dibujo va en los parámetros, respecto al ancho y al fondo de la pieza: así estirarla,
 * copiarla, deshacer o guardarla es lo mismo que en cualquier otra.
 */
export function sketchParams(sketch: Sketch): PartParams {
  const { center, size } = sketchBounds(sketch);
  const [width, depth] = size;
  const place = ([x, z]: Point2) => [(x - center[0]) / width, (z - center[1]) / depth] as const;
  return Object.fromEntries([
    ['width', width],
    ['depth', depth],
    ...sketch.outline.flatMap((point, i) => {
      const [x, z] = place(point);
      return [
        [`x${i}`, x],
        [`z${i}`, z],
      ];
    }),
    ...sketch.holes.flatMap((hole, i) => {
      const [x, z] = place(hole.center);
      return [
        [`hx${i}`, x],
        [`hz${i}`, z],
        [`hw${i}`, hole.radius / width],
        [`hd${i}`, hole.radius / depth],
      ];
    }),
  ]) as PartParams;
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

/** Contornos de una pieza con las medidas que tenga ahora. */
export function outlinesOf(params: PartParams): { outline: Outline; holes: readonly Outline[] } {
  // Sin dibujo, el de serie, con las mismas medidas.
  const drawn = params.x0 === undefined ? { ...sketchParams(DEFAULT_SKETCH), ...params } : params;
  const [width, depth] = [drawn.width!, drawn.depth!];
  return {
    outline: listOf(MAX_POINTS, (i): Point2 | null => {
      const [x, z] = [drawn[`x${i}`], drawn[`z${i}`]];
      return x === undefined || z === undefined ? null : [x * width, z * depth];
    }),
    holes: listOf(MAX_HOLES, (i): Outline | null => {
      const [x, z, w, d] = ['hx', 'hz', 'hw', 'hd'].map((key) => drawn[key + i]);
      if (x === undefined || z === undefined || !w || !d) return null;
      return ellipse([x * width, z * depth], [w * width, d * depth]);
    }),
  };
}

/** El dibujo de una pieza, para retocarlo. Un agujero estirado vuelve a ser redondo. */
export function sketchOf(params: PartParams): Sketch {
  const { outline, holes } = outlinesOf(params);
  return {
    outline,
    holes: holes.map((hole) => {
      const { center, size } = sketchBounds({ outline: hole, holes: [] });
      return { center, radius: Math.min(...size) / 2 };
    }),
  };
}

/** Los números de un dibujo guardado. Si está dañado, ninguno: sale el de serie. */
export function parseSketch(given: Readonly<Record<string, unknown>>): PartParams {
  const numbers = Object.fromEntries(
    Object.entries(given).filter(
      ([key, value]) =>
        /^(x|z|hx|hz|hw|hd)\d{1,2}$/.test(key) && typeof value === 'number' && Math.abs(value) <= 1,
    ),
  ) as PartParams;
  if (numbers.x0 === undefined) return {};
  const { outline, holes } = outlinesOf({ ...numbers, width: 1, depth: 1 });
  return outlineFlaw(outline, holes) === null ? numbers : {};
}
