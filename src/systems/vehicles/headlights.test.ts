import { expect, it } from 'vitest';
import { headlightsOn } from './headlights';

const DAY = { dark: false, rain: 0 };
const NIGHT = { dark: true, rain: 0 };

it('sin tocarlos, solo van encendidos al conducir de noche o con lluvia', () => {
  expect(headlightsOn(null, true, DAY)).toBe(false);
  expect(headlightsOn(null, true, NIGHT)).toBe(true);
  expect(headlightsOn(null, true, { dark: false, rain: 8 })).toBe(true);
  expect(headlightsOn(null, false, NIGHT)).toBe(false);
});

it('a mano mandan siempre, también con el coche vacío', () => {
  expect(headlightsOn(true, false, DAY)).toBe(true);
  expect(headlightsOn(false, true, NIGHT)).toBe(false);
});
