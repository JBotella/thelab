import { pitchRadius } from '@/core/gear';
import { boundsOf, extentAlong } from '@/core/geometry';
import {
  add,
  clamp,
  compose,
  IDENTITY,
  IDENTITY_TRANSFORM,
  invert,
  multiply,
  quatAround,
  quatFromEuler,
  rotate,
  rotationBetween,
  scale,
  snap,
  toLocal,
  ZERO,
  type Transform,
  type Vec3,
} from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityShapes, getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { areParallel, offsetBetween, rotorOf } from '@/systems/mechanics/transmission';
import { placeOnSurface, type SurfaceHit } from './placement';

const UP: Vec3 = [0, 1, 0];
const DOWN: Vec3 = [0, -1, 0];
/** Separación para que lo que gira no roce con aquello a lo que se sujeta. */
const CLEARANCE = 0.005;

export interface PlacementOptions {
  readonly yaw: number;
  readonly grid: number | null;
}

/** Pieza lista para añadirse al mundo, con la unión que la sujeta si la necesita. */
export interface Placement {
  readonly entity: EntityRecord;
  readonly connection: ConnectionRecord | null;
}

/**
 * Coloca una pieza donde señala el jugador y decide cómo se une. Lo mecánico se monta solo:
 * en un eje se ensarta, en un motor queda accionado, y en cualquier otra superficie gira sobre
 * ella. Las demás piezas simplemente se apoyan.
 */
export function placePart(
  template: EntityRecord,
  hit: SurfaceHit,
  options: PlacementOptions,
  entities: readonly EntityRecord[],
): Placement {
  const part = getPart(template.type);
  const { target } = hit;
  const spindle = target && getPart(target.type).spindle;
  if (target && spindle && (spindle.joint === 'hinge' || part.mount === 'hinge')) {
    const transform = onSpindle(template, target, hit, options);
    const entity = alignGear({ ...template, transform }, entities, false);
    return { entity, connection: mountOn(entity, target, spindle.joint) };
  }

  if (!part.mount) {
    const transform = placeOnSurface(getEntityShapes(template), hit, options);
    return { entity: { ...template, transform }, connection: null };
  }

  const entity = { ...template, transform: standOn(template, hit, options) };
  if (part.mount === 'weld') {
    return target
      ? { entity, connection: mountOn(entity, target, 'weld') }
      : { entity: { ...entity, anchored: true }, connection: null };
  }
  const aligned = alignGear(entity, entities, true);
  return { entity: aligned, connection: mountOn(aligned, target, 'hinge') };
}

const reach = (entity: EntityRecord, direction: Vec3) =>
  extentAlong(getEntityShapes(entity), IDENTITY, direction);

function mountOn(entity: EntityRecord, target: EntityRecord | null, kind: 'weld' | 'hinge') {
  const anchorA: Vec3 = [0, -reach(entity, DOWN), 0];
  return createConnection(kind, entity.id, target?.id ?? null, { anchorA });
}

/** Centrada en el eje de otra pieza y orientada como ella. */
function onSpindle(
  entity: EntityRecord,
  target: EntityRecord,
  { point }: SurfaceHit,
  { yaw, grid }: PlacementOptions,
): Transform {
  const [below, above] = [reach(entity, DOWN), reach(entity, UP)];
  const { seat } = getPart(target.type).spindle!;
  let height: number;
  if (seat) {
    height = seat(target.params) + below;
  } else {
    const [low, high] = [-reach(target, DOWN), reach(target, UP)];
    const [, pointed] = toLocal(target.transform, point);
    if (getPart(entity.type).spindle?.seat === null) {
      // Un eje sobre otro eje lo prolonga por el extremo más cercano.
      height = pointed > 0 ? high + below : low - above;
    } else {
      const wanted = grid === null ? pointed : snap(pointed, grid, low);
      const [first, last] = [low + below, high - above];
      height = first < last ? clamp(wanted, first, last) : 0;
    }
  }
  return compose(target.transform, {
    position: [0, height, 0],
    rotation: quatFromEuler(0, yaw, 0),
  });
}

