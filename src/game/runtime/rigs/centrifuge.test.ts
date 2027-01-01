import { describe, expect, it } from 'vitest';
import { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { Centrifuge } from './Centrifuge';

const spin = async (acts: readonly string[], seconds: number) => {
  const rig = new Centrifuge(await PhysicsWorld.create([0, -9.81, 0]));
  for (const command of acts) rig.act(command);
  for (let i = 0; i < seconds * 60; i++) rig.step(1 / 60);
  return rig;
};
const times = (command: string, n: number) => new Array<string>(n).fill(command);

describe('centrifugadora', () => {
  it('llega a las g que se le piden, y la cabina se aparta lo justo', async () => {
    const rig = await spin(['load', 'load', 'start'], 10);
    expect(rig.g).toBeCloseTo(3, 1);
    // tan θ = a / g, y el peso aparente es g / cos θ.
    expect(1 / Math.cos(rig.swing)).toBeCloseTo(3, 1);
  });

  it('sin entrenar se desmaya a 6 g y se para sola; con traje aguanta', async () => {
    const plain = await spin([...times('more', 2), 'start'], 25);
    expect(plain.read().verdict).toMatch(/desmayado/);
    expect(plain.isOn).toBe(false);
    const suited = await spin(['load', ...times('more', 2), 'start'], 25);
    expect(suited.pilot.isOut).toBe(false);
    expect(suited.isOn).toBe(true);
    expect((await spin([...times('less', 1), 'start'], 25)).pilot.isOut).toBe(false);
  });

  it('el huevo aguanta más g que la sandía, y el flan casi ninguna', async () => {
    const at = async (loads: number, more: number) =>
      (await spin([...times('load', loads), ...times('more', more), 'start'], 25)).isBroken;
    expect(await at(2, 0)).toBe(false);
    expect(await at(2, 1)).toBe(true);
    expect(await at(3, 5)).toBe(false);
    expect(await at(3, 6)).toBe(true);
    expect(await at(4, 6)).toBe(false);
    expect(await at(4, 7)).toBe(true);
  });

  it('con alguien dentro da su vuelta, se para y lo suelta una vez', async () => {
    const rig = await spin(['ride'], 5);
    expect(rig.isAboard).toBe(true);
    expect(rig.act('load')).toMatch(/Espera/);
    for (let i = 0; i < 40 * 60; i++) rig.step(1 / 60);
    expect(rig.isAboard).toBe(false);
    expect(rig.takeArrival()).toBe(true);
    expect(rig.takeArrival()).toBe(false);
  });
});
