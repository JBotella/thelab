import { describe, expect, it } from 'vitest';
import { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { PLAZA } from '@/game/level/exhibits';
import type { RigId } from '@/game/level/types';
import { GOALS, type Goal } from './goals';
import { createRigs } from './index';
import type { Rig } from './Rig';

const times = (command: string, n: number) => new Array<string>(n).fill(command);
/** Lo que se pulsa para conseguir cada reto. Un número, s que se esperan. */
const SOLVED: Readonly<Record<Exclude<RigId, 'plaza'>, readonly (readonly (string | number)[])[]>> =
  {
    wrecker: [
      [...times('mass', 2), 'height', 4, 'fire', 2],
      [
        ...['wall', 'mass', 'height', 4],
        ...Array.from({ length: 6 }, () => ['fire', 1.8, 'fire', 3]).flat(),
      ],
    ],
    bridge: [
      ['design', 'load', 90],
      ['design', 'design', 'spread', 'load', 120],
    ],
    flume: [
      [...times('thing', 2), 'start', 14],
      ['wall', 'start', 17],
    ],
    centrifuge: [
      [...times('load', 4), ...times('more', 7), 'start', 30],
      ['load', ...times('more', 2), 'ride', 17],
    ],
    cyclotron: [
      ['field', 'tune', 'start', 8],
      [...times('kind', 2), ...times('field', 2), 'volts', 'start', 8],
    ],
    maglev: [
      [...times('load', 3), 'cool', 2],
      ['flip', 'cool', ...times('push', 2), 25, 'cool', 5],
    ],
    reactor: [
      [...times('size', 2), 'field', 'gas', ...times('power', 2), 'start', 25],
      ['size', ...times('field', 2), 'gas', ...times('power', 2), 'start', 35],
    ],
    lasers: [
      [...times('target', 4), 'adjust'],
      [...times('target', 5), 'adjust', 14],
    ],
    gasGun: [
      ['fire', 1],
      [...times('gas', 2), 'fire', 1],
    ],
    shockTube: [
      [...times('target', 2), ...times('pressure', 2), 'fire', 9],
      ['target', 'gas', 'fire', 9],
    ],
    well: [
      [...times('faster', 4), 'launch', 12],
      [...times('slower', 2), 'launch', 5],
    ],
    tellurion: [
      ['next', 'next', 'next'],
      ['tilt', 32],
    ],
  };
const fresh = async () => {
  const physics = await PhysicsWorld.create([0, -9.81, 0]);
  return { physics, rigs: createRigs(physics) };
};

describe('retos', () => {
  for (const [id, solutions] of Object.entries(SOLVED))
    solutions.forEach((solution, i) => {
      const goal = (GOALS[id as RigId] as readonly Goal<Rig>[])[i]!;
      it(`${id}: «${goal.text}» se puede conseguir, y no viene hecho`, async () => {
        const { physics, rigs } = await fresh();
        const rig: Rig = rigs[id as RigId];
        expect(goal.isMet(rig)).toBe(false);
        let isMet = false;
        for (const move of solution) {
          if (typeof move === 'string') rig.act(move);
          else
            for (let k = 0; k < move * 60; k++) {
              if (id === 'wrecker') physics.step(1 / 60);
              rig.step(1 / 60);
              isMet ||= goal.isMet(rig);
            }
          isMet ||= goal.isMet(rig);
        }
        expect(isMet).toBe(true);
      });
    });

  it('los de la plaza, saltando', async () => {
    const { plaza } = (await fresh()).rigs;
    const leap = (high: number) => {
      for (const y of [0, high / 2, high, 0]) plaza.shareAt([PLAZA.x, y, PLAZA.z]);
    };
    const [high, low] = GOALS.plaza;
    expect(high!.isMet(plaza) || low!.isMet(plaza)).toBe(false);
    leap(6.6);
    expect(high!.isMet(plaza)).toBe(true);
    for (let i = 0; i < 6; i++) plaza.act('next');
    expect(plaza.world.name).toMatch(/Júpiter/);
    leap(0.43);
    expect(low!.isMet(plaza)).toBe(true);
  });
});
