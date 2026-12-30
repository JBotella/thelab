import { expect, it } from 'vitest';
import { altitudeOf, daysOf, horizonAt, sunAt, toRoom } from '@/systems/astronomy/ephemeris';
import { NORMAL_CONDITIONS } from './simulation';
import { sunFrom } from './sun';
import { weatherOf } from './weather';

const MADRID = { name: 'Madrid', latitude: 40.42, longitude: -3.7, zone: 'Europe/Madrid' };
const SYDNEY = { name: 'Sídney', latitude: -33.87, longitude: 151.2, zone: 'Australia/Sydney' };
const POLE = { name: 'Polo Norte', latitude: 90, longitude: 0, zone: null };

it('el sol está donde lo pone el planetario', () => {
  for (const [place, date, hour, instant] of [
    [MADRID, '2026-06-21', 14, '2026-06-21T12:00:00Z'],
    [MADRID, '2026-12-30', 9.5, '2026-12-30T08:30:00Z'],
    [SYDNEY, '2026-01-10', 17, '2026-01-10T06:00:00Z'],
    [POLE, '2026-06-21', 3, '2026-06-21T03:00:00Z'],
  ] as const) {
    const days = daysOf(new Date(instant));
    const horizon = horizonAt(days, place.latitude, place.longitude);
    const way = toRoom(sunAt(days), horizon);
    sunFrom(place, date, hour).forEach((n, i) => expect(n).toBeCloseTo(way[i]!, 2));
    expect(altitudeOf(sunAt(days), horizon)).toBeGreaterThan(0);
  }
});

it('en verano da más luz que en invierno, y en el polo no se pone', () => {
  const at = (place: typeof MADRID | typeof POLE, date: string, hour: number) =>
    weatherOf({ ...NORMAL_CONDITIONS, place, date, hour });
  expect(at(MADRID, '2026-06-21', 14).toSun[1]).toBeGreaterThan(0.94);
  expect(at(MADRID, '2026-12-21', 13).toSun[1]).toBeLessThan(0.46);
  expect(at(MADRID, '2026-06-21', 21).dark).toBe(false);
  expect(at(MADRID, '2026-12-21', 21).dark).toBe(true);
  // En el hemisferio norte, a mediodía está al sur.
  expect(at(MADRID, '2026-06-21', 14).toSun[2]).toBeGreaterThan(0);
  for (let hour = 0; hour < 24; hour++)
    expect(at(POLE, '2026-06-21', hour).toSun[1]).toBeGreaterThan(0.3);
});
