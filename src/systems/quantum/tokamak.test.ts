import { describe, expect, it } from 'vitest';
import {
  burn,
  currentOf,
  meanReactivity,
  mostDensity,
  reactivity,
  volumeOf,
  type Plasma,
  type Tokamak,
} from './tokamak';

const ITER: Tokamak = { major: 6.2, field: 5.3 };
const settle = (one: Tokamak, density: number, megawatts: number) => {
  let plasma: Plasma = { heat: 0.1, fusion: 0, holds: 0, pressure: 0 };
  for (let i = 0; i < 60 * 60; i++) plasma = burn(one, density, megawatts, plasma.heat, 1 / 60);
  return plasma;
};

describe('tokamak', () => {
  it('la reacción va como en las tablas', () => {
    expect(reactivity(10) / 1e-22).toBeCloseTo(1.136, 2);
    expect(reactivity(20) / 1e-22).toBeCloseTo(4.33, 1);
  });

  it('con el centro más caliente, a pocos keV se funde más que con todo igual', () => {
    expect(meanReactivity(6) / reactivity(6)).toBeGreaterThan(1.5);
  });

  it('ITER sale con sus medidas de proyecto', () => {
    expect(currentOf(ITER)).toBeCloseTo(15, 5);
    expect(volumeOf(ITER)).toBeGreaterThan(780);
    expect(volumeOf(ITER)).toBeLessThan(880);
    expect(mostDensity(ITER)).toBeCloseTo(1.19, 1);
  });

  it('con 50 MW, ITER da unas diez veces más; uno pequeño, casi nada', () => {
    const big = settle(ITER, 0.85 * mostDensity(ITER), 50);
    // Su escenario de referencia: 500 MW, diez veces lo que entra y 1,8 de presión normalizada.
    expect(big.fusion / 50).toBeGreaterThan(8);
    expect(big.fusion / 50).toBeLessThan(12);
    expect(big.pressure).toBeCloseTo(1.8, 1);
    const small: Tokamak = { major: 1.2, field: 3.5 };
    expect(settle(small, 0.5 * mostDensity(small), 5).fusion / 5).toBeLessThan(0.3);
  });
});
