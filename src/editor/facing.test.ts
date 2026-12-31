import { describe, expect, it } from 'vitest';
import { boundsOf } from '@/core/geometry';
import { compose, dot, quatFromEuler, rotate, type Vec3 } from '@/core/math';
import { createEntity, getEntityShapes, hasFront, listParts, mountOf } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { SurfaceHit } from './placement';
import { placeFragment } from './placeFragment';

const alone = (entity: EntityRecord) => ({
  entities: [entity],
  connections: [],
  controls: {},
  programs: {},
});
const FLOOR: SurfaceHit = { point: [1, 0, 1], normal: [0, 1, 0], target: null };
/** Hacia donde mira su pantalla, colocada por quien está en esa dirección. */
const frontOf = (entity: EntityRecord, viewer: Vec3, hit = FLOOR, yaw = 0): Vec3 => {
  const { fragment } = placeFragment(
    alone(entity),
    hit,
    { yaw, grid: 0.25, scale: 1, viewer },
    hit.target ? [hit.target] : [],
  );
  return rotate(fragment.entities[0]!.transform.rotation, [0, 0, 1]);
};
const SIDES: readonly Vec3[] = [
  [0, 0.5, 0.86],
  [0.86, 0.5, 0],
  [0, 0.5, -0.86],
  [-0.86, 0.5, 0],
  // Casi desde arriba, y en diagonal.
  [0.01, 0.9999, -0.003],
  [-0.5, 0.6, 0.62],
];

describe('la pantalla mira a quien coloca la pieza', () => {
  const withFront = listParts()
    .map(({ type }) => createEntity(type))
    .filter(hasFront);

  it('lo hacen todos los que tienen pantalla, desde cualquier lado', () => {
    expect(withFront.length).toBeGreaterThan(45);
    for (const entity of withFront)
      for (const viewer of SIDES) {
        const front = frontOf(entity, viewer);
        const flat = Math.hypot(viewer[0], viewer[2]);
        const seen = (front[0] * viewer[0] + front[2] * viewer[2]) / flat;
        expect(seen, entity.type).toBeGreaterThan(0.7);
        expect(front[1], entity.type).toBeCloseTo(0);
      }
  });

  it('lo que se gira a mano se suma', () => {
    const chronograph = createEntity('ballistics.chronograph');
    const front = frontOf(chronograph, [1, 0.3, 0], FLOOR, Math.PI / 2);
    expect(front[2]).toBeCloseTo(-1);
  });

  it('en una pared queda derecha y hacia fuera, o hacia arriba si se pega por su base', () => {
    const wall: SurfaceHit = { point: [0, 1.5, 0], normal: [1, 0, 0], target: null };
    const viewer: Vec3 = [0.9, 0.4, 0.1];
    expect(frontOf(createEntity('measure.multimeter'), viewer, wall)[0]).toBeCloseTo(1);
    const mounted = createEntity('measure.clamp');
    expect(mountOf(mounted)).toBe('weld');
    expect(frontOf(mounted, viewer, wall)[1]).toBeCloseTo(1);
  });

  it('sobre una pieza girada queda recta con ella, y una copia girada también se vuelve', () => {
    const rotation = quatFromEuler(0, 0.4, 0);
    const base = createEntity('primitive.box', { transform: { position: [0, 0.5, 0], rotation } });
    const top: SurfaceHit = { point: [0, 1, 0], normal: [0, 1, 0], target: base };
    const front = frontOf(createEntity('measure.scale'), [-1, 0.4, 0], top);
    expect(front[0]).toBeLessThan(-0.9);
    const aligned = compose(base.transform, { position: [-1, 0, 0], rotation: [0, 0, 0, 1] });
    const way = aligned.position.map((n, i) => n - base.transform.position[i]!) as unknown as Vec3;
    expect(dot(front, way)).toBeCloseTo(1);
    const copy = createEntity('measure.scale', {
      transform: { position: [5, 0, 5], rotation: quatFromEuler(0, Math.PI / 2, 0) },
    });
    expect(frontOf(copy, [0, 0.4, -1])[2]).toBeCloseTo(-1);
  });

  it('lo que apunta a algún lado la lleva también detrás, pegada a la pieza', () => {
    const both = listParts().flatMap(({ type, panel, meter }) => {
      const { params } = createEntity(type);
      const screen = panel?.(params) ?? meter?.(params).screen;
      return screen?.both ? [{ type, screen }] : [];
    });
    expect(both.map(({ type }) => type).sort()).toEqual([
      'ballistics.chronograph',
      'ballistics.gun',
      'ballistics.pendulum',
      'ballistics.target',
      'chemistry.thermometer',
      'magnet.teslameter',
      'measure.manometer',
      'measure.photogate',
      'measure.rangefinder',
      'optics.thermometer',
      'quantum.geiger',
    ]);
    for (const { type, screen } of both) {
      const [x, y, z] = screen.position;
      // Justo detrás de la pantalla hay una cara de la pieza, y nada la tapa.
      const behind = getEntityShapes(createEntity(type))
        .map((shape) => boundsOf([shape]))
        .filter(({ min, max }) => min[0] <= x && x <= max[0] && min[1] <= y && y <= max[1])
        .map(({ min }) => min[2]);
      const gap = Math.min(...behind) + z;
      expect(gap, type).toBeGreaterThan(0);
      expect(gap, type).toBeLessThan(0.003);
    }
  });

  it('lo que no tiene pantalla sigue como estaba', () => {
    expect(hasFront(createEntity('primitive.box'))).toBe(false);
    expect(frontOf(createEntity('primitive.box'), [1, 0, 0])[2]).toBeCloseTo(1);
  });
});
