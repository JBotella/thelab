import { expect, it } from 'vitest';
import { FixedStepper } from './FixedStepper';

function countSteps(fps: number, seconds: number) {
  const stepper = new FixedStepper(1 / 60, 6);
  let steps = 0;
  for (let i = 0; i < fps * seconds; i++) stepper.advance(1 / fps, () => steps++);
  return steps;
}

it('simula el mismo tiempo con cualquier framerate', () => {
  for (const fps of [30, 60, 144, 240]) {
    expect(Math.abs(countSteps(fps, 2) - 120)).toBeLessThanOrEqual(1);
  }
});

it('limita los pasos tras un parón largo', () => {
  let steps = 0;
  const alpha = new FixedStepper(1 / 60, 6).advance(10, () => steps++);
  expect(steps).toBe(6);
  expect(alpha).toBeLessThan(1);
});
