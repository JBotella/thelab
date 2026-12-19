import { pitchRadius } from '@/core/gear';
import { boundsOf, extentAlong } from '@/core/geometry';
import {
  add,
  clamp,
  compose,
  distance,
  dot,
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
  subtract,
  toLocal,
  ZERO,
  type Quat,
  type Transform,
  type Vec3,
} from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityShapes, getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { areParallel, offsetBetween, rotorOf } from '@/systems/mechanics/transmission';
import { carriedBy, relocate } from './carrying';
import { withConnections, withoutConnection } from './history';
import { placeOnSurface, type SurfaceHit } from './placement';

const UP: Vec3 = [0, 1, 0];
const DOWN: Vec3 = [0, -1, 0];
const SIDE: Vec3 = [1, 0, 0];
/** Separación para que lo que gira no roce con aquello a lo que se sujeta. */
const CLEARANCE = 0.005;

export interface PlacementOptions {
  readonly yaw: number;
  readonly grid: number | null;
  /** Orientación que conservar, si la pieza ya estaba colocada. */
  readonly keep?: Quat;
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
  if (target && spindle && (spindle.joint !== 'weld' || part.mount === 'hinge')) {
    const transform = keepTurn(onSpindle(template, target, hit, options), options);
    const entity = alignGear({ ...template, transform }, entities, false);
    return { entity, connection: mountOn(entity, target, spindle.joint) };
  }

  if (!part.mount) {
    const transform = placeOnSurface(getEntityShapes(template), hit, options);
    return { entity: { ...template, transform }, connection: null };
  }

  const entity = { ...template, transform: keepTurn(standOn(template, hit, options), options) };
  if (part.mount === 'weld') {
    return target
      ? { entity: { ...entity, anchored: false }, connection: mountOn(entity, target, 'weld') }
      : { entity: { ...entity, anchored: true }, connection: null };
  }
  const aligned = alignGear(entity, entities, true);
  return { entity: aligned, connection: mountOn(aligned, target, 'hinge') };
}

/** Lo ya colocado gira lo justo para orientar su eje, más lo que pida el jugador. */
function keepTurn(transform: Transform, { keep, yaw }: PlacementOptions): Transform {
  if (!keep) return transform;
  const axis = rotate(transform.rotation, UP);
  return { ...transform, rotation: multiply(quatAround(axis, yaw), turnAxisTo(keep, axis)) };
}

const reach = (entity: EntityRecord, direction: Vec3) =>
  extentAlong(getEntityShapes(entity), IDENTITY, direction);

