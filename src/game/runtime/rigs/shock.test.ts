import { describe, expect, it } from 'vitest';
import { Shock } from './Shock';

const shoot = (...acts: readonly string[]) => {
  const rig = new Shock();
  for (const command of [...acts, 'fire']) rig.act(command);
  for (let i = 0; i < 60 * 9; i++) rig.step(1 / 60);
  return rig;
};
const times = (command: string, n: number) => new Array<string>(n).fill(command);

describe('ondas de choque', () => {
  it('con un 20 % más de presión ya salta una ventana; con un 5 %, no', () => {
    expect(shoot().read().verdict).toMatch(/cuchillos/);
    expect(shoot('pressure').read().verdict).toMatch(/aguanta/);
  });

  it('el muro pide más que el cristal, y con helio la onda pega más fuerte', () => {
    expect(shoot('target', 'target').read().verdict).toMatch(/aguanta/);
    expect(shoot('target', 'target', ...times('pressure', 2)).read().verdict).toMatch(/abajo/);
    expect(shoot('gas', ...times('pressure', 3)).peak).toBeGreaterThan(
      shoot(...times('pressure', 3)).peak * 1.3,
    );
  });

  it('a una persona, primero los oídos y luego los pulmones', () => {
    const hurt = (n: number) => shoot(...times('target', 3), ...times('pressure', n)).harm;
    expect([1, 2, 3, 4].map(hurt)).toEqual([0, 1, 2, 3]);
  });
});
