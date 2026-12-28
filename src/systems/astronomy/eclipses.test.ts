import { describe, expect, it } from 'vitest';
import { cityNamed } from './cities';
import { angleBetween, coverOf, depthOf, spreadFrom } from './eclipses';
import {
  daysOf,
  directionOf,
  moonShade,
  nextLunarEclipse,
  nextSolarEclipse,
  sunAndMoonFrom,
} from './ephemeris';

const at = (iso: string) => daysOf(new Date(iso));
const covered = (iso: string, city: string) => {
  const { sun, moon } = sunAndMoonFrom(at(iso), cityNamed(city));
  return coverOf(sun.size, moon.size, angleBetween(sun.way, moon.way));
};
const shaded = (iso: string) => {
  const shade = moonShade(at(iso));
  return shade ? depthOf(shade) : 0;
};

it('lo que un disco tapa de otro', () => {
  expect(coverOf(1, 1, 2)).toBe(0);
  expect(coverOf(1, 1, 0)).toBe(1);
  expect(coverOf(1, 1.1, 0.05)).toBe(1);
  // Uno más pequeño, dentro: un eclipse anular.
  expect(coverOf(1, 0.9, 0.05)).toBeCloseTo(0.81);
  expect(coverOf(1, 1, 1)).toBeCloseTo(0.391, 3);
});

describe('eclipses que han pasado o pasarán', () => {
  it('el 12 de agosto de 2026: total en Burgos, y en Madrid, por muy poco, no', () => {
    expect(covered('2026-08-12T18:29:10Z', 'Burgos')).toBe(1);
    const madrid = covered('2026-08-12T18:32:14Z', 'Madrid');
    expect(madrid).toBeGreaterThan(0.999);
    expect(madrid).toBeLessThan(1);
    expect(covered('2026-08-12T18:29:10Z', 'Buenos Aires')).toBe(0);
  });

  it('el 26 de enero de 2028, anular en Sevilla', () => {
    expect(covered('2028-01-26T16:55:52Z', 'Sevilla')).toBeCloseTo(0.827, 2);
  });

  it('el 14 de marzo de 2025, total de Luna; el del 18 de septiembre de 2024, apenas parcial', () => {
    expect(shaded('2025-03-14T06:58:00Z')).toBe(1);
    expect(shaded('2025-03-14T04:55:00Z')).toBe(0);
    expect(shaded('2024-09-18T02:44:00Z')).toBeGreaterThan(0.01);
    expect(shaded('2024-09-18T02:44:00Z')).toBeLessThan(0.08);
    expect(shaded('2025-03-28T06:58:00Z')).toBe(0);
  });

  it('busca el siguiente que se ve desde un sitio', () => {
    const sun = nextSolarEclipse(at('2026-12-28T00:00:00Z'), cityNamed('Ceuta'))!;
    expect(sun.kind).toBe('total');
    expect(sun.peak).toBeCloseTo(at('2027-08-02T08:47:37Z'), 2);
    expect(sun.begin).toBeLessThan(sun.peak - 0.03);
    const moon = nextLunarEclipse(at('2026-12-28T00:00:00Z'), cityNamed('Madrid'))!;
    expect(moon.cover).toBeGreaterThan(0.2);
    expect(shaded('2025-03-14T06:58:00Z')).toBe(1);
  });
});

it('ampliados, se tocan cuando se tocan de verdad, y lejos cada uno está en su sitio', () => {
  const sun = directionOf(10, 0);
  let last = -1;
  for (let degrees = 0; degrees < 40; degrees += 0.25) {
    const drawn = angleBetween(sun, spreadFrom(sun, directionOf(10 + degrees, 0), 4));
    const shown = (drawn * 180) / Math.PI;
    if (degrees <= 2.5) expect(shown).toBeCloseTo(degrees * 4);
    if (degrees >= 12) expect(shown).toBeCloseTo(degrees);
    expect(shown).toBeGreaterThan(last);
    last = shown;
  }
});
