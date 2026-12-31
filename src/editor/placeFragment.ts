import { compose, dot, inverse, quatAround, rotate, type Transform, type Vec3 } from '@/core/math';
import { hasFront, mountOf } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { moveFragment, scaleFragment, shapesOf, type Fragment } from './fragment';
import { aimAtSpindle, isHolder, isOwnMount, placePart, type Sight } from './mounting';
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
  /** Hacia quien la coloca: una pieza con pantalla se vuelve a cuartos de vuelta para enseñársela. */
  readonly viewer?: Vec3;
}

/** Una pieza suelta busca el eje o el motor que tenga cerca; un grupo se apoya donde se señala. */
export const aimFragment = (
  { entities }: Fragment,
  hit: SurfaceHit,
  sight: Sight,
  others: readonly EntityRecord[],
): SurfaceHit => (entities.length === 1 ? aimAtSpindle(entities[0]!, hit, sight, others) : hit);

const UP: Vec3 = [0, 1, 0];
const QUARTERS = [0, 1, 2, 3].map((turns) => (turns * Math.PI) / 2);

/** La misma, vuelta lo que haga falta para que su pantalla mire a quien la coloca. */
export function placeFragment(
  template: Fragment,
  hit: SurfaceHit,
  options: PlaceOptions,
  others: readonly EntityRecord[],
): FragmentPlacement {
  const { viewer, yaw } = options;
  const [piece, ...rest] = template.entities;
  if (!viewer || !piece || rest.length > 0 || !hasFront(piece))
    return placeAsIs(template, hit, options, others);
  const plain = placeAsIs(template, hit, { ...options, yaw: 0 }, others);
  const { rotation } = plain.fragment.entities[0]!.transform;
  const front = rotate(rotation, [0, 0, 1]);
  // Lo que se monta gira sobre su propio eje; lo que se apoya, sobre el de la plantilla.
  const axis = rotate(isMountedOn(piece, hit) ? rotation : plain.frame.rotation, UP);
  const seen = QUARTERS.map((turn) => dot(rotate(quatAround(axis, turn), front), viewer));
  // Con dos igual de buenas, la primera: así no cambia de una a otra sin motivo.
  const best = seen.findIndex((one) => one > Math.max(...seen) - 1e-6);
  return placeAsIs(template, hit, { ...options, yaw: QUARTERS[best]! + yaw }, others);
}

const isMountedOn = (piece: EntityRecord, { target }: SurfaceHit) =>
  mountOf(piece) !== undefined || (target !== null && isHolder(target));

/**
 * Coloca una plantilla donde señala el jugador. Una sola pieza mecánica se monta como al elegirla
 * en la biblioteca; lo demás se apoya entero, con sus uniones intactas.
 */
function placeAsIs(
  template: Fragment,
  hit: SurfaceHit,
  { yaw, grid, scale, magnet }: PlaceOptions,
  others: readonly EntityRecord[],
): FragmentPlacement {
  const { fragment, factor } = scaleFragment(template, scale);
  const options = { yaw, grid: grid && grid * scale, magnet };
  const [piece] = fragment.entities;
  const isMounted = fragment.entities.length === 1 && isMountedOn(piece!, hit);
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
