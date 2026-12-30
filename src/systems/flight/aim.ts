import { clamp, type Vec3 } from '@/core/math';

/** Hacia dónde: rad de giro, 0 hacia -Z y positivo a la izquierda, y rad por encima del horizonte. */
export interface Bearing {
  readonly yaw: number;
  readonly pitch: number;
}

/** Palanca y pedales de un avión, de -1 a 1. */
export interface StickInput {
  /** Morro arriba. */
  readonly pitch: number;
  /** Hacia la derecha: alabeo y timón. */
  readonly roll: number;
  readonly yaw: number;
  /** rad de pendiente que mantiene mientras `pitch` es 0. */
  readonly held: number;
}

export const bearingOf = ([x, y, z]: Vec3): Bearing => ({
  yaw: Math.atan2(-x, -z),
  pitch: Math.atan2(y, Math.hypot(x, z)),
});

/** El mismo ángulo, entre -π y π: lo que falta por el lado más corto. */
export const shortest = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** 1/s: lo que se acerca su rumbo al pedido, si puede inclinarse bastante. */
const TURN_RESPONSE = 0.7;

/**
 * rad que ha de inclinarse, positivos a la derecha, para ir hacia ese rumbo. Más deprisa hace falta
 * más: lo que gira un avión es la gravedad por la tangente de su inclinación, entre su velocidad.
 */
export const bankTowards = (left: number, speed: number, gravity: number, most: number) =>
  clamp(-Math.atan((TURN_RESPONSE * shortest(left) * speed) / gravity), -most, most);
