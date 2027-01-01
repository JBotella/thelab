import { describe, expect, it } from 'vitest';
import { Reactor } from './Reactor';

const run = (acts: readonly string[], seconds: number) => {
  const rig = new Reactor();
  for (const command of [...acts, 'start']) rig.act(command);
  for (let i = 0; i < seconds * 60; i++) rig.step(1 / 60);
  return rig;
};
const gain = (rig: Reactor) => rig.plasma.fusion / rig.power;

describe('reactor de plasma', () => {
  it('este, tan pequeño, no devuelve casi nada', () => {
    const rig = run([], 41);
    expect(rig.isOn).toBe(false);
    expect(rig.read().verdict).toMatch(/Solo devuelve/);
  });

  it('como ITER, con su imán, devuelve muchas veces lo que entra', () => {
    const rig = run(['size', 'size', 'field', 'gas', 'power', 'power', 'power'], 35);
    expect(rig.isOn).toBe(true);
    expect(gain(rig)).toBeGreaterThan(5);
  });

  it('con demasiado gas, o demasiado calor para su imán, se rompe', () => {
    expect(run(['gas', 'gas'], 10).read().verdict).toMatch(/Demasiado gas/);
    const hot = run(['power', 'power', 'power'], 10);
    expect(hot.read().verdict).toMatch(/Demasiada presión/);
    expect(hot.breaks).toBe(1);
  });
});
