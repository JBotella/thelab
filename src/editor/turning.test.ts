import { expect, it } from 'vitest';
import { subtract, type Vec3 } from '@/core/math';
import { fineStep, snapTurn, Turning } from './turning';

const EYE: Vec3 = [0, 5, 0];
const UP: Vec3 = [0, 1, 0];
/** Rayo de la cámara a un punto. */
const at = (point: Vec3, origin = EYE) => {
  const to = subtract(point, origin);
  const far = Math.hypot(...to);
  return { origin, direction: to.map((n) => n / far) as unknown as Vec3 };
};
const ring = (degrees: number, radius = 1): Vec3 => {
  const angle = (degrees * Math.PI) / 180;
  return [radius * Math.cos(angle), 0, -radius * Math.sin(angle)];
};
const degrees = (angle: number) => (angle * 180) / Math.PI;

it('la pieza gira justo lo que gira el cursor alrededor del eje, a cualquier distancia', () => {
  for (const radius of [0.3, 2]) {
    const turning = new Turning([0, 0, 0], UP);
    turning.follow(at(ring(0, radius)), false);
    expect(degrees(turning.follow(at(ring(23.4, radius)), false))).toBeCloseTo(23.4, 6);
  }
});

it('cuenta las vueltas enteras', () => {
  const turning = new Turning([0, 0, 0], UP);
  let angle = 0;
  for (let i = 0; i <= 400; i += 10) angle = turning.follow(at(ring(i)), false);
  expect(degrees(angle)).toBeCloseTo(400, 6);
});

it('con Mayús va diez veces más fino, sin dar un salto al pulsarla', () => {
  const turning = new Turning([0, 0, 0], UP);
  turning.follow(at(ring(0)), false);
  turning.follow(at(ring(30)), false);
  expect(degrees(turning.follow(at(ring(40)), true))).toBeCloseTo(31, 6);
});

it('con el anillo de canto también gira, hacia donde se arrastra', () => {
  const eye: Vec3 = [0, 0, 5];
  const turning = new Turning([0, 0, 0], UP);
  turning.follow(at([0, 0, 0.5], eye), false);
  const angle = turning.follow(at([0.2, 0, 0.5], eye), false);
  expect(angle).toBeGreaterThan(0);
  expect(Number.isFinite(angle)).toBe(true);
});

it('los saltos', () => {
  expect(snapTurn(0.26, 0.1)).toBeCloseTo(0.3);
  expect(snapTurn(0.26, null)).toBe(0.26);
  expect([fineStep(15), fineStep(1), fineStep(0.5)]).toEqual([1, 0.1, 0.05]);
});
