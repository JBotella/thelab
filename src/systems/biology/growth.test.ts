import { describe, expect, it } from 'vitest';
import { SPECIES } from '@/entities/biology/data';
import { doublings, grow, multiply, photosynthesis } from './growth';

describe('las bacterias', () => {
  it('a 39 °C se duplican cada 20 minutos, y en la nevera no crecen', () => {
    expect(1 / doublings(39) / 60).toBeCloseTo(20, 5);
    expect(1 / doublings(37) / 60).toBeLessThan(23);
    expect(doublings(4)).toBe(0);
    expect(doublings(50)).toBe(0);
    // En la cocina, unas seis veces más despacio.
    expect(doublings(37) / doublings(20)).toBeGreaterThan(3);
  });

  it('una sola llega al millón en veinte duplicaciones, y para cuando no hay comida', () => {
    expect(multiply(1, 1e12, doublings(39), 20 * 1200) / 2 ** 20).toBeCloseTo(1, 2);
    expect(multiply(1, 1e9, doublings(39), 200 * 1200)).toBeCloseTo(1e9, -3);
  });
});

it('más luz da más burbujas, pero cada vez se nota menos', () => {
  const at = (light: number) => photosynthesis(light, 25, 1);
  expect(at(0)).toBe(0);
  expect(at(0.5) - at(0.25)).toBeLessThan(at(0.25) - at(0));
  expect(photosynthesis(1, 50, 1)).toBe(0);
});

describe('las plantas', () => {
  const [bean] = SPECIES;
  it('con luz y agua crecen hasta su tamaño', () => {
    expect(grow(bean!, 2, 12, 0.5).height).toBe(0);
    expect(grow(bean!, 60, 12, 0.5).height / bean!.tall).toBeGreaterThan(0.9);
  });

  it('a oscuras se estiran más al principio, pálidas, y luego mueren', () => {
    const [dark, lit] = [grow(bean!, 9, 0, 0.5), grow(bean!, 9, 12, 0.5)];
    expect(dark.height).toBeGreaterThan(lit.height * 1.5);
    expect(dark.green).toBeLessThan(0.2);
    expect(grow(bean!, 20, 0, 0.5).alive).toBe(false);
  });

  it('sin agua no brotan', () => {
    expect(grow(bean!, 15, 12, 0).height).toBe(0);
  });
});
