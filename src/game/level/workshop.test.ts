import { expect, it } from 'vitest';
import { moveInZones } from '@/core/zones';
import { IDENTITY, type Vec3 } from '@/core/math';
import { getMaterial } from '@/materials/catalog';
import {
  BUILDING,
  atDoor,
  HALF_D,
  HALF_W,
  roomCenter,
  SIDE_ROOMS,
  UPPER_FLOOR,
  WALL,
} from './dimensions';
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

/** Caras apoyadas en el suelo o en un muro: nunca se ven. `top`: hasta dónde llegan. */
function isHidden(axis: 0 | 1 | 2, side: 'min' | 'max', value: number, top: number): boolean {
  if (axis === 1) return side === 'min' && value <= MIN_GAP;
  // Dentro del grosor de un muro. Más allá están las salas y el patio, que sí se ven.
  const rooms = SIDE_ROOMS.map((room) => (axis === 0 ? room.x : room.z));
  const hall = axis === 0 ? HALF_W : HALF_D;
  const outer = axis === 0 ? BUILDING.west - WALL : BUILDING.north - WALL;
  // La segunda planta está abierta a la nave: por encima de su suelo no hay muro.
  const isOpen = top > UPPER_FLOOR + MIN_GAP && value * (axis === 0 ? 1 : -1) > 0;
  if (isOpen && Math.abs(value) >= hall - MIN_GAP && Math.abs(value) <= hall + WALL) return false;
  const walls = [hall, -hall - WALL, outer, ...rooms.flatMap(([from, to]) => [from - WALL, to])];
  return walls.some((from) => value >= from - MIN_GAP && value <= from + WALL + MIN_GAP);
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
          const top = Math.min(a.max[1], b.max[1]);
          const hides = (box: Box) => isHidden(axis, side, box[side][axis], top);
          if (hides(a) && hides(b)) continue;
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
  expect(stations.filter(({ kind }) => kind === 'storage')).toHaveLength(6);
  const reagents = stations.flatMap((station) => (station.kind === 'reagent' ? [station] : []));
  expect(reagents).toHaveLength(14);
  for (const { substance } of reagents) expect(substance).toBeGreaterThanOrEqual(0);
  expect(new Set(reagents.map(({ substance }) => substance)).size).toBe(14);
});

it('las puertas de las salas se ven desde el centro de la nave', () => {
  const boxes = axisAlignedBoxes();
  for (const room of SIDE_ROOMS) {
    for (const height of [0.4, 1.5, 2.2, 3]) {
      const [from, to]: Vec3[] = [[0, 1.65, 3], atDoor(room, -0.2, height)] as Vec3[];
      const hits = boxes.filter(({ min, max }) => {
        const spans = from!.map((start, i) => {
          const step = to![i]! - start;
          const ends = [(min[i]! - start) / step, (max[i]! - start) / step];
          return [Math.min(...ends), Math.max(...ends)] as const;
        });
        const enter = Math.max(0, ...spans.map(([near]) => near));
        return enter < Math.min(1, ...spans.map(([, far]) => far));
      });
      expect(hits).toEqual([]);
    }
  }
});

it('las salas tienen paso desde la nave, y la cámara llega a todas', () => {
  const { cameraZones } = createWorkshop();
  for (const room of SIDE_ROOMS) {
    const [x, , z] = roomCenter(room);
    const inRoom = atDoor(room, 2, 1.5);
    expect(moveInZones(atDoor(room, -2, 1.5), inRoom, cameraZones)).toEqual(inRoom);
    expect(moveInZones(inRoom, [x, 1.5, z], cameraZones)[0]).toBeCloseTo(x);
  }
});
