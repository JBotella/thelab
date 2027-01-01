/** Un tokamak con la forma de ITER: solo cambian el tamaño y el imán. */
export interface Tokamak {
  /** m del eje al centro del anillo. */
  readonly major: number;
  /** T en el centro del anillo. */
  readonly field: number;
}
/** m de grueso por cada m de radio, y cuánto más alto que ancho es el anillo. */
const SLENDER = 3.1;
const TALL = 1.7;
/** J por keV, J de cada fusión de deuterio y tritio, y parte que se queda dentro: la del helio. */
const KEV = 1.602e-16;
const FUSION = 2.818e-12;
const STAYS = 0.2;
/** Parte que es combustible: el resto, helio ya quemado y lo que suelta la pared. */
const FUEL = 0.8;
/** Millones de grados por keV. */
export const MEGADEGREES = 11.604;
/** Presión, respecto a lo que aguanta la corriente, a la que se descontrola (límite de Troyon). */
export const MOST_PRESSURE = 3;

export const minorRadius = ({ major }: Tokamak): number => major / SLENDER;
export const volumeOf = (one: Tokamak): number =>
  2 * Math.PI ** 2 * one.major * minorRadius(one) ** 2 * TALL;
/** MA que pueden ir por el plasma sin retorcerse: 15 en ITER. */
export const currentOf = (one: Tokamak): number => 15 * (one.major / 6.2) * (one.field / 5.3);
/** 10²⁰ partículas por m³ a las que se apaga de golpe (límite de Greenwald). */
export const mostDensity = (one: Tokamak): number =>
  currentOf(one) / (Math.PI * minorRadius(one) ** 2);

/** m³/s con los que se funden deuterio y tritio a esos keV. Ajuste de Bosch y Hale. */
export function reactivity(keV: number): number {
  if (keV < 0.2) return 0;
  const bend =
    (keV * (1.51361e-2 + keV * (4.60643e-3 - keV * 1.0675e-4))) /
    (1 + keV * (7.51886e-2 + keV * (1.35e-2 + keV * 1.366e-5)));
  const theta = keV / (1 - bend);
  const xi = Math.cbrt(34.3827 ** 2 / (4 * theta));
  return 1.17302e-15 * theta * Math.sqrt(xi / (1_124_656 * keV ** 3)) * Math.exp(-3 * xi);
}

/** Lo picuda que es la temperatura: en el centro, 2,5 veces la media, como en ITER. */
const PEAKED = 1.5;
const SHELLS = 12;
/** m³/s de media en todo el anillo: el centro, más caliente, hace casi todo el trabajo. */
export function meanReactivity(keV: number): number {
  let sum = 0;
  for (let i = 0; i < SHELLS; i++) {
    // Capas del mismo volumen, de dentro afuera.
    const inside = (i + 0.5) / SHELLS;
    sum += reactivity(keV * (1 + PEAKED) * (1 - inside) ** PEAKED);
  }
  return sum / SHELLS;
}

/** s que guarda el calor con esos MW: la ley que se sacó de todos los tokamaks (IPB98). */
export function confinement(one: Tokamak, density: number, megawatts: number): number {
  return (
    0.0562 *
    currentOf(one) ** 0.93 *
    one.field ** 0.15 *
    Math.max(megawatts, 0.1) ** -0.69 *
    (density * 10) ** 0.41 *
    2.5 ** 0.19 *
    one.major ** 1.97 *
    SLENDER ** -0.58 *
    TALL ** 0.78
  );
}

export interface Plasma {
  /** keV de media. */
  readonly heat: number;
  /** MW de fusión, y s que guarda el calor. */
  readonly fusion: number;
  readonly holds: number;
  /** Presión respecto a lo que aguanta la corriente. */
  readonly pressure: number;
}

/** Lo que pasa en `dt` segundos con esa densidad (10²⁰/m³) y esos MW de calentamiento. */
export function burn(
  one: Tokamak,
  density: number,
  megawatts: number,
  heat: number,
  dt: number,
): Plasma {
  const volume = volumeOf(one);
  const particles = density * 1e20;
  const fusion = (((FUEL * particles) ** 2 / 4) * meanReactivity(heat) * FUSION * volume) / 1e6;
  // Lo que se va en rayos X.
  const shines = 5.35e-3 * 1.5 * density ** 2 * Math.sqrt(heat) * volume;
  const heating = megawatts + fusion * STAYS;
  const holds = confinement(one, density, heating - shines);
  // MJ que guarda cada keV: el calor tiende a lo que entra por lo que dura.
  const perKev = (3 * particles * KEV * volume) / 1e6;
  const goal = (Math.max(0, heating - shines) * holds) / perKev;
  const next = Math.max(0.02, goal + (heat - goal) * Math.exp(-dt / holds));
  const push = 2 * particles * next * KEV;
  const beta = (100 * push) / (one.field ** 2 / (2 * 4e-7 * Math.PI));
  const pressure = (beta * minorRadius(one) * one.field) / currentOf(one);
  return { heat: next, fusion, holds, pressure };
}
