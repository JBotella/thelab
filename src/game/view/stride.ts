import { clamp } from '@/core/math';
import { PLAYER } from '@/game/player/Player';

/** Ángulos de una postura, en rad: positivos, hacia delante. */
export interface Posture {
  readonly thighs: readonly [number, number];
  readonly knees: readonly [number, number];
  readonly arms: readonly [number, number];
  readonly elbows: number;
  readonly lean: number;
}

export const SITTING: Posture = {
  thighs: [1.45, 1.45],
  knees: [1.25, 1.25],
  arms: [0.75, 0.75],
  elbows: 0.75,
  lean: 0,
};
export const JUMPING: Posture = {
  thighs: [0.55, 0.15],
  knees: [0.9, 0.5],
  arms: [0.5, -0.4],
  elbows: 0.6,
  lean: 0.05,
};

/** Andando o corriendo a esos m/s, en ese punto del paso. */
export function strideAt(phase: number, speed: number): Posture {
  const effort = clamp(speed / PLAYER.walkSpeed, 0, 1);
  const run = clamp((speed - PLAYER.walkSpeed) / (PLAYER.sprintSpeed - PLAYER.walkSpeed), 0, 1);
  const swing = (0.5 + 0.3 * run) * effort;
  const legOf = (at: number) => Math.sin(at) * swing;
  // La rodilla se dobla mientras la pierna vuelve hacia delante.
  const kneeOf = (at: number) => Math.max(0, Math.cos(at)) * (0.75 + 0.6 * run) * effort;
  const other = phase + Math.PI;
  return {
    thighs: [legOf(phase), legOf(other)],
    knees: [kneeOf(phase), kneeOf(other)],
    arms: [legOf(other) * 0.85, legOf(phase) * 0.85],
    elbows: 0.12 + (0.25 + 0.95 * run) * effort,
    lean: 0.03 * effort + 0.12 * run,
  };
}
