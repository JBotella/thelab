import { describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { Rings } from './Rings';

const course = {
  radius: 5,
  rings: [
    { at: [0, 10, 0], way: [0, 0, 1] },
    { at: [0, 10, 100], way: [0, 0, 1] },
  ],
} as const;

const follow = (rings: Rings, points: readonly Vec3[]) => {
  for (const point of points) rings.step(1, point);
  return rings.readingAt(points.at(-1)!);
};

describe('circuito de aros', () => {
  it('cuenta los aros en orden y para el reloj al volver al primero', () => {
    const rings = new Rings(course);
    expect(follow(rings, [[0, 10, -5]]).state).toBe('ready');
    expect(follow(rings, [[0, 10, 5]])).toMatchObject({ state: 'flying', next: 1, time: 0 });
    expect(
      follow(rings, [
        [0, 10, 95],
        [2, 11, 105],
      ]),
    ).toMatchObject({ next: 2, time: 2 });
    const end = follow(rings, [
      [50, 10, 50],
      [0, 10, -3],
      [0, 10, 3],
    ]);
    expect(end).toMatchObject({ state: 'done', time: 5 });
    // Y otra vuelta empieza al pasar otra vez por el primero.
    expect(
      follow(rings, [
        [50, 10, -5],
        [0, 10, -3],
        [0, 10, 3],
      ]),
    ).toMatchObject({ next: 1, time: 0 });
  });

  it('por fuera, o al revés, no vale', () => {
    const rings = new Rings(course);
    expect(
      follow(rings, [
        [6, 10, -5],
        [6, 10, 5],
      ]).state,
    ).toBe('ready');
    expect(follow(rings, [[0, 10, -5]]).state).toBe('ready');
  });

  it('si se aterriza y se deja, el reloj se para solo', () => {
    const rings = new Rings(course);
    follow(rings, [
      [0, 10, -5],
      [0, 10, 5],
    ]);
    const seconds = (count: number, height: number) => {
      for (let i = 0; i < count * 10; i++) rings.step(0.1, [40, height, 40]);
      return rings.readingAt([40, height, 40]).state;
    };
    expect(seconds(60, 10)).toBe('flying');
    expect(seconds(3, 0.8)).toBe('flying');
    expect(seconds(3, 0.8)).toBe('ready');
  });

  it('dice hacia dónde está el siguiente', () => {
    const rings = new Rings(course);
    const { away, above, aside } = rings.readingAt([3, 6, -20]);
    expect(away).toBeCloseTo(Math.hypot(3, 4, 20));
    expect(above).toBe(4);
    // Mirando hacia +Z, la derecha es −X.
    expect(aside).toBeCloseTo(3);
  });
});
