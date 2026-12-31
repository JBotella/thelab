import { describe, expect, it } from 'vitest';
import { canvasSize, FIRST_STEP, pixelsSeen, stepFor } from './screenSize';

describe('la resolución de una pantalla', () => {
  it('sigue a lo que se ve: más cerca o con zoom, más píxeles', () => {
    const [far, near, zoomed] = [
      pixelsSeen(0.1, 4, 1.4, 800),
      pixelsSeen(0.1, 0.5, 1.4, 800),
      pixelsSeen(0.1, 4, 11.2, 800),
    ];
    expect(near).toBeCloseTo(112);
    expect(zoomed).toBeCloseTo(near);
    expect(stepFor(near, FIRST_STEP)).toBeGreaterThan(stepFor(far, FIRST_STEP));
  });

  it('nunca dibuja menos de lo que se ve, hasta el máximo', () => {
    for (let seen = 1; seen < 880; seen += 3)
      for (const current of [64, 256, 1024])
        expect(stepFor(seen, current)).toBeGreaterThanOrEqual(seen);
    expect(stepFor(5000, 256)).toBe(1024);
  });

  it('en el límite no cambia sin parar', () => {
    for (let seen = 5; seen < 1500; seen += 7) {
      const step = stepFor(seen, FIRST_STEP);
      const nudged = stepFor(seen * 0.97, step);
      expect(stepFor(seen, nudged)).toBe(nudged);
      expect(stepFor(seen * 0.97, nudged)).toBe(nudged);
    }
  });

  it('guarda la forma y no pasa del ancho máximo', () => {
    expect(canvasSize(512, 2)).toEqual([1024, 512]);
    const [width, height] = canvasSize(1024, 4.4);
    expect(width).toBe(2048);
    expect(width / height).toBeCloseTo(4.4, 1);
  });
});
