import { describe, expect, it } from 'vitest';
import {
  altitudeOf,
  apart,
  dateOf,
  daysOf,
  directionOf,
  horizonAt,
  moonAt,
  moonLit,
  planetAt,
  sunAt,
  toRoom,
} from './ephemeris';

const at = (iso: string) => daysOf(new Date(iso));
const declination = ([, , z]: readonly number[]) => (Math.asin(z!) * 180) / Math.PI;
const POLARIS = directionOf(37.95, 89.26);
const SIRIUS = directionOf(101.287, -16.716);

it('las fechas van y vuelven', () => {
  expect(at('2000-01-01T12:00:00Z')).toBe(0);
  expect(dateOf(at('2026-12-28T19:30:00Z')).toISOString()).toBe('2026-12-28T19:30:00.000Z');
});

it('el Sol está más alto en el solsticio de verano y sobre el ecuador en los equinoccios', () => {
  expect(declination(sunAt(at('2026-06-21T08:00:00Z')))).toBeCloseTo(23.44, 1);
  expect(declination(sunAt(at('2026-12-21T21:00:00Z')))).toBeCloseTo(-23.44, 1);
  expect(Math.abs(declination(sunAt(at('2026-03-20T14:45:00Z'))))).toBeLessThan(0.2);
});

it('la Polar está tan alta como la latitud, a cualquier hora, y al norte', () => {
  for (const latitude of [10, 40, 70]) {
    for (const hour of [0, 6, 17]) {
      const horizon = horizonAt(at('2026-05-03T00:00:00Z') + hour / 24, latitude);
      expect(Math.abs(altitudeOf(POLARIS, horizon) - latitude)).toBeLessThan(1);
      expect(toRoom(POLARIS, horizon)[2]).toBeLessThan(0);
    }
  }
});

it('a mediodía el Sol está al sur, y sale por el este', () => {
  const noon = horizonAt(at('2026-04-15T12:00:00Z'), 40);
  const [x, y, z] = toRoom(sunAt(at('2026-04-15T12:00:00Z')), noon);
  expect(Math.abs(x)).toBeLessThan(0.03);
  expect(z).toBeGreaterThan(0);
  expect((Math.asin(y) * 180) / Math.PI).toBeCloseTo(90 - 40 + 9.8, 0);
  const dawn = at('2026-03-20T06:30:00Z');
  expect(toRoom(sunAt(dawn), horizonAt(dawn, 40))[0]).toBeGreaterThan(0.9);
});

it('Sirio se ve en invierno a medianoche, y en verano no', () => {
  const winter = altitudeOf(SIRIUS, horizonAt(at('2027-01-01T00:00:00Z'), 40));
  const summer = altitudeOf(SIRIUS, horizonAt(at('2026-07-01T00:00:00Z'), 40));
  // Lo más alto que llega desde Madrid: 90 − 40 − 16,7.
  expect(winter).toBeCloseTo(33.3, 0);
  expect(summer).toBeLessThan(0);
});

describe('citas de verdad', () => {
  it('el eclipse de Sol del 12 de agosto de 2026, a las 17:46', () => {
    const days = at('2026-08-12T17:46:00Z');
    // Vista desde el centro de la Tierra: a menos de lo que ocupan los tres.
    expect(apart(sunAt(days), moonAt(days))).toBeLessThan(1.2);
    expect(moonLit(days)).toBeLessThan(0.001);
  });
  it('la luna llena del 25 de marzo de 2024 y el cuarto del 2 de abril', () => {
    expect(moonLit(at('2024-03-25T07:00:00Z'))).toBeGreaterThan(0.998);
    expect(moonLit(at('2024-04-02T03:15:00Z'))).toBeCloseTo(0.5, 1);
  });
  it('Júpiter y Saturno, juntos el 21 de diciembre de 2020', () => {
    const days = at('2020-12-21T18:00:00Z');
    expect(apart(planetAt('jupiter', days), planetAt('saturn', days))).toBeLessThan(0.4);
  });
  it('Venus nunca se separa del Sol más de 48 grados, ni Mercurio más de 29', () => {
    for (let days = 9000; days < 10_500; days += 3) {
      expect(apart(planetAt('venus', days), sunAt(days))).toBeLessThan(48);
      expect(apart(planetAt('mercury', days), sunAt(days))).toBeLessThan(29);
    }
  });
});

it.each([
  // Orto, mediodía y ocaso de sunrise-sunset.org.
  ['Madrid', 40.4168, -3.7038, '07:37:01', '12:16:21', '16:55:40'],
] as const)('%s: el Sol está donde toca a cada hora', (_, latitude, longitude, rise, noon, set) => {
  const height = (time: string, later = 0) => {
    const moment = at(`2026-12-28T${time}Z`) + later / 1440;
    return altitudeOf(sunAt(moment), horizonAt(moment, latitude, longitude));
  };
  // Al salir y al ponerse, el aire lo levanta 50 minutos de arco.
  expect(Math.abs(height(rise) + 0.833)).toBeLessThan(0.05);
  expect(Math.abs(height(set) + 0.833)).toBeLessThan(0.05);
  expect(Math.abs(height(noon, 60) - height(noon, -60))).toBeLessThan(0.05);
});
