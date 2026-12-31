import { describe, expect, it } from 'vitest';
import { dragOf, type Facet } from './drag';

/** Un disco visto de frente, en aros: `facing` da lo de frente que está cada uno. */
const round = (facingAt: (r: number) => number): Facet[] =>
  Array.from({ length: 200 }, (_, i) => {
    const r = (i + 0.5) / 200;
    return { area: 2 * Math.PI * r * (1 / 200), facing: facingAt(r) };
  });
const flat = round(() => 1);
const ball = round((r) => Math.sqrt(1 - r * r));
const tip = round(() => 0.5);
const sharp = round(() => 0.1);

describe('resistencia de una forma', () => {
  it('una bola, un cono y un bloque dan lo que en los libros, o casi', () => {
    expect(dragOf(ball, ball).coefficient).toBeCloseTo(0.47, 2);
    expect(dragOf(tip, flat).coefficient).toBeCloseTo(0.5, 2);
    expect(dragOf(flat, flat).coefficient).toBeGreaterThan(0.9);
    expect(dragOf(flat, flat).area).toBeCloseTo(Math.PI, 3);
  });

  it('afinar por detrás ayuda, y una gota apenas estorba', () => {
    const drop = dragOf(ball, sharp).coefficient;
    expect(drop).toBeLessThan(dragOf(ball, flat).coefficient / 2);
    expect(dragOf(sharp, sharp).coefficient).toBe(0.04);
  });

  it('sin nada delante, nada', () => expect(dragOf([], []).area).toBe(0));
});
