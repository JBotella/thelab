import { tankInterior } from './fluids';
import { getPart } from './registry';
import type { EntityRecord } from './types';

/** Cilindro que puede ocupar el líquido de un depósito o un recipiente; null si no lo es. */
export function interiorOf({ type, params }: EntityRecord) {
  const { hydraulic, chemical } = getPart(type);
  const vessel = chemical?.(params);
  if (vessel?.kind === 'vessel') return vessel.interior;
  return hydraulic?.(params).model.kind === 'tank' ? tankInterior(params) : null;
}
