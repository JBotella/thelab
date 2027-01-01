import { gearArea, outerRadius } from './gear';
import { lensExtent, lensVolume, triangleOf } from './lens';
import {
  add,
  dot,
  IDENTITY_TRANSFORM,
  invert,
  rotate,
  scale,
  type Quat,
  type Transform,
  type Vec3,
} from './math';
import { outlineArea, turnedVolume } from './outline';
import type { PlacedShape, Shape } from './shapes';
import { shellVolume, tubeRings } from './shell';

export interface Bounds {
  readonly min: Vec3;
  readonly max: Vec3;
}

/** Distancia a la que un rayo entra en la caja, o null si no la corta. */
export function enterBounds({ min, max }: Bounds, origin: Vec3, direction: Vec3): number | null {
  let [near, far] = [0, Infinity];
  for (let axis = 0; axis < 3; axis++) {
    const d = direction[axis]!;
    if (Math.abs(d) < 1e-9) {
      if (origin[axis]! < min[axis]! || origin[axis]! > max[axis]!) return null;
      continue;
    }
    const [a, b] = [(min[axis]! - origin[axis]!) / d, (max[axis]! - origin[axis]!) / d];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near;
}

export function volumeOf(shape: Shape): number {
  switch (shape.kind) {
    case 'box':
      return shape.width * shape.height * shape.depth;
    case 'sphere':
      return (4 / 3) * Math.PI * shape.radius ** 3;
    case 'cylinder':
      return Math.PI * shape.radius ** 2 * shape.height;
    case 'cone':
      return (Math.PI * shape.radius ** 2 * shape.height) / 3;
    case 'tube':
      return shellVolume(tubeRings(shape));
    case 'shell':
      return shellVolume(shape.rings);
    case 'gear':
      return gearArea(shape) * shape.height * frustum(shape.taper ?? 1);
    case 'wedge':
      return (shape.width * shape.height * shape.depth) / 2;
    case 'extrusion':
      return outlineArea(shape.outline, shape.holes) * shape.height;
    case 'revolution':
      return turnedVolume(shape.outline);
    case 'lens':
      return lensVolume(shape);
    case 'prism':
      return ((Math.sqrt(3) * shape.side ** 2) / 4) * shape.height;
  }
}

/** Volumen de un tronco de cono respecto al cilindro de su base. */
const frustum = (taper: number) => (1 + taper + taper * taper) / 3;

function shapeExtent(shape: Shape, [x, y, z]: Vec3): number {
  switch (shape.kind) {
    case 'box':
      return (
        (Math.abs(x) * shape.width + Math.abs(y) * shape.height + Math.abs(z) * shape.depth) / 2
      );
    case 'sphere':
      return shape.radius;
    case 'cylinder':
    case 'tube':
      return (Math.abs(y) * shape.height) / 2 + shape.radius * Math.hypot(x, z);
    case 'shell':
      return Math.max(...shape.rings.map((ring) => y * ring.y + ring.outer * Math.hypot(x, z)));
    case 'gear':
      return (Math.abs(y) * shape.height) / 2 + outerRadius(shape) * Math.hypot(x, z);
    case 'wedge':
      // Arista superior trasera o base completa, la que llegue más lejos.
      return (
        (Math.abs(x) * shape.width +
          Math.max(
            y * shape.height - z * shape.depth,
            Math.abs(z) * shape.depth - y * shape.height,
          )) /
        2
      );
    case 'extrusion':
      return (
        (Math.abs(y) * shape.height) / 2 +
        Math.max(...shape.outline.map(([px, pz]) => px * x + pz * z))
      );
    case 'revolution':
      return Math.max(...shape.outline.map(([r, py]) => r * Math.hypot(x, z) + py * y));
    case 'lens':
      return lensExtent(shape, [x, y, z]);
    case 'prism':
      return (
        (Math.abs(y) * shape.height) / 2 +
        Math.max(...triangleOf(shape.side).map(([px, pz]) => px * x + pz * z))
      );
    case 'cone':
      return Math.max(
        (y * shape.height) / 2,
        (-y * shape.height) / 2 + shape.radius * Math.hypot(x, z),
      );
  }
}

/** Distancia exacta desde el origen hasta el punto más lejano en una dirección unitaria. */
export function extentAlong(
  shapes: readonly PlacedShape[],
  rotation: Quat,
  direction: Vec3,
): number {
  const local = rotate(invert(rotation), direction);
  return Math.max(
    ...shapes.map(
      (placed) =>
        dot(placed.position, local) +
        shapeExtent(placed.shape, rotate(invert(placed.rotation), local)),
    ),
  );
}

const AXES: readonly Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

/** Caja envolvente alineada con los ejes. */
export function boundsOf(
  shapes: readonly PlacedShape[],
  { position, rotation }: Transform = IDENTITY_TRANSFORM,
): Bounds {
  const extents = (sign: 1 | -1) =>
    AXES.map((axis) => sign * extentAlong(shapes, rotation, scale(axis, sign))) as unknown as Vec3;
  return { min: add(position, extents(-1)), max: add(position, extents(1)) };
}

export function unionBounds(bounds: readonly Bounds[]): Bounds {
  const pick = (f: (...n: number[]) => number, key: keyof Bounds) =>
    [0, 1, 2].map((axis) => f(...bounds.map((b) => b[key][axis as 0]))) as unknown as Vec3;
  return { min: pick(Math.min, 'min'), max: pick(Math.max, 'max') };
}

/** La misma caja con ese margen por cada lado. */
export const padded = ({ min, max }: Bounds, by: number): Bounds => ({
  min: [min[0] - by, min[1] - by, min[2] - by],
  max: [max[0] + by, max[1] + by, max[2] + by],
});
export const boundsOverlap = (a: Bounds, b: Bounds): boolean =>
  a.min.every((from, axis) => from <= b.max[axis]! && b.min[axis]! <= a.max[axis]!);

export const centerOf = ({ min, max }: Bounds): Vec3 => scale(add(min, max), 0.5);
