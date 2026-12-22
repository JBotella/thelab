import { describe, expect, it } from 'vitest';
import { isLightOn, NORMAL_CONDITIONS, type SimulationRules } from './simulation';
import { NOON_SUN, weatherOf } from './weather';

const at = (rules: Partial<SimulationRules>) => weatherOf({ ...NORMAL_CONDITIONS, ...rules });

describe('clima', () => {
  it('a las 12 y sin nubes llega todo el sol, desde donde siempre', () => {
    const { direct, diffuse, toSun, dark } = at({});
    expect(direct).toBeCloseTo(1000);
    expect(diffuse).toBe(0);
    expect(dark).toBe(false);
    const length = Math.hypot(...NOON_SUN);
    toSun.forEach((n, i) => expect(n).toBeCloseTo(NOON_SUN[i as 0] / length));
  });

  it('sale por el este, se pone por el oeste y de noche no hay', () => {
    expect(at({ hour: 9 }).toSun[0]).toBeGreaterThan(0.5);
    expect(at({ hour: 18 }).toSun[0]).toBeLessThan(-0.5);
    expect(at({ hour: 9 }).direct).toBeLessThan(at({ hour: 12 }).direct);
    for (const hour of [0, 4, 23, 24])
      expect(at({ hour })).toMatchObject({ direct: 0, dark: true });
  });

  it('cubierto llega la cuarta parte, sin sol directo', () => {
    const { direct, diffuse } = at({ clouds: 1 });
    expect(direct).toBe(0);
    expect(diffuse).toBeCloseTo(250);
  });

  it('la lluvia trae nubes, y sin aire no hay ni una cosa ni la otra', () => {
    expect(at({ rain: 10 }).clouds).toBeGreaterThan(0.7);
    expect(at({ rain: 10, clouds: 1, air: 0 })).toMatchObject({ rain: 0, clouds: 0, direct: 1000 });
  });

  it('las farolas se encienden solas al anochecer, salvo que se toquen', () => {
    expect(isLightOn({}, 'yard', false)).toBe(false);
    expect(isLightOn({}, 'yard', true)).toBe(true);
    expect(isLightOn({ yard: false }, 'yard', true)).toBe(false);
    expect(isLightOn({}, 'hall', true)).toBe(true);
    expect(isLightOn({ hall: false }, 'hall', false)).toBe(false);
  });
});
