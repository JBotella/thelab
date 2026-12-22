import { expect, it } from 'vitest';
import { IDENTITY, type Vec3 } from '@/core/math';
import { getMaterial } from '@/materials/catalog';
import { ROOM, WALL } from './dimensions';
import { createWorkshop } from './workshop';

/** Por debajo de esta separación, la GPU no distingue bien qué cara está delante. */
const MIN_GAP = 0.002;

interface Box {
  material: string;
  min: Vec3;
  max: Vec3;
}

function axisAlignedBoxes(): Box[] {
  return createWorkshop().pieces.flatMap(({ materialId, shapes }) =>
    shapes.flatMap(({ shape, position: [x, y, z], rotation }) => {
      if (shape.kind !== 'box' || rotation !== IDENTITY) return [];
      const [w, h, d] = [shape.width / 2, shape.height / 2, shape.depth / 2];
      return [{ material: materialId, min: [x - w, y - h, z - d], max: [x + w, y + h, z + d] }];
    }),
  );
}

/** Caras apoyadas en el suelo o en un muro: nunca se ven. */
function isHidden(axis: 0 | 1 | 2, side: 'min' | 'max', value: number): boolean {
  if (axis === 1) return side === 'min' && value <= MIN_GAP;
  const wall = (axis === 0 ? ROOM.width : ROOM.depth) / 2;
  // Dentro del grosor del muro; más allá está el patio, que sí se ve.
  const depth = (side === 'min' ? -value : value) - wall;
  return depth >= -MIN_GAP && depth <= WALL - MIN_GAP;
}

/** Caras de aspecto distinto que miran al mismo lado, en el mismo plano y superpuestas. */
function findFlickering(boxes: Box[]): string[] {
  const found: string[] = [];
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      // Con el mismo color liso el solape no se nota; con textura, sí.
      if (a.material === b.material && !getMaterial(a.material).visual.texture) continue;
      for (const axis of [0, 1, 2] as const) {
        const [u, v] = [0, 1, 2].filter((other) => other !== axis) as [0 | 1 | 2, 0 | 1 | 2];
        const overlap = (k: 0 | 1 | 2) =>
          Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k]);
        if (overlap(u) < 0.001 || overlap(v) < 0.001) continue;
        for (const side of ['min', 'max'] as const) {
          if (Math.abs(a[side][axis] - b[side][axis]) >= MIN_GAP) continue;
          if (isHidden(axis, side, a[side][axis]) && isHidden(axis, side, b[side][axis])) continue;
          const where = [0, 1, 2].map((k) =>
            k === axis ? a[side][k] : Math.max(a.min[k as 0], b.min[k as 0]),
          );
          found.push(
            `${a.material} / ${b.material}: ${side} ${'xyz'[axis]} en ${where.map((n) => n!.toFixed(2))}`,
          );
        }
      }
    }
  });
  return found;
}

it('ninguna cara visible comparte plano con otra (provocaría parpadeos)', () => {
  expect(findFlickering(axisAlignedBoxes())).toEqual([]);
});

it('el almacén y cada frasco de la estantería de química se pueden usar', () => {
  const { stations } = createWorkshop();
  expect(stations.filter(({ kind }) => kind === 'storage')).toHaveLength(3);
  const reagents = stations.flatMap((station) => (station.kind === 'reagent' ? [station] : []));
  expect(reagents).toHaveLength(11);
  for (const { substance } of reagents) expect(substance).toBeGreaterThanOrEqual(0);
  expect(new Set(reagents.map(({ substance }) => substance)).size).toBe(11);
});
