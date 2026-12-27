import { placePart } from '@/editor/mounting';
import { rescaleEntity } from '@/editor/transform';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { benchScaleOf } from '@/entities/benchScale';
import { PHYSICS_BENCH, TOP } from './benches';

/** En la mesa de física: un prisma que saca los colores de la luz blanca y una lente con su foco. */
export function createSampleOptics(): EntityRecord[] {
  const onBench = (type: string, dx: number, dz: number, options: EntityOptions = {}) =>
    placePart(
      rescaleEntity(createEntity(type, { ...options, anchored: true }), benchScaleOf([{ type }])),
      {
        target: null,
        point: [PHYSICS_BENCH.x + dx, TOP, PHYSICS_BENCH.z + dz],
        normal: [0, 1, 0],
      },
      { yaw: 0, grid: null },
      [],
    ).entity;
  const screen = (width: number, depth: number): EntityOptions => ({
    name: 'Pantalla',
    materialId: 'plastic-white',
    params: { width, height: 1, depth },
  });
  return [
    onBench('optics.lamp', -1.2, 0.2),
    onBench('optics.prism', -1.04, 0.2),
    onBench('primitive.box', -0.7, -0.4, screen(3.5, 0.05)),
    onBench('optics.laser', 0.7, 0.2, { params: { rays: 5 } }),
    onBench('optics.converging', 0.86, 0.2),
    onBench('primitive.box', 1.3, 0.2, screen(0.05, 1.5)),
  ];
}
