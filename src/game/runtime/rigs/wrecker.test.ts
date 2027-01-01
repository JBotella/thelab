import { describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { HEIGHTS, MASSES, Wrecker, WALLS } from './Wrecker';

const DT = 1 / 60;
const GRAVITY: Vec3 = [0, -9.81, 0];

async function swing(
  mass: (typeof MASSES)[number],
  height: (typeof HEIGHTS)[number],
  wall: string,
  hits = 1,
) {
  const physics = await PhysicsWorld.create(GRAVITY);
  const rig = new Wrecker(physics);
  while (rig.wall.name !== wall) rig.act('wall');
  while (rig.mass !== mass) rig.act('mass');
  while (rig.height !== height) rig.act('height');
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      physics.step(DT);
      rig.step(DT);
    }
  };
  for (let i = 0; i < hits; i++) {
    run(2.5);
    rig.act('fire');
    run(1.6);
    rig.act('fire');
  }
  return rig;
}

describe('bola de demolición', () => {
  it('llega con la velocidad que da la altura, pese lo que pese', async () => {
    for (const mass of [100, 2000] as const) {
      const { last } = await swing(mass, 2, 'Hormigón armado');
      // √(2gh), y un poco menos porque pega antes de llegar abajo del todo.
      expect(last!.speed).toBeGreaterThan(Math.sqrt(2 * 9.81 * 2) * 0.95);
      expect(last!.speed).toBeLessThanOrEqual(Math.sqrt(2 * 9.81 * 2) * 1.01);
    }
  });

  it('con más peso y más altura arranca más ladrillos', async () => {
    const light = await swing(100, 0.5, 'Ladrillo');
    const heavy = await swing(2000, 3.5, 'Ladrillo');
    expect(light.fallen).toBeLessThan(6);
    expect(heavy.fallen).toBeGreaterThan(heavy.blocks.length * 0.6);
  });

  it('el hormigón aguanta un golpe que tira el ladrillo, pero no muchos seguidos', async () => {
    const one = await swing(500, 2, 'Hormigón armado');
    expect(one.fallen).toBe(0);
    expect((await swing(500, 2, 'Ladrillo')).fallen).toBeGreaterThan(3);
    const many = await swing(500, 2, 'Hormigón armado', 5);
    expect(many.hits).toBeGreaterThanOrEqual(5);
    expect(many.fallen).toBeGreaterThan(0);
  });

  it('suena cada choque con un muro que aguanta, y nada si la bola no toca', async () => {
    const many = await swing(1000, 2, 'Hormigón armado', 3);
    expect(many.knocks).toBeGreaterThanOrEqual(3);
    expect(many.knock).toBeGreaterThan(1000);
    const physics = await PhysicsWorld.create(GRAVITY);
    const free = new Wrecker(physics);
    for (const { fixed } of free.blocks) physics.removeBody(fixed!);
    for (const block of free.blocks) block.fixed = null;
    free.act('fire');
    for (let i = 0; i < 480; i++) {
      physics.step(DT);
      free.step(DT);
    }
    expect(free.knocks).toBe(0);
  });

  it('un muro nuevo está entero, y los cascotes caen al suelo', async () => {
    const rig = await swing(2000, 3.5, 'Ladrillo');
    expect(rig.blocks.length).toBe(WALLS[0]!.columns * WALLS[0]!.rows);
    for (const block of rig.blocks) {
      if (block.body) expect(block.home[1] - rig.poseOf(block, 1).position[1]).toBeGreaterThan(-3);
    }
    rig.act('renew');
    expect(rig.fallen).toBe(0);
    expect(rig.hits).toBe(0);
  });
});
