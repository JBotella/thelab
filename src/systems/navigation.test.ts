import { describe, expect, it } from 'vitest';
import { cardinalOf, headingOf, headingTo, metres, sideOf, turnTo } from './navigation';

describe('orientación', () => {
  it('el norte es −Z y el este, +X', () => {
    expect(headingOf(0, -1)).toBeCloseTo(0);
    expect(headingOf(1, 0)).toBeCloseTo(90);
    expect(headingOf(0, 1)).toBeCloseTo(180);
    expect(headingOf(-1, 0)).toBeCloseTo(270);
    expect([0, 44, 91, 180, 226, 270, 350].map(cardinalOf)).toEqual([
      'N',
      'NE',
      'E',
      'S',
      'SO',
      'O',
      'N',
    ]);
  });

  it('dice hacia qué lado girar, por el más corto', () => {
    expect(turnTo(350, 10)).toBeCloseTo(20);
    expect(turnTo(10, 350)).toBeCloseTo(-20);
    // Volando al sur, con la nave atrás.
    const back = turnTo(180, headingTo({ x: 0, z: 900 }, { x: 0, z: 0 }));
    expect(sideOf(back)).toBe('detrás');
    // Mirando al norte, algo al este queda a la derecha.
    expect(sideOf(turnTo(0, headingTo({ x: 0, z: 0 }, { x: 50, z: 0 })))).toBe('a la derecha');
    expect(sideOf(-45)).toBe('delante, a la izquierda');
  });

  it('las distancias se leen de un vistazo', () => {
    expect(metres(847)).toBe('850 m');
    expect(metres(2340)).toBe('2,3 km');
  });
});
