import { describe, expect, it } from 'vitest';
import { ISOTOPES } from '@/entities/quantum/data';
import { crosses, Dice, photonEnergy, remains, slitPattern } from './particles';

const [americium, strontium, cobalt, protactinium] = ISOTOPES;

describe('los rayos', () => {
  it('alfa se para con un papel, beta con unos milímetros de aluminio y gamma, a medias con plomo', () => {
    const paper = 0.01 * 0.8;
    expect(crosses(americium!, paper)).toBe(0);
    expect(crosses(strontium!, paper)).toBeGreaterThan(0.9);
    expect(crosses(strontium!, 0.5 * 2.7)).toBe(0);
    // 1,07 cm de plomo dejan pasar la mitad de los de cobalto.
    expect(crosses(cobalt!, 1.07 * 11.34)).toBeCloseTo(0.5, 2);
  });

  it('a los 4 cm de aire ya no quedan alfas', () => {
    expect(crosses(americium!, 3 * 0.0012)).toBe(1);
    expect(crosses(americium!, 5 * 0.0012)).toBe(0);
  });

  it('cada 70 segundos queda la mitad', () => {
    expect(remains(protactinium!, 70)).toBeCloseTo(0.5);
    expect(remains(protactinium!, 210)).toBeCloseTo(0.125);
    expect(remains(cobalt!, 1e6)).toBe(1);
  });
});

it('el azar sale de media lo que se le pide', () => {
  const dice = new Dice(7);
  for (const mean of [0.3, 4, 80]) {
    let sum = 0;
    for (let i = 0; i < 4000; i++) sum += dice.poisson(mean);
    expect(Math.abs(sum / 4000 / mean - 1), String(mean)).toBeLessThan(0.05);
  }
});

it('las franjas están a λ·L/d, y desaparecen si se mira por dónde pasa cada una', () => {
  const slits = { gap: 1e-4, width: 2e-5, wave: 650e-9, away: 1 };
  const fringe = (650e-9 * 1) / 1e-4;
  expect(slitPattern(0, slits, false)).toBe(1);
  expect(slitPattern(fringe / 2, slits, false)).toBeLessThan(0.001);
  expect(slitPattern(fringe, slits, false)).toBeGreaterThan(0.8);
  expect(slitPattern(fringe / 2, slits, true)).toBeGreaterThan(0.4);
});

it('un fotón de luz verde lleva 2,4 eV', () => {
  expect(photonEnergy(517)).toBeCloseTo(2.4, 2);
});
