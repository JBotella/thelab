import { clamp, lerp } from '@/core/math';
import { PLAYER } from '@/game/player/Player';

/** Lo que se dobla cada articulación sobre estar de pie, en rad: positivo, hacia delante. */
export interface Posture {
  readonly thighs: readonly [number, number];
  readonly knees: readonly [number, number];
  readonly arms: readonly [number, number];
  readonly elbows: number;
}

export const STANDING: Posture = { thighs: [0, 0], knees: [0, 0], arms: [0, 0], elbows: 0 };
export const SITTING: Posture = {
  thighs: [1.45, 1.45],
  knees: [1.25, 1.25],
  arms: [0.7, 0.7],
  elbows: 0.7,
};
export const JUMPING: Posture = {
  thighs: [0.65, 0.15],
  knees: [1, 0.55],
  arms: [0.5, -0.4],
  elbows: 0.6,
};

/** m que avanza en un ciclo de dos pasos, andando y a la carrera. */
const STRIDES = [1.6, 3] as const;
/** m/s desde los que se empieza a correr. */
const JOG = 3;

/** Cuánto hay de quieto, de andar y de correr a esos m/s, y lo que se avanza en un ciclo. */
export function gaitAt(speed: number) {
  const moving = clamp(speed / 1.2, 0, 1);
  const run = clamp((speed - JOG) / (PLAYER.sprintSpeed - JOG), 0, 1);
  return {
    idle: 1 - moving,
    walk: moving * (1 - run),
    run: moving * run,
    stride: lerp(STRIDES[0], STRIDES[1], run),
  };
}

/** De una postura a otra. */
export function mix(from: Posture, to: Posture, t: number): Posture {
  const pair = (a: Posture['arms'], b: Posture['arms']) =>
    [lerp(a[0], b[0], t), lerp(a[1], b[1], t)] as const;
  return {
    thighs: pair(from.thighs, to.thighs),
    knees: pair(from.knees, to.knees),
    arms: pair(from.arms, to.arms),
    elbows: lerp(from.elbows, to.elbows, t),
  };
}
