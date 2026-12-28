import { getPart } from '@/entities/registry';
import type { ChemicalModel, EntityRecord } from '@/entities/types';

export type ExtinguisherModel = Extract<ChemicalModel, { kind: 'extinguisher' }>;

/** null si la pieza no es un extintor. */
export function extinguisherOf({
  type,
  params,
}: Pick<EntityRecord, 'type' | 'params'>): ExtinguisherModel | null {
  const model = getPart(type).chemical?.(params);
  return model?.kind === 'extinguisher' ? model : null;
}
