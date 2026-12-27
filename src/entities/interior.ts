import { toLocal, type Vec3 } from '@/core/math';
import { profileHeight, radiusAt } from '@/core/shell';
import { tankInterior } from './fluids';
import { getPart } from './registry';
import type { EntityRecord, Interior } from './types';

/** Lo que puede ocupar el líquido de un depósito o un recipiente; null si no lo es. */
export function interiorOf({ type, params }: EntityRecord): Interior | null {
  const { hydraulic, chemical } = getPart(type);
  const vessel = chemical?.(params);
  if (vessel?.kind === 'vessel') return vessel.interior;
  return hydraulic?.(params).model.kind === 'tank' ? tankInterior(params) : null;
}

/** Hueco en el que cabe algo, lleve o no líquido: también el de un crisol. */
export function cavityOf(entity: EntityRecord): Interior | null {
  const model = getPart(entity.type).chemical?.(entity.params);
  return model?.kind === 'crucible' || model?.kind === 'mould'
    ? model.interior
    : interiorOf(entity);
}

/** El punto, en el sistema del recipiente, está entre sus paredes, a cualquier altura. */
export const isWithinWalls = ({ rect, profile, bottom }: Interior, [x, y, z]: Vec3): boolean =>
  rect
    ? Math.abs(x) <= rect.width / 2 && Math.abs(z) <= rect.depth / 2
    : Math.hypot(x, z) <= radiusAt(profile, y - bottom);

/** Parte del radio que se perdona: las paredes con las que se choca son poligonales. */
const MARGIN = 1.01;

/** El punto, tocado desde arriba, está dentro del recipiente y no en su pared por fuera. */
export function isInside(entity: EntityRecord, pose: EntityRecord['transform'], point: Vec3) {
  const interior = cavityOf(entity);
  if (!interior) return false;
  const [x, y, z] = toLocal(pose, point);
  const { bottom, profile, rect } = interior;
  const height = y - bottom;
  const limit = profileHeight(profile);
  return (
    height > -0.01 * limit &&
    height < limit &&
    (rect
      ? Math.abs(x) < rect.width / 2 && Math.abs(z) < rect.depth / 2
      : Math.hypot(x, z) < radiusAt(profile, height) * MARGIN)
  );
}
