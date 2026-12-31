import { describe, expect, it } from 'vitest';
import { crush, deepest, dentShapes, warp, WHOLE } from './crumple';

const ZONE = { face: -1, core: -0.6, half: 0.5, heights: [0] };
const WALL = [0, 0, 0, 0, 0, 0];
const PUSH = { mass: 200, force: 60_000, dt: 1 / 60 };

/** Lo lanza contra un muro; devuelve lo que se hunde y los m/s que le quedan. */
function hit(from: number, gaps: readonly number[] = WALL) {
  let [speed, dent, left] = [from, WHOLE, [...gaps]];
  for (let i = 0; i < 200 && speed > 0; i++) {
    const done = crush(ZONE, dent, left, { ...PUSH, speed });
    if (!done) break;
    speed -= done.loses;
    // Lo que avanza el coche, menos lo que se ha hundido.
    left = left.map((gap, k) => gap - speed * PUSH.dt + done.dent[k]! - dent[k]!);
    dent = done.dent;
  }
  return { speed, dent };
}

describe('morro que se aplasta', () => {
  it('se hunde con el cuadrado de la velocidad', () => {
    const [slow, fast] = [hit(6), hit(12)];
    expect(slow.speed).toBeCloseTo(0, 5);
    expect(fast.speed).toBeCloseTo(0, 5);
    expect(deepest(fast.dent) / deepest(slow.dent)).toBeGreaterThan(2.8);
    expect(deepest(fast.dent) / deepest(slow.dent)).toBeLessThan(10);
  });

  it('si no le da para pararse, sigue con lo que le queda', () => {
    const { speed, dent } = hit(30);
    expect(deepest(dent)).toBeCloseTo(0.344, 5);
    expect(speed).toBeGreaterThan(20);
    expect(speed).toBeLessThan(30);
  });

  it('contra un poste se hunde más, y solo por ahí', () => {
    const post = [9, 9, 0, 9, 9, 9];
    const { dent } = hit(8, post);
    expect(deepest(dent)).toBeGreaterThan(deepest(hit(8).dent) * 1.8);
    expect(dent.indexOf(deepest(dent))).toBe(2);
    expect(dent[5]).toBeLessThan(deepest(dent));
  });

  it('nunca le da más velocidad que la que llevaba', () => {
    const done = crush(ZONE, WHOLE, WALL, { ...PUSH, force: 1e9, speed: 5 })!;
    expect(done.loses).toBeCloseTo(5);
  });

  it('acorta las cajas de esa punta, y deja las demás', () => {
    const box = (z: number, depth: number) => ({
      shape: { kind: 'box' as const, width: 1, height: 0.1, depth },
      position: [0, 0, z] as const,
      rotation: [0, 0, 0, 1] as const,
    });
    const dent = WHOLE.map(() => 0.2);
    const [back, ...front] = dentShapes([box(0.5, 1), box(-0.5, 1)], [{ zone: ZONE, dent }]);
    expect(back).toEqual(box(0.5, 1));
    for (const { shape, position } of front) {
      if (shape.kind !== 'box') throw new Error('No es una caja');
      expect(position[2] - shape.depth / 2).toBeCloseTo(-0.8);
      expect(position[2] + shape.depth / 2).toBeCloseTo(0);
    }
    expect(warp(ZONE, dent, [0, 0, -0.5])).toEqual([0, 0, -0.5]);
  });
});
