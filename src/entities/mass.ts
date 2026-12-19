import { volumeOf } from '@/core/geometry';
import { getMaterial } from '@/materials/catalog';
import { getEntityShapes } from './registry';
import type { EntityRecord } from './types';

/** kg */
export function getEntityMass(entity: EntityRecord): number {
  const volume = getEntityShapes(entity).reduce((sum, { shape }) => sum + volumeOf(shape), 0);
  return volume * getMaterial(entity.materialId).physical.density;
}
