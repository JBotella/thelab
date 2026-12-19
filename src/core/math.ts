/**
 * Convenciones del proyecto: metros, kilogramos, segundos y radianes.
 * Sistema diestro con Y hacia arriba; "delante" es -Z.
 */
export type Vec3 = readonly [x: number, y: number, z: number];
export type Quat = readonly [x: number, y: number, z: number, w: number];

export interface Transform {
  readonly position: Vec3;
  readonly rotation: Quat;
}

export const ZERO: Vec3 = [0, 0, 0];
export const IDENTITY: Quat = [0, 0, 0, 1];

/** Euler XYZ intrínseco (el mismo orden que usa Three.js por defecto) a cuaternión. */
export function quatFromEuler(x: number, y: number, z: number): Quat {
  const c1 = Math.cos(x / 2);
  const c2 = Math.cos(y / 2);
  const c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2);
  const s2 = Math.sin(y / 2);
  const s3 = Math.sin(z / 2);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Factor de suavizado exponencial independiente del framerate. */
export const dampFactor = (lambda: number, dt: number) => 1 - Math.exp(-lambda * dt);
