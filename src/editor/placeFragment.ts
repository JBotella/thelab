import { compose, inverse, type Transform } from '@/core/math';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { moveFragment, scaleFragment, shapesOf, type Fragment } from './fragment';
import { aimAtSpindle, isDrive, isOwnMount, placePart, type Sight } from './mounting';
import { placeOnSurface, type SurfaceHit } from './placement';

export interface FragmentPlacement {
  /** Con las mismas identidades que la plantilla: hay que clonarlo para añadirlo al mundo. */
  readonly fragment: Fragment;
  /** Dónde queda el origen de la plantilla, y a qué escala. */
  readonly frame: Transform;
  readonly factor: number;
  /** Queda unido a la pieza que se señala. */
  readonly mounted: boolean;
  /** En ese eje no cabe: no se puede dejar ahí. */
  readonly full?: boolean;
}

interface PlaceOptions {
  readonly yaw: number;
  readonly grid: number | null;
  readonly scale: number;
  readonly magnet?: boolean;
}

/** Una pieza suelta busca el eje o el motor que tenga cerca; un grupo se apoya donde se señala. */
export const aimFragment = (
  { entities }: Fragment,
  hit: SurfaceHit,
  sight: Sight,
  others: readonly EntityRecord[],
): SurfaceHit => (entities.length === 1 ? aimAtSpindle(entities[0]!, hit, sight, others) : hit);

/**
 * Coloca una plantilla donde señala el jugador. Una sola pieza mecánica se monta como al elegirla
 * en la biblioteca; lo demás se apoya entero, con sus uniones intactas.
 */
export function placeFragment(
  template: Fragment,
  hit: SurfaceHit,
  { yaw, grid, scale, magnet }: PlaceOptions,
  others: readonly EntityRecord[],
): FragmentPlacement {
  const { fragment, factor } = scaleFragment(template, scale);
  const options = { yaw, grid: grid && grid * scale, magnet };
  const [piece] = fragment.entities;
  const isMounted =
    fragment.entities.length === 1 &&
    (getPart(piece!.type).mount !== undefined || (hit.target !== null && isDrive(hit.target)));
  if (!isMounted) {
    const frame = placeOnSurface(shapesOf(fragment.entities), hit, options);
    return { fragment: moveFragment(fragment, frame), frame, factor, mounted: false };
  }

  const { entity, connection, full } = placePart(piece!, hit, options, others);
  const frame = compose(entity.transform, inverse(piece!.transform));
  const { connections } = moveFragment(fragment, frame);
  // La unión que la sujetaba donde se guardó deja paso a la de aquí.
  const kept = connections.filter((link) => !isOwnMount(link, entity));
  return {
    fragment: {
      ...fragment,
      entities: [entity],
      connections: connection ? [...kept, connection] : kept,
    },
    frame,
    factor,
    mounted: typeof connection?.b === 'string',
    full,
  };
}
