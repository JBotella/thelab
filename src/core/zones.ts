import type { Bounds } from './geometry';
import { add, clamp, distance, scale, subtract, type Vec3 } from './math';

const EPSILON = 1e-6;
const AXES = [0, 1, 2] as const;

const contains = ({ min, max }: Bounds, point: Vec3) =>
  AXES.every((axis) => point[axis] >= min[axis] - EPSILON && point[axis] <= max[axis] + EPSILON);

/** Punto de las zonas más cercano al dado. */
export function nearestInZones(point: Vec3, zones: readonly Bounds[]): Vec3 {
  const inside = zones.map(({ min, max }): Vec3 => [
    clamp(point[0], min[0], max[0]),
    clamp(point[1], min[1], max[1]),
    clamp(point[2], min[2], max[2]),
  ]);
  return inside.reduce((best, candidate) =>
    distance(candidate, point) < distance(best, point) ? candidate : best,
  );
}

/** Tramo de `from + offset * t`, con t entre 0 y 1, que pasa por una zona. */
function crossing(from: Vec3, offset: Vec3, { min, max }: Bounds): [number, number] | null {
  let [enter, leave] = [0, 1];
  for (const axis of AXES) {
    const [low, high] = [min[axis] - EPSILON - from[axis], max[axis] + EPSILON - from[axis]];
    const step = offset[axis];
    if (Math.abs(step) < EPSILON) {
      if (low > 0 || high < 0) return null;
      continue;
    }
    const [a, b] = [low / step, high / step];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter <= leave ? [enter, leave] : null;
}

/**
 * Parte del camino `offset` que se puede recorrer sin salir de las zonas, que se comunican donde
 * se solapan. Vale empezar algo fuera, como sobre una pared. Null si el camino no las toca.
 */
export function reachInZones(from: Vec3, offset: Vec3, zones: readonly Bounds[]): number | null {
  const crossings = zones
    .map((zone) => crossing(from, offset, zone))
    .filter((interval) => interval !== null)
    .sort(([a], [b]) => a - b);
  if (crossings.length === 0) return null;
  let reached = crossings[0]![1];
  for (const [enter, leave] of crossings) {
    if (enter <= reached + EPSILON) reached = Math.max(reached, leave);
  }
  return reached;
}

/** Destino de un movimiento que no atraviesa paredes: al llegar a una, resbala por ella. */
export function moveInZones(from: Vec3, to: Vec3, zones: readonly Bounds[]): Vec3 {
  const offset = subtract(to, from);
  const reached = reachInZones(from, offset, zones);
  if (reached === 1) return to;
  const stop = add(from, scale(offset, reached ?? 0));
  const current = zones.filter((zone) => contains(zone, stop));
  return nearestInZones(to, current.length > 0 ? current : zones);
}
