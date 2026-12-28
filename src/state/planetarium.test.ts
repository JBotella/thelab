import { beforeEach, expect, it } from 'vitest';
import { globeDays } from '@/entities/astronomy/globe';
import { altitudeOf, horizonAt, planetAt, sunAt } from '@/systems/astronomy/ephemeris';
import {
  changeSky,
  DAILY_PACE,
  highestMoment,
  momentOf,
  passSky,
  setMoment,
  toggleNight,
  usePlanetarium,
} from './planetariumStore';

const moment = () => momentOf(usePlanetarium.getState().days);

beforeEach(() => {
  changeSky({ pace: 0 });
  setMoment({ date: '2026-08-12', hour: 22 });
});

it('cambia el día sin cambiar la hora, y al revés', () => {
  expect(moment().date).toBe('2026-08-12');
  expect(moment().hour).toBeCloseTo(22);
  setMoment({ hour: 0 });
  expect(moment().date).toBe('2026-08-12');
  expect(moment().hour).toBeCloseTo(0);
  setMoment({ date: '2027-01-05' });
  expect(moment()).toEqual({ date: '2027-01-05', hour: expect.closeTo(0) as number });
  // Al borrar la fecha no se queda sin cielo.
  setMoment({ date: '' });
  expect(moment().date).toBe('2027-01-05');
});

it('parado no pasa el tiempo, y acelerado una noche dura menos de un minuto', () => {
  passSky(10);
  expect(moment().hour).toBeCloseTo(22);
  toggleNight();
  for (let i = 0; i < 48 * 60; i++) passSky(1 / 60);
  expect(moment()).toEqual({ date: '2026-08-13', hour: expect.closeTo(6, 1) as number });
});

it('a días, la hora no se mueve', () => {
  changeSky({ pace: DAILY_PACE });
  for (let i = 0; i < 300; i++) passSky(1 / 60);
  expect(moment()).toEqual({ date: '2026-09-06', hour: expect.closeTo(22) as number });
});

it('para enseñar algo busca la hora en que está más alto, sin cambiar de día', () => {
  const { days } = usePlanetarium.getState();
  const jupiter = planetAt('jupiter', days);
  const best = highestMoment(jupiter, days, 40);
  expect(momentOf(best).date).toBe(momentOf(days).date);
  for (let hour = -0.4; hour < 0.4; hour += 0.1) {
    const other = altitudeOf(jupiter, horizonAt(best + hour, 40));
    expect(altitudeOf(jupiter, horizonAt(best, 40))).toBeGreaterThanOrEqual(other - 0.1);
  }
});

it('la esfera celeste: el Sol del 21 de junio y el del 21 de diciembre, a mediodía', () => {
  const height = (day: number) => {
    const days = globeDays(day, 12);
    return altitudeOf(sunAt(days), horizonAt(days, 40));
  };
  expect(height(172)).toBeCloseTo(73.4, 0);
  expect(height(355)).toBeCloseTo(26.6, 0);
});
