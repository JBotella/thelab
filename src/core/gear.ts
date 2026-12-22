/**
 * Geometría de engranajes rectos. El módulo es el tamaño del diente: dos engranajes encajan si
 * lo comparten. Radio primitivo = dientes × módulo / 2; es el que cuenta para la transmisión.
 */
export interface GearSize {
  readonly teeth: number;
  readonly module: number;
}

export const pitchRadius = ({ teeth, module }: GearSize) => (teeth * module) / 2;
export const outerRadius = (gear: GearSize) => pitchRadius(gear) + gear.module;
export const rootRadius = (gear: GearSize) => pitchRadius(gear) - 1.25 * gear.module;

/** Medio ancho del diente en la raíz y en la punta, en fracciones del paso. Deja algo de holgura. */
const ROOT_HALF_WIDTH = 0.3;
const TIP_HALF_WIDTH = 0.1;

/**
 * Contorno en polares, en sentido antihorario visto desde +Y. El primer diente está centrado en
 * el ángulo 0 (+X); un giro positivo alrededor de Y aumenta el ángulo.
 */
export function gearOutline(gear: GearSize): { angle: number; radius: number }[] {
  const pitch = (2 * Math.PI) / gear.teeth;
  const [root, tip] = [rootRadius(gear), outerRadius(gear)];
  return Array.from({ length: gear.teeth }, (_, tooth) => [
    { angle: (tooth - ROOT_HALF_WIDTH) * pitch, radius: root },
    { angle: (tooth - TIP_HALF_WIDTH) * pitch, radius: tip },
    { angle: (tooth + TIP_HALF_WIDTH) * pitch, radius: tip },
    { angle: (tooth + ROOT_HALF_WIDTH) * pitch, radius: root },
  ]).flat();
}

type Point = readonly [number, number];

const pointsOf = (gear: GearSize, turn: number, x: number): Point[] =>
  gearOutline(gear).map(({ angle, radius }) => [
    x + Math.cos(angle + turn) * radius,
    Math.sin(angle + turn) * radius,
  ]);

/** Cuánto se mete, como mucho, un vértice de un contorno dentro del otro. */
function deepest(points: readonly Point[], shape: readonly Point[]): number {
  let worst = 0;
  for (const [x, y] of points) {
    let inside = false;
    let near = Infinity;
    for (let i = 0; i < shape.length; i++) {
      const [x1, y1] = shape[i]!;
      const [x2, y2] = shape[(i + 1) % shape.length]!;
      const [dx, dy] = [x2 - x1, y2 - y1];
      if (y1 > y !== y2 > y && x < (dx * (y - y1)) / dy + x1) inside = !inside;
      const t = Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
      near = Math.min(near, Math.hypot(x - x1 - t * dx, y - y1 - t * dy));
    }
    if (inside) worst = Math.max(worst, near);
  }
  return worst;
}

/**
 * m que se meten los dientes de `a` y `b` unos en otros. `b` está a `distance` hacia el ángulo 0, y
 * cada uno girado lo suyo.
 */
export function toothOverlap(
  a: GearSize,
  turnA: number,
  b: GearSize,
  turnB: number,
  distance: number,
): number {
  if (distance >= outerRadius(a) + outerRadius(b)) return 0;
  const [shapeA, shapeB] = [pointsOf(a, turnA, 0), pointsOf(b, turnB, distance)];
  return Math.max(deepest(shapeA, shapeB), deepest(shapeB, shapeA));
}

export function gearArea(gear: GearSize): number {
  const outline = gearOutline(gear);
  return outline.reduce((area, { angle, radius }, i) => {
    const next = outline[(i + 1) % outline.length]!;
    return area + (radius * next.radius * Math.sin(next.angle - angle)) / 2;
  }, 0);
}
