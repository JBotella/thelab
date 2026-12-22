import { describe, expect, it } from 'vitest';
import {
  convexParts,
  curve,
  isInside,
  outlineArea,
  outlineFlaw,
  triangulate,
  type Outline,
  type Point2,
} from './outline';

const ring = (count: number, radius: number | ((i: number) => number), center: Point2 = [0, 0]) =>
  Array.from({ length: count }, (_, i): Point2 => {
    const angle = (i / count) * 2 * Math.PI;
    const r = typeof radius === 'number' ? radius : radius(i);
    return [center[0] + Math.cos(angle) * r, center[1] + Math.sin(angle) * r];
  });
const square: Outline = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const comb: Outline = [
  [0, 0],
  [7, 0],
  [7, 4],
  [6, 4],
  [6, 1],
  [4, 1],
  [4, 4],
  [3, 4],
  [3, 1],
  [1, 1],
  [1, 4],
  [0, 4],
];

const cases: Record<string, [Outline, Outline[]]> = {
  cuadrado: [square, []],
  'del revés': [square.toReversed(), []],
  peine: [comb, []],
  estrella: [ring(20, (i) => (i % 2 ? 0.4 : 1)), []],
  'con un punto a mitad de un lado': [
    [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ],
    [],
  ],
  arandela: [ring(24, 1), [ring(20, 0.6)]],
  'cuatro agujeros alineados': [
    square,
    [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].map((z) => ring(20, 0.3, [x, z]))),
  ],
  'agujeros en un peine': [comb, [0.5, 3.5, 6.5].map((x) => ring(12, 0.2, [x, 2]))],
  'estrella con agujeros': [
    ring(24, (i) => (i % 2 ? 0.6 : 1)),
    [ring(20, 0.2), ring(8, 0.1, [0.4, 0]), ring(8, 0.1, [-0.4, 0]), ring(8, 0.1, [0, 0.4])],
  ],
};

describe.each(Object.entries(cases))('%s', (_, [outline, holes]) => {
  const area = outlineArea(outline, holes);

  it('es válido, y los triángulos lo llenan sin pisarse', () => {
    expect(outlineFlaw(outline, holes)).toBeNull();
    const triangles = triangulate(outline, holes);
    expect(triangles.reduce((sum, part) => sum + outlineArea(part), 0)).toBeCloseTo(area, 6);
    for (const triangle of triangles) {
      const at = (axis: 0 | 1) => triangle.reduce((sum, point) => sum + point[axis], 0) / 3;
      const center: Point2 = [at(0), at(1)];
      expect(isInside(center, outline)).toBe(true);
      expect(holes.some((hole) => isInside(center, hole))).toBe(false);
    }
  });

  it('se parte en menos trozos, todos convexos', () => {
    const parts = convexParts(outline, holes);
    expect(parts.reduce((sum, part) => sum + outlineArea(part), 0)).toBeCloseTo(area, 6);
    expect(parts.length).toBeLessThanOrEqual(triangulate(outline, holes).length);
  });
});

it('un contorno convexo queda de una pieza', () => {
  expect(convexParts(square)).toHaveLength(1);
  expect(convexParts(ring(24, 1))).toHaveLength(1);
});

it('las curvas miden lo que deben', () => {
  const disc = curve([
    { at: [-1, 0], bulge: 0.5 },
    { at: [1, 0], bulge: 0.5 },
  ]);
  expect(outlineArea(disc) / Math.PI).toBeCloseTo(1, 1);
  // Curvado hacia dentro, le quita lo mismo que le daría hacia fuera.
  const bent = (bulge: number) =>
    outlineArea(curve([{ at: square[0]!, bulge }, ...square.slice(1).map((at) => ({ at }))]));
  expect(bent(0.2) - 4).toBeCloseTo(4 - bent(-0.2));
  const rounded = curve(square.map((at) => ({ at, round: 0.5 })));
  expect(outlineArea(rounded)).toBeCloseTo(4 - (4 - Math.PI) * 0.25, 1);
  expect(outlineFlaw(rounded)).toBeNull();
  // Uno que no cabe se queda en el mayor posible.
  expect(outlineArea(curve(square.map((at) => ({ at, round: 9 }))))).toBeCloseTo(Math.PI, 1);
});

it('dice qué está mal', () => {
  const bow: Outline = [
    [0, 0],
    [1, 1],
    [1, 0],
    [0, 1],
  ];
  expect(outlineFlaw(square.slice(0, 2))).toMatch('tres puntos');
  expect(outlineFlaw(bow)).toMatch('se cruza');
  expect(
    outlineFlaw([
      [0, 0],
      [2, 0],
      [1, 0],
      [1, 1],
    ]),
  ).toMatch('encima');
  expect(outlineFlaw(square, [ring(12, 0.3, [0.9, 0])])).toMatch('se sale');
  expect(outlineFlaw(square, [ring(12, 0.3, [5, 0])])).toMatch('se sale');
  expect(outlineFlaw(square, [ring(12, 0.3), ring(12, 0.3, [0.2, 0])])).toMatch('se tocan');
  expect(outlineFlaw(square, [ring(12, 0.5), ring(12, 0.1)])).toMatch('se tocan');
});
