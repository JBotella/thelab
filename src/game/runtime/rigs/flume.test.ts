import { describe, expect, it } from 'vitest';
import { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { Flume } from './Flume';

/** `acts`: lo que se pulsa antes de soltar el agua. */
const run = async (acts: readonly string[], seconds = 12) => {
  const rig = new Flume(await PhysicsWorld.create([0, -9.81, 0]));
  for (const command of acts) rig.act(command);
  rig.act('start');
  for (let i = 0; i < seconds * 60; i++) rig.step(1 / 60);
  return rig;
};
const moved = (rig: Flume) => Math.abs(rig.spot.at - rig.thing!.at);

describe('canal de olas', () => {
  it('la presa se lleva la casa de madera; la de ladrillo aguanta la pequeña y no la grande', async () => {
    expect(moved(await run([]))).toBeGreaterThan(0.12);
    expect(moved(await run(['thing', 'size', 'size']))).toBe(0);
    expect(moved(await run(['thing', 'size']))).toBeGreaterThan(0.12);
  });

  it('un dique protege la casa de una ola que sin él se la lleva', async () => {
    const bare = await run(['mode', 'mode', 'size', 'size']);
    const safe = await run(['mode', 'mode', 'size', 'size', 'wall']);
    expect(safe.read().rows).not.toEqual(bare.read().rows);
    expect(moved(safe)).toBeLessThanOrEqual(moved(bare));
  });

  it('la ola gigante corre a √(g·h), y el barco flota y cabecea', async () => {
    const rig = await run(['mode', 'mode', 'size', 'size', 'thing', 'thing'], 8);
    const speed = Number(
      rig
        .read()
        .rows.find(([label]) => label === 'Velocidad del frente')![1]
        .split(' ')[0]!
        .replace(',', '.'),
    );
    expect(speed).toBeGreaterThan(1.7);
    expect(speed).toBeLessThan(2.7);
    expect(rig.spot.y).toBeGreaterThan(0.2);
  });

  it('con el oleaje nada se dispara, y al parar vuelve la calma', async () => {
    const rig = await run(['mode', 'size'], 40);
    expect(Number.isFinite(rig.water.volume)).toBe(true);
    expect(Math.max(...rig.water.depth)).toBeLessThan(1.1);
    rig.act('start');
    expect(rig.isRunning).toBe(false);
    expect(rig.water.fastest).toBe(0);
  });
});
