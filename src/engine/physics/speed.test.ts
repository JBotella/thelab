import { describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createEntity, getEntityShapes } from '@/entities/registry';
import { PhysicsWorld } from './PhysicsWorld';

const DT = 1 / 60;
const physical = { density: 500, friction: 0.6, restitution: 0 };
const part = (size: Vec3, position: Vec3) => ({
  transform: { position, rotation: [0, 0, 0, 1] as const },
  shapes: getEntityShapes(
    createEntity('primitive.box', {
      params: { width: size[0], height: size[1], depth: size[2] },
    }),
  ),
  physical,
});

describe('velocidad', () => {
  it.each([500, 3000, 20_000])('nada recorta %d m/s, y una pared sí lo para', async (speed) => {
    const physics = await PhysicsWorld.create([0, 0, 0]);
    physics.addStaticBody([part([1, 20, 20], [speed * 0.5, 0, 0])]);
    const free = physics.addDynamicBody([part([0.2, 0.2, 0.2], [0, 50, 0])]);
    const stopped = physics.addDynamicBody([part([0.2, 0.2, 0.2], [0, 0, 0])]);
    for (const body of [free, stopped]) body.addVelocity([speed, 0, 0], [0, 0, 0]);
    for (let i = 0; i < 60; i++) {
      physics.step(DT);
      for (const body of [free, stopped]) body.capture(DT);
    }
    expect(free.poseAt(1).position[0] / speed).toBeCloseTo(1, 1);
    expect(stopped.poseAt(1).position[0]).toBeLessThan(speed * 0.5);
    physics.dispose();
  });

  it('mientras algo corre, una pila no se mueve y lo lento no se duerme', async () => {
    const physics = await PhysicsWorld.create([0, -9.81, 0]);
    physics.addStaticBody([part([20, 1, 20], [0, -0.5, 0])]);
    const pile = [0, 1, 2, 3].map((i) =>
      physics.addDynamicBody([part([0.1, 0.1, 0.1], [0, 0.05 + i * 0.1, 0])]),
    );
    const bodies = [...pile];
    const steps = (count: number) => {
      for (let i = 0; i < count; i++) {
        physics.step(DT);
        for (const body of bodies) body.capture(DT);
      }
    };
    steps(120);
    const before = pile.map((body) => body.poseAt(1).position);
    const fast = physics.addDynamicBody([part([0.2, 0.2, 0.2], [0, 500, 0])]);
    const slow = physics.addDynamicBody([part([0.2, 0.2, 0.2], [3, 900, 0])]);
    fast.addVelocity([2000, 0, 0], [0, 0, 0]);
    slow.addVelocity([1, 9.81, 0], [0, 0, 0]);
    bodies.push(fast, slow);
    steps(180);
    pile.forEach((body, i) => {
      const [x, y, z] = body.poseAt(1).position;
      const [ax, ay, az] = before[i]!;
      expect(Math.hypot(x - ax, y - ay, z - az)).toBeLessThan(0.002);
    });
    expect(slow.poseAt(1).position[0]).toBeCloseTo(6, 1);
    physics.dispose();
  });
});