/** De pie sobre la superficie, con su eje perpendicular a ella. */
function standOn(
  entity: EntityRecord,
  hit: SurfaceHit,
  { yaw, grid }: PlacementOptions,
): Transform {
  const frame = hit.target?.transform ?? IDENTITY_TRANSFORM;
  const normal = rotate(invert(frame.rotation), hit.normal);
  const gap = getPart(entity.type).mount === 'hinge' ? CLEARANCE : 0;
  const base = toLocal(frame, snapToFace(hit, grid));
  return compose(frame, {
    position: add(base, scale(normal, reach(entity, DOWN) + gap)),
    rotation: multiply(rotationBetween(UP, normal), quatFromEuler(0, yaw, 0)),
  });
}

/** Punto de la cuadrícula, o del centro de la cara, más cercano al señalado. */
export function snapToFace({ point, normal, target }: SurfaceHit, grid: number | null): Vec3 {
  if (grid === null) return point;
  const frame = target?.transform ?? IDENTITY_TRANSFORM;
  const local = toLocal(frame, point);
  const facing = rotate(invert(frame.rotation), normal).findIndex((n) => Math.abs(n) > 0.999);
  // En superficies curvas no hay cuadrícula posible.
  if (facing === -1) return point;
  const bounds = target && boundsOf(getEntityShapes(target));
  const position = local.map((value, axis) => {
    if (axis === facing) return value;
    if (!bounds) return snap(value, grid);
    const [min, max] = [bounds.min[axis as 0], bounds.max[axis as 0]];
    const line = clamp(snap(value, grid, min), min, max);
    const middle = (min + max) / 2;
    return Math.abs(value - middle) < Math.abs(value - line) ? middle : line;
  }) as unknown as Vec3;
  return compose(frame, { position, rotation: IDENTITY }).position;
}

/**
 * Encaja un engranaje con el vecino más cercano: a la distancia exacta y con los dientes de uno
 * en los huecos del otro. Con `canMove` falso solo gira, porque su centro ya está decidido.
 */
export function alignGear(
  entity: EntityRecord,
  entities: readonly EntityRecord[],
  canMove: boolean,
): EntityRecord {
  const gear = rotorOf(entity);
  if (gear?.kind !== 'gear') return entity;
  const radius = pitchRadius(gear);
  const reachable = canMove ? Math.max(2 * gear.module, radius * 0.4) : gear.module / 2;

  let best: { neighbour: EntityRecord; gap: number; radial: Vec3; teeth: number } | undefined;
  for (const neighbour of entities) {
    const other = neighbour.id === entity.id ? null : rotorOf(neighbour);
    if (other?.kind !== 'gear' || Math.abs(other.module - gear.module) > 1e-6) continue;
    if (!areParallel(neighbour, entity)) continue;
    const { radial, axial } = offsetBetween(neighbour, entity);
    if (Math.abs(axial) >= (gear.height + other.height) / 2) continue;
    const gap = Math.hypot(...radial) - radius - pitchRadius(other);
    if (Math.abs(gap) > reachable || Math.abs(gap) >= Math.abs(best?.gap ?? Infinity)) continue;
    best = { neighbour, gap, radial, teeth: other.teeth };
  }
  if (!best) return entity;

  const { neighbour, gap, radial, teeth } = best;
  const toNeighbour = invert(neighbour.transform.rotation);
  // Ángulos alrededor del eje del vecino, desde su primer diente.
  const angleOf = (direction: Vec3) => {
    const [x, , z] = rotate(toNeighbour, direction);
    return Math.atan2(-z, x);
  };
  const contact = angleOf(radial);
  const current = angleOf(rotate(entity.transform.rotation, [1, 0, 0]));
  // En el punto de contacto, el hueco de uno coincide con el diente del otro. Vale cualquier
  // diente: se toma el más cercano al giro que ya tiene.
  const step = (2 * Math.PI) / gear.teeth;
  const wanted = contact + Math.PI + (contact * teeth) / gear.teeth + step / 2;
  const turn = wanted - snap(wanted, step, current);

  const axis = rotate(neighbour.transform.rotation, UP);
  const shift = canMove ? scale(radial, -gap / Math.hypot(...radial)) : ZERO;
  return {
    ...entity,
    transform: {
      position: add(entity.transform.position, shift),
      rotation: multiply(quatAround(axis, turn), entity.transform.rotation),
    },
  };
}
