import { describe, expect, it } from 'vitest';
import { volumeOf } from '@/core/geometry';
import { bite, blocksOf, cellVolume, leftIn, piecesOf, shapesOf, wholeKerf } from './kerf';

const sheet = () => wholeKerf([0.2, 0.005, 0.1]);

describe('corte', () => {
  it('entera es una sola caja, con sus medidas', () => {
    const kerf = sheet();
    expect(blocksOf(kerf)).toHaveLength(1);
    expect(shapesOf(kerf)[0]!.shape).toMatchObject({ width: 0.2, height: 0.005, depth: 0.1 });
    expect(cellVolume(kerf) * leftIn(kerf)).toBeCloseTo(0.2 * 0.005 * 0.1, 9);
  });

  it('se come lo más cercano, y nada fuera de su alcance', () => {
    const kerf = sheet();
    const whole = leftIn(kerf);
    expect(bite(kerf, [0, 0, 0], 0.006, 5)).toBe(5);
    expect(bite(kerf, [0, 0, 0], 0.006, 1000)).toBeLessThan(40);
    expect(bite(kerf, [0, 0, 0], 0.006, 1000)).toBe(0);
    const shapes = shapesOf(kerf);
    const volume = shapes.reduce((sum, { shape }) => sum + volumeOf(shape), 0);
    expect(volume).toBeCloseTo(cellVolume(kerf) * leftIn(kerf), 9);
    expect(leftIn(kerf)).toBeLessThan(whole);
    expect(piecesOf(kerf)).toHaveLength(1);
  });

  it('cruzada de lado a lado son dos trozos, y el grande va primero', () => {
    const kerf = sheet();
    for (let z = -0.05; z <= 0.05; z += 0.002) bite(kerf, [0.03, 0, z], 0.005, 100);
    const [large, small, ...more] = piecesOf(kerf);
    expect(more).toEqual([]);
    expect(leftIn(large!)).toBeGreaterThan(leftIn(small!) * 1.5);
    expect(leftIn(large!) + leftIn(small!)).toBe(leftIn(kerf));
  });
});
