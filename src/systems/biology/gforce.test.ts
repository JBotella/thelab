import { describe, expect, it } from 'vitest';
import { Pilot, RELAXED, TRAINED, type Tolerance } from './gforce';

/** s hasta desmayarse subiendo de golpe a esas g; null si aguanta un minuto. */
const until = (g: number, tolerance: Tolerance) => {
  const pilot = new Pilot();
  for (let t = 0; t < 60; t += 0.01) {
    pilot.step(0.01, g, tolerance);
    if (pilot.isOut) return t;
  }
  return null;
};

describe('lo que aguanta una persona', () => {
  it('sin entrenar se desmaya entre 4 y 6 g; con traje y entrenamiento llega a 9', () => {
    expect(until(4, RELAXED)).toBeNull();
    expect(until(6, RELAXED)).not.toBeNull();
    expect(until(9, TRAINED)).toBeNull();
    expect(until(12, TRAINED)).not.toBeNull();
  });

  it('a más de 7 g tarda unos segundos, no es de golpe', () => {
    // En las centrifugadoras de verdad, unos 10 s de media contando la subida.
    const seconds = until(7.5, RELAXED)!;
    expect(seconds).toBeGreaterThan(2);
    expect(seconds).toBeLessThan(12);
  });
});
