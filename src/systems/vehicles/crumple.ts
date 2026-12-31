import { clamp, IDENTITY, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { CrumpleZone } from '@/entities/types';

/** Franjas en las que se reparte un extremo del coche: cada una se hunde por su lado. */
export const COLUMNS = 6;
/** m que puede asomar una franja respecto a la de al lado: la chapa tira de sus vecinas. */
const DRAGS = 0.14;

/** m que se ha hundido cada franja, de −X a +X. */
export type Dent = readonly number[];
export const WHOLE: Dent = Array<number>(COLUMNS).fill(0);

export const deepest = (dent: Dent) => Math.max(...dent);
export const lengthOfZone = ({ face, core }: CrumpleZone) => Math.abs(face - core);
/** m que puede hundirse: la chapa arrugada también ocupa. */
export const mostOf = (zone: CrumpleZone) => lengthOfZone(zone) * 0.86;
/** x del centro de una franja. */
export const columnAt = ({ half }: CrumpleZone, i: number) =>
  ((i + 0.5) / COLUMNS - 0.5) * 2 * half;

export interface Crushing {
  /** m/s que pierde el conjunto contra lo que tiene delante. */
  readonly loses: number;
  /** N·s de cada franja. */
  readonly impulses: readonly number[];
  readonly dent: Dent;
}

/**
 * Un paso de un extremo que se aplasta. Cede siempre con la misma fuerza, que no devuelve nada: lo
 * que recorre mientras cede es lo que alarga el golpe.
 *
 * `gaps`: m libres por delante de cada franja; `speed`: m/s a los que se acerca; `mass`: kg que hay
 * que parar; `force`: N de todo el extremo.
 */
export function crush(
  zone: CrumpleZone,
  dent: Dent,
  gaps: readonly number[],
  { speed, mass, force, dt }: { speed: number; mass: number; force: number; dt: number },
): Crushing | null {
  const most = mostOf(zone);
  const travel = speed * dt;
  if (speed <= 0) return null;
  const pushes = gaps.map((gap, i) =>
    travel <= gap || dent[i]! >= most
      ? 0
      : ((force / COLUMNS) * dt * (travel - Math.max(0, gap))) / travel,
  );
  const total = pushes.reduce((sum, one) => sum + one, 0);
  if (total <= 0) return null;
  const share = Math.min(1, (mass * speed) / total);
  const loses = (total * share) / mass;
  const goes = (speed - loses) * dt;
  const pressed = dent.map((deep, i) =>
    clamp(deep + Math.min(travel, Math.max(0, goes - gaps[i]!)), deep, most),
  );
  return { loses, impulses: pushes.map((one) => one * share), dent: drag(pressed) };
}

/** Cada franja arrastra a las de al lado. */
function drag(dent: readonly number[]): Dent {
  const next = [...dent];
  for (let i = 1; i < next.length; i++) next[i] = Math.max(next[i]!, next[i - 1]! - DRAGS);
  for (let i = next.length - 2; i >= 0; i--) next[i] = Math.max(next[i]!, next[i + 1]! - DRAGS);
  return next;
}

/** m que se ha hundido ese extremo a la altura de `x`. */
export function depthAt({ half }: CrumpleZone, dent: Dent, x: number): number {
  const at = clamp((x / (2 * half) + 0.5) * COLUMNS - 0.5, 0, COLUMNS - 1);
  const low = Math.min(COLUMNS - 2, Math.floor(at));
  return dent[low]! + (dent[low + 1]! - dent[low]!) * (at - low);
}

/** Dónde acaba un punto de la carrocería: la zona se encoge, y la chapa se arruga. */
export function warp(zone: CrumpleZone, dent: Dent, [x, y, z]: Vec3, folds = 0): Vec3 {
  const long = lengthOfZone(zone);
  const way = Math.sign(zone.face - zone.core);
  // De 0, donde empieza a ser rígido, a 1, en la punta.
  const out = ((z - zone.core) * way) / long;
  if (out <= 0) return [x, y, z];
  const deep = Math.min(depthAt(zone, dent, x), long * 0.94);
  const wave = Math.sin(out * 17 + x * 5) * 0.65 + Math.sin(x * 23 - out * 9) * 0.35;
  const lifts = folds * deep * 0.22 * wave * Math.min(1, out * 3);
  return [
    x * (1 + folds * deep * 0.25 * out),
    y + lifts,
    zone.core + (z - zone.core) * (1 - deep / long),
  ];
}

/** Las formas con las que choca un coche abollado: cajas más cortas donde se ha hundido. */
export function dentShapes(
  shapes: readonly PlacedShape[],
  zones: readonly { readonly zone: CrumpleZone; readonly dent: Dent }[],
): PlacedShape[] {
  return zones.reduce<PlacedShape[]>(
    (all, { zone, dent }) =>
      deepest(dent) === 0 ? all : all.flatMap((one) => dented(one, zone, dent)),
    [...shapes],
  );
}

function dented(placed: PlacedShape, zone: CrumpleZone, dent: Dent): PlacedShape[] {
  const { shape, position } = placed;
  const way = Math.sign(zone.face - zone.core);
  const isIn = (z: number) => (z - zone.core) * way > 1e-6;
  if (shape.kind !== 'box') {
    // Las ruedas y lo redondo no se acortan: se van hacia atrás.
    return isIn(position[2]) ? [{ ...placed, position: warp(zone, dent, position) }] : [placed];
  }
  const [near, far] = [
    position[2] - (way * shape.depth) / 2,
    position[2] + (way * shape.depth) / 2,
  ];
  if (!isIn(far)) return [placed];
  const cuts = Math.max(1, Math.round(shape.width / ((2 * zone.half) / COLUMNS)));
  const width = shape.width / cuts;
  return Array.from({ length: cuts }, (_, i) => {
    const x = position[0] - shape.width / 2 + (i + 0.5) * width;
    const [from, to] = [near, far].map((z) => warp(zone, dent, [x, 0, z])[2]) as [number, number];
    return {
      ...placed,
      rotation: placed.rotation ?? IDENTITY,
      shape: { ...shape, width, depth: Math.max(0.004, Math.abs(to - from)) },
      position: [x, position[1], (from + to) / 2] as const,
    };
  });
}
