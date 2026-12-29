import {
  add,
  compose,
  cross,
  dot,
  IDENTITY,
  scale,
  subtract,
  ZERO,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { MagnetModel } from '@/entities/magnets';

/** T·m/A. */
export const MU0 = 4e-7 * Math.PI;
const K = MU0 / (4 * Math.PI);

/** Polo de un imán, en el mundo. `strength` en A·m: positiva, el norte. */
export interface Pole {
  readonly at: Vec3;
  readonly strength: number;
  /** m por debajo de los que ya se está dentro del imán. */
  readonly core: number;
}

/** Cómo de adentro está cada polo, respecto al radio y al largo. */
const SETBACK = { radius: 0.5, length: 0.35 } as const;

/** Un imán alargado se comporta, visto desde fuera, como dos polos algo metidos en sus extremos. */
export function polesOf(model: MagnetModel, pose: Transform): readonly [Pole, Pole] {
  const { center, axis, length, radius, remanence } = model;
  const back = Math.min(SETBACK.radius * radius, SETBACK.length * length);
  const apart = length - 2 * back;
  // El momento es el que da su volumen: así de lejos el campo es exacto.
  const moment = (remanence / MU0) * Math.PI * radius ** 2 * length;
  const end = (side: 1 | -1): Pole => ({
    at: compose(pose, {
      position: add(center, scale(axis, (side * apart) / 2)),
      rotation: IDENTITY,
    }).position,
    strength: (side * moment) / apart,
    core: back,
  });
  return [end(1), end(-1)];
}

/** T en un punto. */
export function fieldOf(poles: readonly Pole[], point: Vec3): Vec3 {
  let [x, y, z] = [0, 0, 0];
  for (const { at, strength, core } of poles) {
    const [dx, dy, dz] = [point[0] - at[0], point[1] - at[1], point[2] - at[2]];
    const r = Math.max(Math.hypot(dx, dy, dz), core);
    const share = (K * strength) / r ** 3;
    x += share * dx;
    y += share * dy;
    z += share * dz;
  }
  return [x, y, z];
}

/**
 * N que un polo hace sobre otro. Más cerca que cuando se tocan los imanes ya no crece, y es la misma
 * en los dos: si no, un par de imanes pegados se empujaría solo.
 */
export function pullBetween(on: Pole, from: Pole): Vec3 {
  const away = subtract(on.at, from.at);
  const r = Math.max(Math.hypot(...away), on.core + from.core);
  return scale(away, (K * on.strength * from.strength) / r ** 3);
}

/**
 * Un trozo de hierro se vuelve imán al acercarle uno, y lo atrae como si al otro lado de su cara
 * hubiera un reflejo suyo con los polos cambiados. Eso es exacto para una plancha grande; una pieza
 * pequeña refleja menos, y de lejos queda la fuerza que hace un imán sobre una bola de hierro.
 *
 * `point`: lo más cercano del hierro. `size`: radio de una bola con su mismo volumen. Devuelve los
 * N que recibe cada polo; al hierro le toca lo mismo al revés, en `point`.
 */
export function ironPull(
  poles: readonly Pole[],
  center: Vec3,
  point: Vec3,
  size: number,
): { point: Vec3; force: Vec3 }[] {
  const toward = subtract(center, point);
  const gap = Math.hypot(...toward);
  if (gap < 1e-6) return [];
  const normal = scale(toward, 1 / gap);
  const mirrored = poles.map(({ at, strength, core }): Pole => {
    const height = Math.max(dot(subtract(at, point), normal), core);
    return { at: add(at, scale(normal, -2 * height)), strength: -strength, core };
  });
  // Lo refleja sobre todo el polo que tiene delante.
  const away = Math.min(...poles.map(({ at }) => Math.hypot(...subtract(at, point)))) + size;
  const share = 1 / (1 + (away / size) ** 3 / 32);
  return poles.map((pole) => ({
    point: pole.at,
    force: scale(
      mirrored.reduce((sum, other) => add(sum, pullBetween(pole, other)), ZERO),
      share,
    ),
  }));
}

/** T alrededor de un hilo recto por el que pasan `current` A de `from` a `to`. */
export function wireField(
  from: Vec3,
  to: Vec3,
  current: number,
  radius: number,
  point: Vec3,
): Vec3 {
  const along = subtract(to, from);
  const length = Math.hypot(...along);
  const axis = scale(along, 1 / length);
  const start = subtract(point, from);
  const s = dot(start, axis);
  const out = subtract(start, scale(axis, s));
  const distance = Math.max(Math.hypot(...out), radius);
  const ends = s / Math.hypot(s, distance) + (length - s) / Math.hypot(length - s, distance);
  const size = (K * current * ends) / distance;
  const turn = cross(axis, out);
  const wide = Math.hypot(...turn);
  return wide < 1e-9 ? ZERO : scale(turn, size / wide);
}

/** S/m de los metales que frenan a un imán. */
export const CONDUCTIVITY: Readonly<Record<string, number>> = {
  copper: 5.8e7,
  aluminium: 3.5e7,
  gold: 4.1e7,
  brass: 1.6e7,
  zinc: 1.7e7,
  bronze: 0.9e7,
  tin: 0.9e7,
  lead: 0.48e7,
};

/**
 * N·s/m con los que un tubo de metal frena un imán que cae por dentro: su campo, al moverse, hace
 * girar corriente en la pared, y esa corriente lo empuja hacia atrás. Vale para un imán más corto
 * que el tubo; `wall` es el grosor y `radius` va hasta la mitad de la pared.
 */
export const tubeDrag = (
  moment: number,
  { radius, wall, conductivity }: { radius: number; wall: number; conductivity: number },
): number => ((45 / 1024) * ((MU0 * moment) ** 2 * conductivity * wall)) / radius ** 4;

/** A·m² */
export const momentOf = ({ remanence, radius, length }: MagnetModel): number =>
  (Math.abs(remanence) / MU0) * Math.PI * radius ** 2 * length;

/** T a los que el hierro ya no da más de sí. */
const SATURATION = 1.6;
/** Cuánto multiplica el campo un núcleo de hierro abierto por los dos lados. */
const CORE_GAIN = 25;

/** T equivalentes de una bobina: los de un imán de su tamaño que hiciera el mismo campo. */
export function coilRemanence(turns: number, current: number, length: number, core: boolean) {
  const bare = (MU0 * turns * current) / length;
  if (!core) return bare;
  const asked = bare * CORE_GAIN;
  return bare + SATURATION * Math.tanh(asked / SATURATION);
}

/** T del campo de la Tierra en España, en el laboratorio: el norte está al fondo de la nave. */
export const EARTH: Vec3 = [0, -3.6e-5, -2.6e-5];
