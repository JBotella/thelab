import { dot, scale, type Vec3 } from '@/core/math';

/** Hacia dónde sopla: de la persiana al fondo de la nave. */
const HEADING: Vec3 = [0, 0, -1];
/** Par de unas aspas paradas, en partes del que daría todo el viento que barren. */
const START_TORQUE = 0.2;
/** Veces la velocidad del viento a la que va su punta cuando no mueven nada. */
const FREE_TIP_SPEED = 8;

/** m/s, en el mundo. `turn`: rad que se aparta de su rumbo de siempre. */
export const windOf = (speed: number, turn = 0): Vec3 =>
  turn === 0 ? scale(HEADING, speed) : [-Math.sin(turn) * speed, 0, -Math.cos(turn) * speed];

/** El viento de un momento. */
export interface Breeze {
  /** m/s */
  readonly speed: number;
  /** rad que se aparta de su rumbo de siempre. */
  readonly turn: number;
}

/** Vaivén que tarda `period` segundos. Con periodos que no casan, tarda horas en repetirse. */
const sway = (time: number, period: number, shift = 0) =>
  Math.sin((2 * Math.PI * time) / period + shift);

/**
 * El viento a los `time` segundos: ratos de más y de menos, rachas encima, y un rumbo que se va de
 * un lado a otro despacio. De media sopla lo que se pidió. Siempre es el mismo en el mismo momento.
 */
export function breezeAt({ wind, gusts }: { wind: number; gusts: number }, time: number): Breeze {
  if (gusts === 0 || wind === 0) return { speed: wind, turn: 0 };
  const spells = 0.4 * sway(time, 71) + 0.27 * sway(time, 19.3, 2);
  const flurries = 0.13 * sway(time, 6.1, 4) + 0.07 * sway(time, 2.7);
  const turn = 0.75 * sway(time, 113) + 0.3 * sway(time, 31, 1);
  return { speed: wind * (1 + gusts * (spells + flurries)), turn: gusts * turn };
}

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
