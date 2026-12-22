import { describe, expect, it } from 'vitest';
import { distance, type Vec3 } from '@/core/math';
import { HangingCable, lengthOf, sharpestBend, type CablePlug } from './HangingCable';

const RADIUS = 0.01;
const plug = (point: Vec3, direction: Vec3 = [0, 1, 0]): CablePlug => ({ point, direction });
const floor = () => 0;
const nothing = () => null;

/** El mismo cable, ya quieto. */
function rest(from: CablePlug, to: CablePlug, ground: (point: Vec3) => number | null) {
  const cable = new HangingCable(RADIUS);
  cable.update(from, to, ground);
  let steps = 0;
  while (cable.update(from, to, ground) && steps < 900) steps++;
  return { cable, steps };
}

describe('cable eléctrico', () => {
  it('va de borne a borne y sale recto de cada uno', () => {
    const [a, b] = [plug([0, 0.3, 0]), plug([1, 0.5, 0], [1, 0, 0])];
    const { points } = rest(a, b, floor).cable;
    expect(points[0]).toEqual(a.point);
    expect(points.at(-1)).toEqual(b.point);
    expect(points[1]![1]).toBeGreaterThan(0.3);
    expect(points.at(-2)![0]).toBeGreaterThan(1);
  });

  it('cae y se apoya en el suelo sin atravesarlo', () => {
    const { points } = rest(plug([0, 0.3, 0]), plug([2, 0.3, 0]), floor).cable;
    const heights = points.map(([, y]) => y);
    expect(Math.min(...heights)).toBeGreaterThan(RADIUS * 0.9);
    expect(heights.filter((y) => y < RADIUS * 1.5).length).toBeGreaterThan(5);
  });

  it('en alto cuelga por debajo de sus bornes', () => {
    const { points } = rest(plug([0, 3, 0]), plug([2, 3, 0]), nothing).cable;
    expect(points[13]![1]).toBeLessThan(2.8);
    // Son 26 nudos: el centro cae entre los dos de en medio.
    expect((points[12]![0] + points[13]![0]) / 2).toBeCloseTo(1, 1);
  });

  it('se apoya en el borde de una mesa', () => {
    const table = ([x]: Vec3) => (x < 1 ? 0.9 : 0);
    const { points } = rest(plug([0.5, 1, 0]), plug([2, 0.3, 0]), table).cable;
    for (const [x, y] of points) if (x < 0.95) expect(y).toBeGreaterThan(0.9);
  });

  it('ni se estira ni se dobla en pico, y acaba quieto', () => {
    const { cable, steps } = rest(plug([0, 0.3, 0]), plug([1.5, 1, 0.4]), floor);
    expect(steps).toBeLessThan(900);
    expect(lengthOf(cable.points)).toBeLessThan(distance([0, 0.3, 0], [1.5, 1, 0.4]) * 1.5);
    expect(sharpestBend(cable.points)).toBeGreaterThan(0.2);
  });

  it('sigue a lo que se mueve', () => {
    const { cable } = rest(plug([0, 1, 0]), plug([1, 1, 0]), floor);
    for (let i = 1; i <= 60; i++) cable.update(plug([0, 1, 0]), plug([1 + i / 60, 1, 0]), floor);
    expect(cable.points.at(-1)).toEqual([2, 1, 0]);
    const tramos = cable.points.slice(1).map((point, i) => distance(point, cable.points[i]!));
    expect(Math.max(...tramos)).toBeLessThan(0.25);
  });
});
