import { expect, it } from 'vitest';
import { calendar, clock } from './clock';

it('da la hora y la fecha como se leen', () => {
  expect(clock(9.5)).toBe('9:30');
  expect(clock(23.999)).toBe('23:59');
  expect(clock(24)).toBe('0:00');
  // La del laboratorio, sea cual sea el huso de este equipo.
  expect(calendar('2026-12-31')).toMatch(/jue.*31 de diciembre de 2026/);
});
