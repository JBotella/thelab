import { describe, expect, it } from 'vitest';
import { moonAt, nextEclipse } from './moonModel';
import { circleSpeed, escapeSpeed, fall, KMS, pathOf, type Flyer } from './well';

describe('pozo de gravedad', () => {
  it('a 1 UA del Sol, 29,8 km/s dan la vuelta en un año, y 42,1 no vuelven', () => {
    expect(circleSpeed(1, 1)).toBeCloseTo(29.79, 1);
    expect(escapeSpeed(1, 1)).toBeCloseTo(42.12, 1);
    expect(pathOf(1, circleSpeed(1, 1), 1).period).toBeCloseTo(1, 3);
    expect(pathOf(1, 43, 1).far).toBe(Infinity);
  });

  it('siguiendo la caída paso a paso sale la misma elipse que con la fórmula', () => {
    const { near, period } = pathOf(1, 20, 1);
    let one: Flyer = { x: 1, z: 0, vx: 0, vz: 20 / KMS };
    let closest = 1;
    const steps = 20_000;
    for (let i = 0; i < steps; i++) {
      one = fall(one, 1, period / steps);
      closest = Math.min(closest, Math.hypot(one.x, one.z));
    }
    expect(closest).toBeCloseTo(near, 3);
    expect(Math.hypot(one.x - 1, one.z)).toBeLessThan(0.01);
  });
});

describe('eclipses', () => {
  it('de luna nueva a luna nueva pasan 29,53 días', () => {
    let [last, count, first] = [0, 0, 0];
    for (let day = 0; day < 3000; day += 0.01) {
      const { phase } = moonAt(day);
      if (phase < last) {
        count++;
        if (count === 1) first = day;
        if (count === 101) return expect((day - first) / 100).toBeCloseTo(29.53, 2);
      }
      last = phase;
    }
    expect.unreachable();
  });

  it('hay entre 4 y 7 al año; sin inclinación, unos 25', () => {
    const count = (tilt?: number) => {
      let [day, found] = [0, 0];
      for (;;) {
        day = nextEclipse(day, tilt).day;
        if (day > 3652.5) return found / 10;
        found++;
        day += 3;
      }
    };
    expect(count()).toBeGreaterThan(3.9);
    expect(count()).toBeLessThan(7.1);
    expect(count(0)).toBeCloseTo(24.7, 0);
  });
});
