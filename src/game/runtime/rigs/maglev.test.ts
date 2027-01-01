import { describe, expect, it } from 'vitest';
import { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { LAP, trackAt } from '@/game/level/levitation';
import { Maglev } from './Maglev';

const play = async (acts: readonly string[], seconds: number) => {
  const rig = new Maglev(await PhysicsWorld.create([0, -9.81, 0]));
  for (const command of acts) rig.act(command);
  for (let i = 0; i < seconds * 60; i++) rig.step(1 / 60);
  return rig;
};

describe('levitación magnética', () => {
  it('la pista es continua y se cierra', () => {
    for (let s = 0; s < LAP; s += 0.02) {
      const [a, b] = [trackAt(s), trackAt(s + 0.02)];
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(0.02, 3);
    }
  });

  it('fría flota y da vueltas casi sin frenarse; sin enfriar, no se mueve', async () => {
    const warm = await play(['push'], 5);
    expect(warm.along).toBe(0);
    const cold = await play(['cool', 'push'], 20);
    expect(cold.state).toBe('floating');
    expect(cold.along).toBeGreaterThan(LAP);
    expect(cold.speed).toBeGreaterThan(0.6);
  });

  it('al calentarse se posa, y más nitrógeno la mantiene', async () => {
    const left = await play(['cool'], 75);
    expect(left.state).toBe('on-track');
    const kept = await play(['cool'], 25);
    kept.act('cool');
    for (let i = 0; i < 25 * 60; i++) kept.step(1 / 60);
    expect(kept.state).toBe('floating');
  });

  it('cuelga boca abajo, y desde lejos aguanta menos peso', async () => {
    const hung = await play(['flip', 'cool', 'push'], 10);
    expect(hung.state).toBe('floating');
    expect(hung.poseAt(1).at[1]).toBeLessThan(1.2);
    expect((await play(['load', 'load', 'load', 'cool'], 2)).state).toBe('floating');
    const far = await play(['flip', 'gap', 'gap', 'load', 'load', 'cool'], 4);
    expect(far.state).toBe('fallen');
    expect(far.poseAt(1).at[1]).toBeCloseTo(0.03, 2);
  });

  it('demasiado deprisa se sale en la curva', async () => {
    const rig = await play(['cool', ...new Array<string>(16).fill('push')], 5);
    expect(rig.read().verdict).toMatch(/salido en la curva/);
  });
});
