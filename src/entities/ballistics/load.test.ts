import { describe, expect, it } from 'vitest';
import { AMMO, PROJECTILES, TIPS } from './data';
import { BURSTS, loadOf, usualOf } from './load';

const index = (name: string) => AMMO.findIndex((one) => one.name === name);
const load = (name: string, changes: Record<string, number> = {}) =>
  loadOf({ ammo: index(name), ...changes });
const kind = (name: string) => PROJECTILES.findIndex((one) => one.name === name) + 1;
const tip = (name: string) => TIPS.findIndex((one) => one.name === name) + 1;

describe('munición', () => {
  it('sin tocar nada sale como dice su ficha, también la de partidas antiguas', () => {
    AMMO.forEach((preset, ammo) => {
      const { ammo: round, isChanged, strain, isUnstable } = loadOf({ ammo });
      expect(isChanged, preset.name).toBe(false);
      expect(round.speed, preset.name).toBeCloseTo(preset.speed, 6);
      expect(round.mass).toBe(preset.mass);
      expect(round.diameter).toBeCloseTo(preset.diameter, 9);
      expect(strain).toBeCloseTo(1, 6);
      expect(isUnstable, preset.name).toBe(false);
      // Escribir lo mismo que trae no es cambiarla.
      expect(loadOf({ ammo, ...usualOf(preset) }).isChanged).toBe(false);
    });
  });

  it('las cinco primeras no se mueven de sitio: las partidas guardan su número', () => {
    expect(AMMO.slice(0, 5).map(({ name }) => name)).toEqual([
      'Bola de goma',
      'Balín de aire',
      'Lenta y pesada',
      'Rápida y ligera',
      'De punta dura',
    ]);
    expect(new Set(AMMO.map(({ name }) => name)).size).toBe(AMMO.length);
  });

  it('las energías son las que se conocen', () => {
    const joules = (name: string) => {
      const { mass, speed } = load(name).ammo;
      return (mass * speed ** 2) / 2;
    };
    for (const [name, low, high] of [
      ['.22 LR', 120, 180],
      ['9 mm Parabellum', 480, 600],
      ['.45 ACP', 450, 560],
      ['5,56 × 45 OTAN', 1650, 1850],
      ['7,62 × 51 OTAN', 3200, 3600],
      ['.50 BMG', 15000, 18500],
    ] as const) {
      expect(joules(name), name).toBeGreaterThan(low);
      expect(joules(name), name).toBeLessThan(high);
    }
  });

  it('más pólvora corre más, pero cada vez menos, y aprieta más', () => {
    const speeds = [0.4, 0.8, 1.6, 3.2].map(
      (powder) => load('9 mm Parabellum', { powder }).ammo.speed,
    );
    expect(speeds[1]!).toBeGreaterThan(speeds[0]! * 1.15);
    expect(speeds[1]!).toBeLessThan(speeds[0]! * Math.SQRT2);
    expect(speeds[3]! / speeds[2]!).toBeLessThan(speeds[1]! / speeds[0]!);
    expect(load('9 mm Parabellum', { powder: 1.6 }).strain).toBeGreaterThan(BURSTS);
    // Por mucha que se eche, los gases no pueden ir más deprisa que ellos mismos.
    expect(load('9 mm Parabellum', { powder: 500 }).ammo.speed).toBeLessThan(4000);
  });

  it('con el doble de peso sale más despacio, y con un cañón más largo, más deprisa', () => {
    const usual = load('7,62 × 51 OTAN').ammo.speed;
    const heavy = load('7,62 × 51 OTAN', { grams: 19 }).ammo.speed;
    expect(heavy / usual).toBeGreaterThan(0.68);
    expect(heavy / usual).toBeLessThan(0.8);
    const short = load('7,62 × 51 OTAN', { barrel: 300 }).ammo.speed;
    expect(short / usual).toBeGreaterThan(0.75);
    expect(short / usual).toBeLessThan(0.93);
    expect(load('Balín de aire', { grams: 2 }).ammo.speed).toBeCloseTo(85);
  });

  it('una bala demasiado larga para su calibre da tumbos', () => {
    const long = load('5,56 × 45 OTAN', { grams: 12 });
    expect(long.isUnstable).toBe(true);
    expect(long.ammo.drag).toBeGreaterThan(load('5,56 × 45 OTAN').ammo.drag * 2);
  });

  it('el material y la punta cambian cómo entra', () => {
    const { ammo } = load('9 mm Parabellum', { projectile: kind('Acero'), tip: tip('Plana') });
    expect(ammo.nose).toBe('hard');
    expect(ammo.bite).toBeLessThan(1);
    expect(load('9 mm Parabellum', { tip: tip('Hueca') }).ammo.tumble).toBeGreaterThan(
      load('9 mm Parabellum').ammo.tumble,
    );
  });
});
