import { describe, expect, it } from 'vitest';
import { boilOf } from './boil';

const water = (temperature: number, steam = 0, volume = 0.5) =>
  boilOf({ steam, capacity: 1, temperature, volume }, 0);

describe('cómo se ve hervir', () => {
  it('fría no hace nada, y vacío tampoco', () => {
    expect(water(20)).toEqual({ rolling: 0, simmer: 0, vapour: 0 });
    expect(water(100, 0.01, 0)).toEqual({ rolling: 0, simmer: 0, vapour: 0 });
  });

  it('primero humea, luego suelta burbujas pequeñas y al final hierve', () => {
    expect(water(62).vapour).toBeGreaterThan(0);
    expect(water(62).simmer).toBe(0);
    expect(water(90).simmer).toBeGreaterThan(0.5);
    expect(water(90).rolling).toBe(0);
    const boiling = water(100, 0.001);
    expect(boiling.rolling).toBeGreaterThan(0.6);
    expect(boiling.vapour).toBeGreaterThan(water(99).vapour);
  });

  it('en una campana de vacío hierve fría', () => {
    expect(water(30, 0.002).rolling).toBe(1);
    expect(water(30, 0.002).simmer).toBe(0);
  });

  it('algo al rojo dentro la hace hervir aunque esté fría', () => {
    const quenched = boilOf({ steam: 0, capacity: 1, temperature: 25, volume: 0.5 }, 1500);
    expect(quenched.rolling).toBe(1);
  });
});
