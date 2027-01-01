import { describe, expect, it } from 'vitest';
import { crushForce, CRUSHABLES, yieldForce, yieldStrain } from './crushing';

const named = (is: string) => CRUSHABLES.find((one) => one.is === is)!;
const TONNE = 9810;

describe('aplastar', () => {
  it('cada uno cede donde dice la tabla: fuerza = límite × área', () => {
    // 250 MPa en un círculo de 20 cm: 800 t. 30 MPa en un cubo de 30 cm: 275 t.
    expect(yieldForce(named('steel'))! / TONNE).toBeCloseTo(800, -1);
    expect(yieldForce(named('concrete'))! / TONNE).toBeCloseTo(275, 0);
    expect(yieldForce(named('car'))! / TONNE).toBeCloseTo(5.1, 1);
    expect(yieldForce(named('rubber'))).toBeNull();
  });

  it('hasta ceder, el doble de bajada es el doble de fuerza', () => {
    for (const one of CRUSHABLES) {
      if (one.kind === 'rubber' || one.kind === 'structure') continue;
      const at = yieldStrain(one);
      expect(crushForce(one, at / 2)).toBeCloseTo(crushForce(one, at / 4) * 2, 3);
      expect(crushForce(one, at * 0.999) / yieldForce(one)!).toBeCloseTo(0.999, 3);
    }
  });

  it('salvo lo que se rompe, cuanto más abajo, más fuerza', () => {
    for (const one of CRUSHABLES) {
      if (one.kind === 'brittle') continue;
      let last = 0;
      for (let e = 0.005; e < 0.9; e += 0.005) {
        const force = crushForce(one, e);
        expect(force, `${one.name} al ${e}`).toBeGreaterThanOrEqual(last);
        last = force;
      }
    }
  });

  it('el hormigón, al romperse, deja de aguantar', () => {
    const block = named('concrete');
    const at = yieldStrain(block);
    expect(crushForce(block, at, true)).toBeLessThan(crushForce(block, at) * 0.1);
  });
});
