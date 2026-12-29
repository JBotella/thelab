import { describe, expect, it } from 'vitest';
import { fitAll, type Point } from './fit';

/** Medidas de una ley, con un error de medio por ciento que siempre es el mismo. */
const measured = (law: (x: number) => number, xs: readonly number[]): Point[] =>
  xs.map((x, i) => [x, law(x) * (1 + 0.005 * Math.sin(i * 12.9898))]);
const best = (law: (x: number) => number, xs = [0.2, 0.4, 0.7, 1, 1.4, 2, 2.6]) =>
  fitAll(measured(law, xs))[0]!;

describe('la fórmula que siguen unas medidas', () => {
  it('reconoce las leyes que se miden en el laboratorio', () => {
    expect(best((x) => 9.81 * x).kind).toBe('proportional');
    expect(best((x) => 9.81 * x).params[0]).toBeCloseTo(9.81, 1);
    const pendulum = best((l) => 2 * Math.PI * Math.sqrt(l / 9.81));
    expect(pendulum.formula).toMatch(/^y = 2,0\d* · √x$/);
    expect(best((t) => 4.905 * t * t).formula).toMatch(/^y = 4,9\d* · x²$/);
    expect(best((v) => 101.3 / v).formula).toMatch(/^y = 101,\d* \/ x$/);
    expect(best((d) => 3 / d ** 2).formula).toMatch(/ \/ x²$/);
    expect(best((x) => 3 * x + 20).kind).toBe('linear');
    expect(best((t) => 80 * Math.exp(-0.7 * t)).kind).toBe('exponential');
  });

  it('sin al menos tres medidas distintas, no se atreve', () => {
    expect(fitAll([[1, 2]])).toEqual([]);
    expect(
      fitAll([
        [1, 2],
        [2, 4],
      ]),
    ).toEqual([]);
    expect(
      fitAll([
        [1, 2],
        [1, 3],
        [1, 4],
        [2, 4],
      ]),
    ).toEqual([]);
    expect(
      fitAll([
        [1, 5],
        [2, 5],
        [3, 5],
      ]),
    ).toEqual([]);
  });

  it('dice cuánto se aparta', () => {
    const [fit] = fitAll([
      [1, 1.1],
      [2, 1.9],
      [3, 3.1],
      [4, 3.9],
      [5, 5],
    ]);
    expect(fit!.quality).toBeGreaterThan(0.99);
    expect(fit!.error).toBeLessThan(0.12);
  });
});
