import { volumeOf } from '@/core/geometry';
import { getMaterial } from '@/materials/catalog';
import { getEntityShapes, getPart } from './registry';
import type { EntityRecord } from './types';

/** kg */
export function getEntityMass(entity: EntityRecord): number {
  const own = getPart(entity.type).mass?.(entity.params);
  if (own !== undefined) return own;
  const volume = solidVolumeOf(entity);
  return volume * getMaterial(entity.materialId).physical.density;
}

/** m³ de sus formas. */
export function solidVolumeOf(entity: EntityRecord): number {
  return getEntityShapes(entity).reduce((sum, { shape }) => sum + volumeOf(shape), 0);
}
