import { dot, scale, type Vec3 } from '@/core/math';

/** Hacia dónde sopla: de la persiana al fondo de la nave. */
const HEADING: Vec3 = [0, 0, -1];
/** Par de unas aspas paradas, en partes del que daría todo el viento que barren. */
const START_TORQUE = 0.2;
/** Veces la velocidad del viento a la que va su punta cuando no mueven nada. */
const FREE_TIP_SPEED = 8;

/** m/s, en el mundo. */
export const windOf = (speed: number): Vec3 => scale(HEADING, speed);

/**
 * N·m con los que el viento hace girar unas aspas alrededor de `axis`.
 *
 * El par baja con la velocidad hasta anularse en la de giro libre. Así, lo más que se aprovecha es
 * el 40 % de la energía del viento, a mitad de camino: el límite de Betz es el 59 %.
 */
export function bladeTorque(
  { radius, air, wind, spin }: { radius: number; air: number; wind: Vec3; spin: Vec3 },
  axis: Vec3,
): Vec3 {
  const through = dot(wind, axis);
  const speed = Math.abs(through);
  if (speed < 1e-3 || air === 0) return [0, 0, 0];
  const pressure = 0.5 * air * speed * speed;
  const start = pressure * Math.PI * radius ** 3 * START_TORQUE;
  const free = (Math.sign(through) * FREE_TIP_SPEED * speed) / radius;
  return scale(axis, start * (Math.sign(through) - dot(spin, axis) / Math.abs(free)));
}
