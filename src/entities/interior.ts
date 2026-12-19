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

/** Parte del radio que se perdona: las paredes con las que se choca son poligonales. */
const MARGIN = 1.01;

/** El punto, tocado desde arriba, está dentro del recipiente y no en su pared por fuera. */
export function isInside(entity: EntityRecord, pose: EntityRecord['transform'], point: Vec3) {
  const interior = interiorOf(entity);
  if (!interior) return false;
  const [x, y, z] = toLocal(pose, point);
  const { bottom, profile } = interior;
  const height = y - bottom;
  const limit = profileHeight(profile);
  return (
    height > -0.01 * limit &&
    height < limit &&
    Math.hypot(x, z) < radiusAt(profile, height) * MARGIN
  );
}
