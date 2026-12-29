import { describe, expect, it } from 'vitest';
import { STRENGTHS } from '@/entities/ground/data';
import { mercalli, shakeAt, Sway, swayPitch } from './quake';
import { breaksAt, pull, push } from './strength';

const of = (name: string) => STRENGTHS.find((material) => material.name.startsWith(name))!;

describe('lo que aguanta cada material', () => {
  it('al principio todos siguen a Hooke', () => {
    expect(pull(of('Acero'), 0.001)).toBeCloseTo(200, 5);
    expect(push(of('Hormigón'), 0.001)).toBeCloseTo(30, 5);
  });

  it('llegan justo a lo que dicen las tablas', () => {
    for (const material of STRENGTHS) {
      const most = Math.max(
        ...Array.from({ length: 2001 }, (_, i) => pull(material, (material.stretch * i) / 2000)),
      );
      expect(Math.abs(most / material.tension - 1), material.name).toBeLessThan(0.05);
    }
  });

  it('el hormigón aguanta diez veces más aplastado que estirado', () => {
    const concrete = of('Hormigón');
    const crushed = push(concrete, breaksAt(concrete, false));
    const torn = pull(concrete, breaksAt(concrete, true));
    expect(crushed / torn).toBeGreaterThan(10);
  });

  it('un metal no se parte al aplastarlo', () => {
    expect(breaksAt(of('Cobre'), false)).toBe(Infinity);
  });
});

describe('los terremotos', () => {
  it('la aceleración es la del movimiento', () => {
    for (const quake of [false, true]) {
      const h = 1e-3;
      const at = (t: number) => shakeAt(t, 1.5, 0.03, quake).offset;
      const t = 4.9;
      const real = (at(t + h) - 2 * at(t) + at(t - h)) / h ** 2;
      expect(shakeAt(t, 1.5, 0.03, quake).acceleration).toBeCloseTo(real, 1);
    }
  });

  it('un cuarto de g es un ocho en la escala de Mercalli', () => {
    expect(mercalli(0.25 * 9.81)).toBeGreaterThan(6.8);
    expect(mercalli(0.25 * 9.81)).toBeLessThan(8.2);
    expect(mercalli(0.001)).toBe(1);
  });

  const swing = (floors: number, frequency: number, hasDamper = false) => {
    const sway = new Sway(floors, 0.02, hasDamper);
    let most = 0;
    for (let t = 0; t < 30; t += 1 / 60) {
      sway.step(
        1 / 60,
        -0.01 * (2 * Math.PI * frequency) ** 2 * Math.sin(2 * Math.PI * frequency * t),
      );
      if (t > 20) most = Math.max(most, Math.abs(sway.top));
    }
    return most;
  };

  it('cada edificio se mueve mucho solo a su frecuencia', () => {
    expect(swayPitch(10)).toBe(1);
    expect(swing(10, 1)).toBeGreaterThan(swing(10, 2.5) * 5);
    expect(swing(4, 2.5)).toBeGreaterThan(swing(4, 1) * 5);
    // 1,3 / (2 · 0,02) veces lo que se mueve el suelo.
    expect(swing(10, 1)).toBeGreaterThan(0.26);
    expect(swing(10, 1)).toBeLessThan(0.36);
  });

  it('un contrapeso arriba le quita casi todo el vaivén', () => {
    expect(swing(10, 1, true)).toBeLessThan(swing(10, 1) / 2.5);
  });
});