function mountOn(
  entity: EntityRecord,
  target: EntityRecord | null,
  kind: 'weld' | 'hinge' | 'slider',
) {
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

/** Recta que va del ojo del jugador a donde señala, con dirección unitaria. */
export interface Sight {
  readonly origin: Vec3;
  readonly direction: Vec3;
}

/** Radianes entre el cursor y un eje para que lo atraiga: unos 35 píxeles. */
const MAGNET_ANGLE = 0.045;
/** Un eje algo más lejos que lo señalado sigue a la vista; más allá, lo tapa. */
const MAGNET_DEPTH = 0.3;

const isAxle = (entity: EntityRecord) => getPart(entity.type).spindle?.seat === null;
/** Motor o cilindro: mueve lo que se le monta. */
const isDrive = (entity: EntityRecord) =>
  ['hinge', 'slider'].includes(getPart(entity.type).spindle?.joint ?? '');

/**
 * Un eje es muy fino para acertarle con el ratón, y un motor pequeño o lejano también: si se
 * señala cerca de uno con algo que se le puede montar, cuenta como si se hubiera acertado.
 */
export function aimAtSpindle(
  template: EntityRecord,
  hit: SurfaceHit,
  { origin, direction }: Sight,
  entities: readonly EntityRecord[],
): SurfaceHit {
  if (getPart(template.type).mount !== 'hinge' || isAxle(template)) return hit;
  if (hit.target && getPart(hit.target.type).spindle) return hit;

  const limit = distance(origin, hit.point) + MAGNET_DEPTH;
  let best = { angle: MAGNET_ANGLE, hit };
  for (const target of entities) {
    if (!isAxle(target) && !isDrive(target)) continue;
    const { position, rotation } = target.transform;
    const axis = rotate(rotation, UP);
    const offset = subtract(position, origin);
    // Punto del eje más cercano a la recta, sin salirse de sus extremos.
    const cosine = dot(axis, direction);
    const spread = 1 - cosine * cosine;
    const nearest =
      spread < 1e-6 ? 0 : (cosine * dot(offset, direction) - dot(offset, axis)) / spread;
    const height = clamp(nearest, -reach(target, DOWN), reach(target, UP));
    const point = add(position, scale(axis, height));
    const toPoint = subtract(point, origin);
    const depth = dot(toPoint, direction);
    if (depth <= 0 || depth > limit) continue;
    const gap = Math.hypot(...subtract(toPoint, scale(direction, depth)));
    const radius = reach(target, SIDE);
    // A un motor que se ve grande se le acierta sin ayuda.
    if (isDrive(target) && radius / depth > MAGNET_ANGLE) continue;
    const angle = Math.max(0, gap - radius) / depth;
    if (angle < best.angle) best = { angle, hit: { target, point, normal: UP } };
  }
  return best.hit;
}

/** Distancia al eje de `target`, si la pieza está a su altura; si no, infinito. */
function distanceToSpindle(entity: EntityRecord, target: EntityRecord): number {
  const [x, y, z] = toLocal(target.transform, entity.transform.position);
  const low = -reach(target, DOWN) - reach(entity, UP);
  const high = reach(target, UP) + reach(entity, DOWN);
  return y > low && y < high ? Math.hypot(x, z) : Infinity;
}

/** La unión que sujeta una pieza mecánica por su propio eje, como las que crea `placePart`. */
const isOwnMount = ({ a, kind, anchorA, axis }: ConnectionRecord, { id }: EntityRecord) =>
  a === id &&
  (kind === 'weld' || kind === 'hinge' || kind === 'slider') &&
  Math.hypot(anchorA[0], anchorA[2]) < 1e-6 &&
  Math.abs(axis[1]) > 0.999;

/** `rotation`, con el mínimo giro que pone su eje en la dirección de `axis`. */
const turnAxisTo = (rotation: Quat, axis: Vec3): Quat =>
  multiply(rotationBetween(rotate(rotation, UP), axis), rotation);

/**
 * Uniones que la pieza pierde al moverla: si es mecánica, la que la sujeta por su eje; si no,
 * solo la que la hacía girar en un motor.
 */
function mountsOf(world: WorldDocument, piece: EntityRecord): ConnectionRecord[] {
  const isMechanical = getPart(piece.type).mount !== undefined;
  return Object.values(world.connections).filter((link) => {
    if (!isOwnMount(link, piece)) return false;
    const target = link.b === null ? undefined : world.entities[link.b];
    return isMechanical || (target !== undefined && isDrive(target));
  });
}

/** Cambia la unión que sujeta a la pieza. Si sigue en el mismo sitio, conserva la anterior. */
function replaceMount(
  world: WorldDocument,
  mounts: readonly ConnectionRecord[],
  next: ConnectionRecord | null,
): WorldDocument {
  const same = next && mounts.find(({ b, kind }) => b === next.b && kind === next.kind);
  const freed = mounts
    .filter((link) => link !== same)
    .reduce((result, { id }) => withoutConnection(result, id), world);
  return next && !same ? withConnections(freed, [next]) : freed;
}

/**
 * Mueve una pieza a `moved` con lo que lleva montado. Con cuadrícula, si es mecánica y llega a
 * un eje o a un motor, se monta en él; si se aleja del suyo, se suelta. `world` es el de antes.
 */
export function movePiece(
  world: WorldDocument,
  moved: EntityRecord,
  grid: number | null,
): WorldDocument {
  const carried = carriedBy(world, [moved.id]);
  if (grid === null || getPart(moved.type).mount !== 'hinge') {
    return relocate(world, moved, carried);
  }

  const others = Object.values(world.entities).filter(({ id }) => !carried.has(id));
  let best: { target: EntityRecord; away: number } | undefined;
  for (const target of others) {
    if (!isDrive(target) && (!isAxle(target) || isAxle(moved))) continue;
    const away = distanceToSpindle(moved, target);
    const limit = Math.max(reach(moved, SIDE) * 0.6, reach(target, SIDE));
    if (away < limit && away < (best?.away ?? Infinity)) best = { target, away };
  }

  const mounts = mountsOf(world, moved);
  if (!best) {
    const left = mounts.filter(({ b }) => {
      const target = b === null ? undefined : world.entities[b];
      return target && (isAxle(target) || isDrive(target));
    });
    return replaceMount(relocate(world, alignGear(moved, others, true), carried), left, null);
  }

  const { target } = best;
  const hit = { target, point: moved.transform.position, normal: UP };
  const options = { yaw: 0, grid, keep: moved.transform.rotation };
  const { entity, connection } = placePart(moved, hit, options, others);
  return replaceMount(relocate(world, entity, carried), mounts, connection);
}

/**
 * Suelta una pieza ya colocada, y lo que lleva montado, donde señala el jugador. Una sola pieza
 * se une como si fuera nueva; un grupo se apoya entero, sin cambiar sus uniones.
 */
export function dropPieces(
  world: WorldDocument,
  id: EntityId,
  ids: readonly EntityId[],
  hit: SurfaceHit,
  { yaw, grid }: PlacementOptions,
): WorldDocument {
  const piece = world.entities[id]!;
  const carried = carriedBy(world, ids);
  const options = { yaw, grid, keep: piece.transform.rotation };
  const isMechanical = getPart(piece.type).mount !== undefined;
  if (ids.length === 1 && (isMechanical || (hit.target && isDrive(hit.target)))) {
    const others = Object.values(world.entities).filter((other) => !carried.has(other.id));
    const { entity, connection } = placePart(piece, hit, options, others);
    return replaceMount(relocate(world, entity, carried), mountsOf(world, piece), connection);
  }

  const shapes = [...carried].flatMap((member) => {
    const { transform } = world.entities[member]!;
    const frame: Transform = {
      position: toLocal(piece.transform, transform.position),
      rotation: multiply(invert(piece.transform.rotation), transform.rotation),
    };
    return getEntityShapes(world.entities[member]!).map((placed) => ({
      ...placed,
      ...compose(frame, placed),
    }));
  });
  const transform = placeOnSurface(shapes, hit, options);
  const moved = relocate(world, { ...piece, transform }, carried);
  return ids.length === 1 ? replaceMount(moved, mountsOf(world, piece), null) : moved;
}

/** Punto por el que se apoya lo que se agarra: el que se lleva a donde señala el ratón. */
export function basePoint(
  world: WorldDocument,
  piece: EntityRecord,
  ids: readonly EntityId[],
  carried: ReadonlySet<EntityId>,
): Vec3 {
  const { position, rotation } = piece.transform;
  if (ids.length === 1 && getPart(piece.type).mount) {
    return add(position, rotate(rotation, [0, -reach(piece, DOWN), 0]));
  }
  const low = [...carried].map((id) => {
    const entity = world.entities[id]!;
    return boundsOf(getEntityShapes(entity), entity.transform).min[1];
  });
  return [position[0], Math.min(...low), position[2]];
}
