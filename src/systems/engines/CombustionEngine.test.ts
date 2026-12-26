import { expect, it } from 'vitest';
import { CombustionEngine } from './CombustionEngine';
import { beatsAt } from './strokes';

const toRpm = (speed: number) => (speed * 60) / (2 * Math.PI);

it.each([0, 100, 200])('mantiene las rpm pedidas con %i N·m de carga', (load) => {
  const top = (3000 * 2 * Math.PI) / 60;
  const engine = new CombustionEngine({ speed: top, torque: 500 }, { litres: 100 } as never);
  const [dt, inertia] = [1 / 60, 2];
  let spin = 0;
  let most = 0;
  for (let i = 0; i < 60 * 15; i++) {
    engine.step(dt, 1, spin, 1.2);
    const { speed, gain } = engine.command;
    // Implícito, como lo resuelve la física.
    spin = Math.max(0, (inertia * spin + (gain * speed - load) * dt) / (inertia + gain * dt));
    most = Math.max(most, spin);
  }
  expect(toRpm(spin)).toBeGreaterThan(2970);
  expect(toRpm(most)).toBeLessThan(3150);
});

it('suena a sus rpm: a 10 000, veinte veces más agudo que a 500', () => {
  const at = (rpm: number) => beatsAt((rpm * 2 * Math.PI) / 60);
  expect(at(500)).toBeCloseTo(500 / 60, 6);
  expect(at(10_000) / at(500)).toBeCloseTo(20, 6);
});
