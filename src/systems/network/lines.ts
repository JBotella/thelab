import type { Vec3 } from '@/core/math';
import type { ConnectionRecord, LineKind } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import type { EntityRecord, Terminal } from '@/entities/types';
import { fuelModelOf } from '@/systems/engines/fuel';
import { cableEnd, terminalsOf } from '@/systems/electricity/terminals';

// Lo que tienen en común cables y tuberías: van de un punto de una pieza a otro de otra.

const UP: Vec3 = [0, 1, 0];

export const mouthsOf = ({ type, params }: EntityRecord): readonly Terminal[] =>
  getPart(type).hydraulic?.(params).mouths ?? [];

/** Bornes o bocas de una pieza, según lo que se vaya a conectar. */
export const endsFor = (kind: LineKind, entity: EntityRecord): readonly Terminal[] =>
  kind === 'pipe'
    ? mouthsOf(entity)
    : kind === 'hose'
      ? (fuelModelOf(entity)?.mouths ?? [])
      : terminalsOf(entity);

export interface LineEnd {
  /** Respecto a la pieza. */
  readonly point: Vec3;
  readonly direction: Vec3;
  /** Radio. */
  readonly size: number;
}

/** Extremo de un cable o una tubería; null si la pieza ya no tiene ese borne. */
export function lineEnd(
  link: ConnectionRecord,
  entity: EntityRecord,
  terminal: string,
): LineEnd | null {
  if (link.kind !== 'pipe' && link.kind !== 'hose') {
    const end = cableEnd(link, entity, terminal);
    return end && { ...end, direction: UP };
  }
  const mouth = endsFor(link.kind, entity).find(({ id }) => id === terminal);
  if (!mouth) return null;
  return { point: mouth.position, direction: mouth.direction ?? UP, size: mouth.size };
}
