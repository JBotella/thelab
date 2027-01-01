import { describe, expect, it } from 'vitest';
import { bessel1, brightness, firstMark, orders, type Target } from './diffraction';

const RED = 633e-9;
const AWAY = 4;

describe('difracción', () => {
  it('J₁ vale lo de las tablas', () => {
    expect(bessel1(1)).toBeCloseTo(0.44005, 4);
    expect(bessel1(3.8317)).toBeCloseTo(0, 4);
  });

  it('una rendija, un pelo y un agujero son oscuros justo donde dice la fórmula', () => {
    for (const kind of ['slit', 'wire', 'hole'] as const) {
      const target: Target = { kind, width: 7e-5 };
      const mark = firstMark(target, RED, AWAY)!;
      expect(brightness(target, RED, mark, AWAY)).toBeLessThan(1e-3);
      expect(brightness(target, RED, mark * 1.35, AWAY)).toBeGreaterThan(5e-3);
    }
  });

  it('dos rendijas a 0,1 mm dan una franja cada 25 mm, y en azul, más juntas', () => {
    const pair: Target = { kind: 'pair', width: 2e-5, apart: 1e-4 };
    expect(firstMark(pair, RED, AWAY)! * 1000).toBeCloseTo(25.3, 1);
    expect(firstMark(pair, 450e-9, AWAY)! * 1000).toBeCloseTo(18, 1);
    expect(brightness(pair, RED, 0.0253 / 2, AWAY)).toBeLessThan(0.01);
    expect(brightness(pair, RED, 0.0253, AWAY)).toBeGreaterThan(0.8);
  });

  it('una red de 600 rayas por mm solo deja dos órdenes a cada lado', () => {
    const found = orders(1e-3 / 600, RED);
    expect(found).toHaveLength(5);
    expect((found[3]! * 180) / Math.PI).toBeCloseTo(22.3, 1);
  });

  it('en el interferómetro, media onda de espejo es una franja entera', () => {
    const at = (path: number) => brightness({ kind: 'interferometer', path }, RED, 0, AWAY);
    expect(at(0)).toBeCloseTo(1, 5);
    expect(at(RED / 4)).toBeCloseTo(0, 5);
    expect(at(RED / 2)).toBeCloseTo(1, 5);
  });
});
