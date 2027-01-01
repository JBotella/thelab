import { describe, expect, it } from 'vitest';
import {
  BREAKDOWN,
  fieldAt,
  noteAt,
  sparkLength,
  strikeGoal,
  topVoltage,
  TUNE_LASTS,
} from './tesla';

describe('bobina de Tesla', () => {
  it('para el doble de chispa hace falta cuatro veces más potencia', () => {
    expect(sparkLength(10_000)).toBeCloseTo(4.3, 1);
    expect(sparkLength(4000)).toBeCloseTo(2 * sparkLength(1000), 6);
  });

  it('salta a lo más cercano, y a nada que quede fuera de su alcance', () => {
    const goals = [
      { id: 'lejos', at: [3, 0, 0] as const },
      { id: 'cerca', at: [2, 0, 0] as const },
    ];
    for (const luck of [0, 0.5, 0.95])
      expect(strikeGoal([0, 0, 0], 0.5, 4, goals, luck)?.id).toBe('cerca');
    expect(strikeGoal([0, 0, 0], 0.5, 1, goals, 0.5)).toBeNull();
  });

  it('el campo baja con el cuadrado de la distancia, y junto al anillo no pasa del que rompe el aire', () => {
    const volts = topVoltage(10_000, 0.7);
    expect(fieldAt(volts, 0.7, 4)).toBeCloseTo(fieldAt(volts, 0.7, 2) / 4, 6);
    expect(fieldAt(volts, 0.7, 0.7)).toBeLessThan(BREAKDOWN);
    expect(volts).toBeGreaterThan(400e3);
  });

  it('la melodía empieza en mi y se repite', () => {
    expect(noteAt(0.1)).toBeCloseTo(329.6, 0);
    expect(noteAt(TUNE_LASTS + 0.1)).toBeCloseTo(329.6, 0);
  });
});
