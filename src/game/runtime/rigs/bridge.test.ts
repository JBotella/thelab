import { describe, expect, it } from 'vitest';
import { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { PANELS } from '@/systems/structures/bridges';
import { BRIDGE } from '@/game/level/bridge';
import { Bridge } from './Bridge';

const build = async (setup: readonly string[] = []) => {
  const rig = new Bridge(await PhysicsWorld.create([0, -9.81, 0]));
  for (const command of setup) rig.act(command);
  rig.act('load');
  for (let i = 0; i < 120 * 60 && !rig.broken; i++) rig.step(1 / 60);
  return rig;
};

describe('puente hasta la rotura', () => {
  it('con los mismos 250 kg de acero, la celosía aguanta varias veces más que la viga', async () => {
    const beam = await build();
    const truss = await build(['design']);
    expect(beam.broken!.load / 1000).toBeCloseTo(2.5, 0);
    expect(truss.broken!.load).toBeGreaterThan(beam.broken!.load * 4);
  });

  it('el arco necesita la carga repartida', async () => {
    const middle = await build(['design', 'design']);
    const spread = await build(['design', 'design', 'spread']);
    expect(middle.broken!.by).toBe('bending');
    expect(spread.broken!.load).toBeGreaterThan(middle.broken!.load * 4);
  });

  it('al caer no atraviesa el suelo ni se sale de los estribos, y se puede poner otro', async () => {
    for (const setup of [[], ['design'], ['design', 'design', 'spread']]) {
      const rig = await build(setup);
      for (let i = 0; i < 300; i++) rig.step(1 / 60);
      expect(rig.hasFallen).toBe(true);
      const middle = rig.jointAt(PANELS / 2);
      expect(middle[1]).toBeLessThan(BRIDGE.y - 0.3);
      for (let i = 0; i < rig.design.joints.length; i++) {
        const [x, y] = rig.jointAt(i);
        expect(y).toBeGreaterThan(0);
        expect(Math.abs(x - BRIDGE.x)).toBeLessThan(5.5);
      }
      rig.act('renew');
      expect(rig.hasFallen).toBe(false);
      expect(rig.load).toBe(0);
    }
  });
});
