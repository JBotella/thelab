import { sagOf, triangleOf } from '@/core/lens';
import { add, dot, scale, type Vec3 } from '@/core/math';
import { isInside, oriented } from '@/core/outline';
import type { Shape } from '@/core/shapes';

export interface Crossing {
  readonly distance: number;
  /** Hacia fuera de la forma. */
  readonly normal: Vec3;
}

/** m: lo más cerca que se busca, para no volver a encontrar la cara de la que sale el rayo. */
const SKIN = 1e-6;

interface Plane {
  readonly normal: Vec3;
  readonly offset: number;
}

const slabs = (x: number, y: number, z: number): Plane[] =>
  [1, -1].flatMap((side) => [
    { normal: [side, 0, 0] as Vec3, offset: x / 2 },
    { normal: [0, side, 0] as Vec3, offset: y / 2 },
    { normal: [0, 0, side] as Vec3, offset: z / 2 },
  ]);

function facesOf(shape: Shape): Plane[] | null {
  switch (shape.kind) {
    case 'box':
      return slabs(shape.width, shape.height, shape.depth);
    case 'wedge': {
      const { width, height, depth } = shape;
      const slope = Math.hypot(height, depth);
      const ramp: Plane = { normal: [0, depth / slope, height / slope], offset: 0 };
      return [...slabs(width, height, depth), ramp];
    }
    case 'prism': {
      // Cada cara está enfrente de un vértice, a media altura del radio que lo alcanza.
      const sides = triangleOf(shape.side).map(([x, z]): Plane => {
        const radius = Math.hypot(x, z);
        return { normal: [-x / radius, 0, -z / radius], offset: radius / 2 };
      });
      const ends = [1, -1].map((y): Plane => ({ normal: [0, y, 0], offset: shape.height / 2 }));
      return [...sides, ...ends];
    }
    default:
      return null;
  }
}

/** Primer cruce con un cuerpo de caras planas, entrando o saliendo. */
function crossFaces(faces: readonly Plane[], from: Vec3, direction: Vec3): Crossing | null {
  let enter: Crossing = { distance: -Infinity, normal: direction };
  let leave: Crossing = { distance: Infinity, normal: direction };
  for (const { normal, offset } of faces) {
    const speed = dot(normal, direction);
    const gap = offset - dot(normal, from);
    if (Math.abs(speed) < 1e-12) {
      if (gap < 0) return null;
      continue;
    }
    const distance = gap / speed;
    if (speed < 0 && distance > enter.distance) enter = { distance, normal };
    if (speed > 0 && distance < leave.distance) leave = { distance, normal };
  }
  if (enter.distance >= leave.distance) return null;
  if (enter.distance > SKIN) return enter;
  return leave.distance > SKIN ? leave : null;
}

/** Distancias a una esfera, o a un cilindro sin fin si `flat` quita la Y. */
function roots(from: Vec3, direction: Vec3, radius: number, flat = false): number[] {
  const [o, d] = [from, direction].map(([x, y, z]): Vec3 => [x, flat ? 0 : y, z]) as [Vec3, Vec3];
  const a = dot(d, d);
  if (a < 1e-12) return [];
  const half = dot(o, d);
  const inside = half * half - a * (dot(o, o) - radius * radius);
  if (inside < 0) return [];
  return [(-half - Math.sqrt(inside)) / a, (-half + Math.sqrt(inside)) / a];
}

function* curvedCrossings(shape: Shape, from: Vec3, direction: Vec3): Generator<Crossing> {
  const at = (distance: number) => add(from, scale(direction, distance));
  switch (shape.kind) {
    case 'extrusion': {
      const half = shape.height / 2;
      const holes = shape.holes.map((hole) => oriented(hole, true));
      for (const ring of [oriented(shape.outline), ...holes]) {
        for (const [i, a] of ring.entries()) {
          const b = ring[(i + 1) % ring.length]!;
          const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
          const side = Math.hypot(dx, dz);
          const normal: Vec3 = [dz / side, 0, -dx / side];
          const distance =
            dot([a[0] - from[0], 0, a[1] - from[2]], normal) / dot(direction, normal);
          if (!Number.isFinite(distance)) continue;
          const [x, y, z] = at(distance);
          const along = ((x - a[0]) * dx + (z - a[1]) * dz) / (side * side);
          if (Math.abs(y) <= half && along >= 0 && along <= 1) yield { distance, normal };
        }
      }
      for (const side of [1, -1]) {
        const distance = (side * half - from[1]) / direction[1];
        if (!Number.isFinite(distance)) continue;
        const [x, , z] = at(distance);
        const inHole = holes.some((hole) => isInside([x, z], hole));
        if (!inHole && isInside([x, z], shape.outline)) yield { distance, normal: [0, side, 0] };
      }
      return;
    }
    case 'sphere':
      for (const distance of roots(from, direction, shape.radius)) {
        yield { distance, normal: scale(at(distance), 1 / shape.radius) };
      }
      return;
    case 'cylinder':
    case 'lens': {
      const { radius } = shape;
      const half = (shape.kind === 'lens' ? shape.edge : shape.height) / 2;
      for (const distance of roots(from, direction, radius, true)) {
        const [x, y, z] = at(distance);
        if (Math.abs(y) <= half) yield { distance, normal: [x / radius, 0, z / radius] };
      }
      for (const side of [1, -1]) {
        if (shape.kind === 'cylinder') {
          const distance = (side * half - from[1]) / direction[1];
          if (!Number.isFinite(distance)) continue;
          const [x, , z] = at(distance);
          if (Math.hypot(x, z) <= radius) yield { distance, normal: [0, side, 0] };
          continue;
        }
        const { curvature } = shape;
        const center: Vec3 = [0, side * (half + sagOf(shape) - curvature), 0];
        const start = add(from, scale(center, -1));
        for (const distance of roots(start, direction, Math.abs(curvature))) {
          const point = add(start, scale(direction, distance));
          // De la esfera solo es cara el casquete que mira hacia ese lado, dentro del borde.
          const facing = point[1] * side * Math.sign(curvature) > 0;
          if (!facing || Math.hypot(point[0], point[2]) > radius) continue;
          yield { distance, normal: scale(point, 1 / curvature) };
        }
      }
    }
  }
}

/** Dónde cruza un rayo la superficie de una forma; null si no la toca o no se sabe seguir en ella. */
export function crossShape(shape: Shape, from: Vec3, direction: Vec3): Crossing | null {
  const faces = facesOf(shape);
  if (faces) return crossFaces(faces, from, direction);
  let nearest: Crossing | null = null;
  for (const crossing of curvedCrossings(shape, from, direction)) {
    if (crossing.distance <= SKIN) continue;
    if (!nearest || crossing.distance < nearest.distance) nearest = crossing;
  }
  return nearest;
}
