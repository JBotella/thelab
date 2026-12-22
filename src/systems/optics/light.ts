import { add, dot, scale, type Vec3 } from '@/core/math';

/** Dirección tras rebotar en un espejo: el ángulo de salida es el de llegada. */
export const reflect = (direction: Vec3, normal: Vec3): Vec3 =>
  add(direction, scale(normal, -2 * dot(direction, normal)));

/**
 * Ley de Snell. `ratio` es el índice de donde viene entre el de donde entra. Devuelve null si no
 * puede salir: entonces se refleja entero, como en una fibra óptica.
 */
export function refract(direction: Vec3, normal: Vec3, ratio: number): Vec3 | null {
  const facing = dot(direction, normal) > 0 ? scale(normal, -1) : normal;
  const cosine = -dot(direction, facing);
  const inside = 1 - ratio * ratio * (1 - cosine * cosine);
  if (inside < 0) return null;
  return add(scale(direction, ratio), scale(facing, ratio * cosine - Math.sqrt(inside)));
}

/** Índice de un material para un color, en nm. */
export const indexAt = ({ a, b }: { readonly a: number; readonly b: number }, wavelength: number) =>
  a + b / (wavelength / 1000) ** 2;

/** Color con el que se ve una longitud de onda, en nm: [rojo, verde, azul] de 0 a 1. */
export function colorOf(wavelength: number): Vec3 {
  const ramp = (from: number, to: number) =>
    Math.min(1, Math.max(0, (wavelength - from) / (to - from)));
  const red = Math.max(ramp(510, 580), 0.6 * ramp(440, 400));
  const green = Math.min(ramp(440, 490), ramp(645, 580));
  const blue = ramp(510, 490);
  return [red, green, blue];
}
