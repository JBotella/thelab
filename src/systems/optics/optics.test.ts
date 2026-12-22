import { describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { colorOf, reflect, refract } from './light';
import { crossShape } from './surfaces';

const DOWN: Vec3 = [0, -1, 0];

describe('luz', () => {
  it('un espejo devuelve el rayo con el mismo ángulo', () => {
    const [x, y] = reflect([0.6, -0.8, 0], [0, 1, 0]);
    expect([x, y]).toEqual([0.6, expect.closeTo(0.8, 12)]);
  });

  it('al entrar en vidrio se acerca a la perpendicular, según la ley de Snell', () => {
    const bent = refract([Math.sin(1), -Math.cos(1), 0], [0, 1, 0], 1 / 1.5)!;
    expect(bent[0]).toBeCloseTo(Math.sin(1) / 1.5, 9);
    expect(Math.hypot(...bent)).toBeCloseTo(1, 9);
  });

  it('no sale del vidrio si llega demasiado inclinado', () => {
    // El límite para un índice de 1,5 está en 41,8 grados.
    const at = (angle: number) => refract([Math.sin(angle), Math.cos(angle), 0], [0, 1, 0], 1.5);
    expect(at((41 * Math.PI) / 180)).not.toBeNull();
    expect(at((43 * Math.PI) / 180)).toBeNull();
  });

  it('del violeta al rojo', () => {
    expect(colorOf(650)).toEqual([1, 0, 0]);
    expect(colorOf(530)[1]).toBe(1);
    expect(colorOf(450)[2]).toBe(1);
  });
});

describe('cruces con una forma', () => {
  it.each([
    ['caja', { kind: 'box', width: 1, height: 1, depth: 1 }, 1.5, 2.5],
    ['esfera', { kind: 'sphere', radius: 0.5 }, 1.5, 2.5],
    ['cilindro', { kind: 'cylinder', radius: 1, height: 1 }, 1.5, 2.5],
    ['prisma', { kind: 'prism', side: 1, height: 1 }, 1.5, 2.5],
    ['cuña', { kind: 'wedge', width: 1, height: 1, depth: 1 }, 2, 2.5],
    ['lente', { kind: 'lens', radius: 0.5, edge: 0.1, curvature: 0.5 }, 1.45, 2.55],
    ['lente hueca', { kind: 'lens', radius: 0.4, edge: 0.6, curvature: -0.5 }, 1.9, 2.1],
  ] as const)('%s: entra y sale donde toca', (_, shape, enter, leave) => {
    const first = crossShape(shape, [0, 2, 0], DOWN)!;
    expect(first.distance).toBeCloseTo(enter, 6);
    expect(first.normal[1]).toBeGreaterThan(0.5);
    const second = crossShape(shape, [0, 2 - enter - 1e-4, 0], DOWN)!;
    expect(enter + second.distance).toBeCloseTo(leave, 3);
    expect(second.normal[1]).toBeLessThan(-0.5);
    expect(crossShape(shape, [3, 2, 0], DOWN)).toBeNull();
  });
});
