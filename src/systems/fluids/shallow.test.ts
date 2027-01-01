import { describe, expect, it } from 'vitest';
import { ShallowChannel } from './shallow';

const G = 9.81;
const flat = (cells: number, cell = 0.05) => new ShallowChannel(cell, new Float64Array(cells));

describe('agua poco profunda', () => {
  it('en reposo sobre un fondo con cuesta, no se mueve', () => {
    const bed = Float64Array.from({ length: 200 }, (_, i) => Math.max(0, (i - 100) * 0.006));
    const water = new ShallowChannel(0.05, bed);
    water.fill(0.4);
    const before = water.volume;
    water.step(5, G);
    expect(water.fastest).toBeLessThan(1e-6);
    expect(water.volume).toBeCloseTo(before, 9);
  });

  it('una presa que se rompe en seco: junto a ella quedan 4/9 de la altura (Ritter)', () => {
    const water = flat(400);
    water.fill(0.9, 0, 200);
    water.step(0.8, G);
    expect(water.depth[200]! / 0.9).toBeCloseTo(4 / 9, 1);
    // El frente corre a 2√(gh) sin rozamiento; con él, algo menos.
    const front = water.depth.findLastIndex((h) => h > 0.002);
    const speed = ((front - 200) * 0.05) / 0.8;
    expect(speed).toBeGreaterThan(Math.sqrt(G * 0.9) * 1.2);
    expect(speed).toBeLessThan(Math.sqrt(G * 0.9) * 2);
  });

  it('una ola larga y baja corre a √(gh)', () => {
    const water = flat(600);
    water.fill(0.4);
    const pulse = (t: number) => 0.05 * Math.exp(-(((t - 0.8) / 0.3) ** 2));
    let time = 0;
    const crest = () => water.depth.indexOf(Math.max(...water.depth)) * 0.05;
    const until = (goal: number) => {
      for (; time < goal; time += 1 / 60) water.step(1 / 60, G, pulse(time));
      return crest();
    };
    const [from, to] = [until(3), until(7)];
    expect((to - from) / 4).toBeCloseTo(Math.sqrt(G * 0.4), 0);
  });

  it('con la compuerta cerrada no pasa agua, y nunca se pierde', () => {
    const water = flat(200);
    water.fill(0.8, 0, 80);
    const before = water.volume;
    water.step(3, G, 0, 80);
    expect(Math.max(...water.depth.slice(80))).toBe(0);
    water.step(2, G);
    expect(water.volume + water.drained).toBeCloseTo(before, 6);
  });
});
