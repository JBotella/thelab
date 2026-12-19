import { describe, expect, it } from 'vitest';
import { boundsOf, volumeOf } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { buildGeometry } from '@/engine/rendering/geometry';
import { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { getMaterial } from '@/materials/catalog';
import { searchParts } from './categories';
import { createEntity, getEntityShapes, listParts } from './registry';

const DOWN: Vec3 = [0, -1, 0];

/** Volumen encerrado por la malla: solo sale bien si está cerrada y mira hacia fuera. */
function meshVolume(geometry: ReturnType<typeof buildGeometry>): number {
  const { position } = geometry.attributes;
  const index = geometry.index!;
  const vertex = (i: number) => [position!.getX(i), position!.getY(i), position!.getZ(i)] as const;
  let volume = 0;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => vertex(index.getX(i + k))) as [Vec3, Vec3, Vec3];
    volume +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) +
        a[1] * (b[2] * c[0] - b[0] * c[2]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
  }
  return volume;
}

describe.each(listParts())('$name', ({ type, spindle }) => {
  const shapes = getEntityShapes(createEntity(type));
  const bounds = boundsOf(shapes);

  it('la malla es cerrada y coincide con el volumen y las medidas calculadas', () => {
    const geometry = buildGeometry(shapes);
    const volume = shapes.reduce((sum, { shape }) => sum + volumeOf(shape), 0);
    expect(meshVolume(geometry) / volume).toBeGreaterThan(0.97);
    expect(meshVolume(geometry) / volume).toBeLessThan(1.01);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    [...min.toArray(), ...max.toArray()].forEach((value, i) =>
      expect(value).toBeCloseTo([...bounds.min, ...bounds.max][i]!, 1),
    );
  });

  it('la física tiene la misma altura que la malla', async () => {
    const physics = await PhysicsWorld.create([0, 0, 0]);
    const { transform, materialId } = createEntity(type);
    physics.addStaticBody([{ transform, shapes, physical: getMaterial(materialId).physical }]);
    physics.step(1 / 60);
    // Cerca del borde trasero: así también acierta en tubos, marcos y rampas.
    const z = bounds.min[2] + 0.004;
    const x = type === 'primitive.tube' ? 0.001 : 0;
    const centered = [
      'primitive.sphere',
      'primitive.cone',
      'electric.resistor',
      'electric.bulb',
      'electric.fuse',
    ];
    const round = spindle || centered.includes(type);
    const hit = physics.castRay([x, 10, round ? 0 : z], DOWN, 20);
    expect(hit?.point[1]).toBeCloseTo(bounds.max[1], 1);
    physics.dispose();
  });
});

it('la búsqueda ignora tildes y mayúsculas y usa las palabras clave', () => {
  const names = (query: string) => searchParts(listParts(), query).map((part) => part.name);
  expect(names('CAÑERIA')).toEqual(['Tubo']);
  expect(names('cañería')).toEqual(['Tubo']);
  expect(names('estructura acero')).toEqual(['Viga en H']);
  expect(names('')).toHaveLength(listParts().length);
  expect(names('zzz')).toEqual([]);
});
