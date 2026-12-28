import { beforeEach, expect, it } from 'vitest';
import {
  changeSky,
  DAILY_PACE,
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
