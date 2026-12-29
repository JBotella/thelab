import { describe, expect, it } from 'vitest';
import { LIMITS, limitKey, maxOf, specOf } from './limits';
import { clampParam } from './params';

describe('límites de las piezas', () => {
  it.each(LIMITS)('$label se puede subir y no cambia de serie', (limit) => {
    const { type, key } = limit;
    const spec = specOf(limit);
    expect(spec.ceiling).toBeGreaterThan(spec.max);
    expect(spec.default).toBeLessThanOrEqual(spec.max);
    expect(maxOf(type, spec, {})).toBe(spec.max);
    const at = (value: number) => maxOf(type, spec, { [limitKey(type, key)]: value });
    expect(at(spec.max * 1.5)).toBe(spec.max * 1.5);
    expect(at(1e12)).toBe(spec.ceiling);
    expect(at(-5)).toBe(spec.min);
  });

  it('una pieza guardada por encima del máximo de serie se queda como está', () => {
    const spec = specOf(LIMITS[0]!);
    expect(clampParam(spec, spec.max * 3)).toBe(spec.max * 3);
    expect(clampParam(spec, 1e12)).toBe(spec.ceiling);
  });
});
