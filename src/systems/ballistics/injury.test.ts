import { describe, expect, it } from 'vitest';
import { headInjury, lengthOf, peakOf, verdictOf, type CrashSample } from './injury';

/** Un golpe de tantos m/s repartido en tantos pasos. */
const pulse = (speed: number, steps: number): CrashSample[] =>
  Array.from({ length: steps + 6 }, (_, i): CrashSample => {
    const g = i > 0 && i <= steps ? (speed * 60) / steps / 9.81 : 0;
    return [i / 60, g, g, g];
  });

describe('criterio de lesión en la cabeza', () => {
  it('es la fórmula: 100 g durante un sexagésimo de segundo dan 1667', () => {
    const g = 100;
    const samples: CrashSample[] = [
      [0, 0, 0, 0],
      [1 / 60, g, g, g],
      [2 / 60, 0, 0, 0],
    ];
    expect(headInjury(samples)).toBeCloseTo(100 ** 2.5 / 60, 3);
  });

  it('el mismo cambio de velocidad, en más tiempo, hace mucho menos daño', () => {
    const [short, long] = [pulse(14, 1), pulse(14, 6)];
    expect(headInjury(short)).toBeGreaterThan(headInjury(long) * 10);
    expect(lengthOf(long)).toBeCloseTo(100, 5);
    expect(peakOf(short, 1) / peakOf(long, 1)).toBeCloseTo(6, 5);
    expect(verdictOf(short)).not.toBe(verdictOf(long));
  });
});
