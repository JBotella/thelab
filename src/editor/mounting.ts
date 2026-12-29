import { boundsOf, extentAlong } from '@/core/geometry';
import {
  add,
  clamp,
  compose,
  distance,
  dot,
  IDENTITY,
  IDENTITY_TRANSFORM,
  inverse,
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
  type Quat,
  type Transform,
  type Vec3,
} from '@/core/math';
import { profileHeight } from '@/core/shell';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityShapes, getPart, isMotor, mountOf } from '@/entities/registry';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { bevelGap, rotorOf } from '@/systems/mechanics/transmission';
import { carriedBy, relocate } from './carrying';
import { shapesOf } from './fragment';
import { alignBlock, alignGear } from './gearing';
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
  /** Los engranajes se acercan al vecino y adaptan sus dientes. Si no se indica, sí. */
  readonly magnet?: boolean;
  /** Orientación que conservar, si la pieza ya estaba colocada. */
  readonly keep?: Quat;
}

/** Pieza lista para añadirse al mundo, con la unión que la sujeta si la necesita. */
export interface Placement {
  readonly entity: EntityRecord;
  readonly connection: ConnectionRecord | null;
  /** El eje está lleno: se muestra dónde iría, pero ahí no se puede dejar. */
  readonly full?: boolean;
}

/**
 * Coloca una pieza donde señala el jugador y decide cómo se une. Lo mecánico se monta solo:
 * en un eje se ensarta, en un motor queda accionado, y en cualquier otra superficie gira sobre
 * ella. Las demás piezas simplemente se apoyan.
 */
export function placePart(
  template: EntityRecord,
  pointed: SurfaceHit,
  options: PlacementOptions,
  entities: readonly EntityRecord[],
): Placement {
  const mount = mountOf(template);
  const hit = mount === 'hinge' ? throughAxle(template, pointed, entities) : pointed;
  const { target } = hit;
  if (target && isVehicle(target) && powersVehicle(template)) {
    const transform = onDeck(template, target, hit.point, options);
    const entity = { ...template, anchored: false, transform };
    return { entity, connection: mountOn(entity, target, 'weld') };
  }
  const { magnet = true } = options;
  const spindle = target && getPart(target.type).spindle;
  const threads = mount !== 'slider' && (spindle?.joint !== 'weld' || mount === 'hinge');
  if (target && spindle && threads) {
    const { seated, full } = onSpindle(template, target, hit, options, entities);
    const transform = keepTurn(seated, options);
    const aligned = alignGear({ ...template, transform }, entities, magnet ? 'teeth' : 'turn');
    const entity = seatBevel(aligned, target, entities);
    const blocked = full || clashesWithBevel(entity, entities);
    return { entity, connection: mountOn(entity, target, spindle.joint), full: blocked };
  }

  if (!mount) {
    const transform = placeOnSurface(getEntityShapes(template), hit, options);
    const entity = { ...template, transform };
    // Lo que se carga en un coche va sujeto: si no, saldría despedido al arrancar.
    if (!target || !isVehicle(target)) return { entity, connection: null };
    return {
      entity: { ...entity, anchored: false },
      connection: mountOn(entity, target, 'weld'),
    };
  }

  const seat = target && mouthFor(template, target);
  const standing = seat ?? standOn(template, hit, options);
  const entity = { ...template, transform: keepTurn(standing, options) };
  if (mount === 'weld') {
    return target
      ? { entity: { ...entity, anchored: false }, connection: mountOn(entity, target, 'weld') }
      : { entity: { ...entity, anchored: !isAirborne(entity) }, connection: null };
  }
  if (mount === 'slider') {
    // Corre a lo largo de su X: el jugador la orienta con la viga.
    return { entity, connection: mountOn(entity, target, 'slider', [1, 0, 0]) };
  }
  const aligned = alignGear(entity, entities, magnet ? 'move' : 'turn');
  return { entity: aligned, connection: mountOn(aligned, target, 'hinge') };
}

/** Un globo va en la boca de un recipiente, se señale la parte que se señale. null si no es el caso. */
function mouthFor(piece: EntityRecord, target: EntityRecord): Transform | null {
  const balloon = getPart(piece.type).balloon?.(piece.params);
  const vessel = getPart(target.type).chemical?.(target.params);
  if (!balloon || vessel?.kind !== 'vessel' || vessel.outlet) return null;
  const { bottom, profile } = vessel.interior;
  const height = bottom + profileHeight(profile) - balloon.mouth;
  return compose(target.transform, { position: [0, height, 0], rotation: IDENTITY });
}

/** m que un cónico se desliza por su eje, como mucho, para engranar con otro. */
const BEVEL_REACH = 0.5;
const BEVEL_STEP = 0.005;

/**
 * Un cónico ensartado en un eje se desliza por él hasta que su cono toca el de otro cónico cercano
 * en ángulo recto, sin meterse en él. Si no hay ninguno, o no cabe ahí, se queda donde está.
 */
function seatBevel(
  entity: EntityRecord,
  axle: EntityRecord,
  entities: readonly EntityRecord[],
): EntityRecord {
  if (rotorOf(entity)?.kind !== 'bevel' || !isAxle(axle)) return entity;
  const along = rotate(axle.transform.rotation, UP);
  const height = dot(subtract(entity.transform.position, axle.transform.position), along);
  const at = (shift: number): EntityRecord => ({
    ...entity,
    transform: {
      ...entity.transform,
      position: add(entity.transform.position, scale(along, shift)),
    },
  });
  let best = { gap: Infinity, shift: 0 };
  for (const other of entities) {
    if (other.id === entity.id || rotorOf(other)?.kind !== 'bevel') continue;
    for (let shift = -BEVEL_REACH; shift <= BEVEL_REACH; shift += BEVEL_STEP) {
      const found = bevelGap(at(shift), other);
      if (!found) continue;
      const gap = Math.abs(found.gap);
      if (gap < Math.min(best.gap, found.tolerance)) best = { gap, shift };
    }
  }
  if (best.gap === Infinity) return entity;
  const free = freeHeight(axle, entity, height + best.shift, entities);
  return free !== null && Math.abs(free - height - best.shift) < 1e-3 ? at(best.shift) : entity;
}

/** Un cónico metido en otro más de lo que encajan sus dientes: ahí no se puede dejar. */
function clashesWithBevel(entity: EntityRecord, entities: readonly EntityRecord[]): boolean {
  return entities.some((other) => {
    if (other.id === entity.id) return false;
    const found = bevelGap(entity, other);
    return found !== null && found.gap < -found.tolerance / 2;
  });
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
  axis: Vec3 = UP,
) {
  const anchorA: Vec3 = [0, -reach(entity, DOWN), 0];
  return createConnection(kind, entity.id, target?.id ?? null, { anchorA, axis });
}

/** Señalar algo ya ensartado en un eje es señalar el eje: lo nuevo va también en él, a su lado. */
function throughAxle(
  template: EntityRecord,
  hit: SurfaceHit,
  entities: readonly EntityRecord[],
): SurfaceHit {
  const { target } = hit;
  if (!target || isAxle(template) || !isThreaded(target)) return hit;
  const axle = axleOf(target, entities);
  return axle ? { ...hit, target: axle } : hit;
}

/** Ruedas, engranajes y poleas: lo que un eje atraviesa. */
const isThreaded = (entity: EntityRecord) => mountOf(entity) === 'hinge' && !isAxle(entity);

/** Altura en el eje de una pieza ensartada en él, o null si no lo está. */
function heightOn(axle: EntityRecord, piece: EntityRecord): number | null {
  const [x, y, z] = toLocal(axle.transform, piece.transform.position);
  const tilt = Math.abs(
    dot(rotate(axle.transform.rotation, UP), rotate(piece.transform.rotation, UP)),
  );
  const inside = y > -reach(axle, DOWN) && y < reach(axle, UP);
  return inside && tilt > 0.999 && Math.hypot(x, z) < 1e-3 ? y : null;
}

export const axleOf = (
  piece: EntityRecord,
  entities: readonly EntityRecord[],
): EntityRecord | undefined =>
  entities.find((axle) => isAxle(axle) && axle.id !== piece.id && heightOn(axle, piece) !== null);

/**
 * Hueco del eje más cercano a la altura pedida en el que la pieza cabe entera, sin pisar a las que
 * ya hay. null si no queda ninguno.
 */
export function freeHeight(
  axle: EntityRecord,
  piece: EntityRecord,
  wanted: number,
  entities: readonly EntityRecord[],
): number | null {
  const [below, above] = [reach(piece, DOWN), reach(piece, UP)];
  const [first, last] = [below - reach(axle, DOWN), reach(axle, UP) - above];
  const taken = entities.flatMap((other) => {
    const height = isThreaded(other) && other.id !== piece.id ? heightOn(axle, other) : null;
    if (height === null) return [];
    const along = dot(rotate(axle.transform.rotation, UP), rotate(other.transform.rotation, UP));
    const [down, up] = [reach(other, DOWN), reach(other, UP)];
    return along > 0 ? [[height - down, height + up]] : [[height - up, height + down]];
  });
  // Más gruesa que largo es el eje: centrada, si está sola.
  if (first > last) return taken.length === 0 ? 0 : null;
  const margin = 1e-6;
  const isFree = (height: number) =>
    height >= first - margin &&
    height <= last + margin &&
    taken.every(
      ([low, high]) => height - below >= high! - margin || height + above <= low! + margin,
    );
  const heights = [
    clamp(wanted, first, last),
    ...taken.flatMap(([low, high]) => [high! + below, low! - above]),
  ].filter(isFree);
  return heights.length === 0
    ? null
    : heights.reduce((a, b) => (Math.abs(b - wanted) < Math.abs(a - wanted) ? b : a));
}

/** Centrada en el eje de otra pieza y orientada como ella. */
function onSpindle(
  entity: EntityRecord,
  target: EntityRecord,
  { point }: SurfaceHit,
  { yaw, grid }: PlacementOptions,
  entities: readonly EntityRecord[],
): { seated: Transform; full: boolean } {
  const [below, above] = [reach(entity, DOWN), reach(entity, UP)];
  let full = false;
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
      const free = freeHeight(target, entity, wanted, entities);
      full = free === null;
      height = free ?? clamp(wanted, low + below, Math.max(low + below, high - above));
    }
  }
  const seated = compose(target.transform, {
    position: [0, height, 0],
    rotation: quatFromEuler(0, yaw, 0),
  });
  return { seated, full };
}

/**
 * De pie en la plataforma de un coche, o tumbado hacia delante si es un cohete, lo más cerca de donde se señala sin salirse de ella. Lo que
 * no cabe queda centrado.
 */
function onDeck(
  piece: EntityRecord,
  car: EntityRecord,
  point: Vec3,
  options: PlacementOptions,
): Transform {
  const { deck, roof, tail } = getPart(car.type).vehicle!(car.params);
  if (getPart(piece.type).tail) {
    // Sale de detrás, siempre derecha.
    const { min } = boundsOf(getEntityShapes(piece), { position: [0, 0, 0], rotation: IDENTITY });
    const [x, y, z] = tail ?? [0, deck.at[1], deck.at[2] + deck.depth / 2];
    return compose(car.transform, { position: [x, y, z - min[2]], rotation: IDENTITY });
  }
  // Unas alas van en medio, sobre el piloto: en la plataforma volcarían el coche hacia delante.
  const { at, width, depth } = isWing(piece) ? { at: roof, width: 0, depth: 0 } : deck;
  const rocket = isRocket(piece);
  const yaw = quatFromEuler(0, options.yaw, 0);
  const lying = rocket ? multiply(yaw, quatFromEuler(-Math.PI / 2, 0, 0)) : yaw;
  const { rotation } = keepTurn(compose(car.transform, { position: at, rotation: lying }), options);
  const turn = multiply(invert(car.transform.rotation), rotation);
  const { min, max } = boundsOf(getEntityShapes(piece), { position: [0, 0, 0], rotation: turn });
  const pointed = toLocal(car.transform, point);
  const along = (axis: 0 | 2, size: number) => {
    const middle = at[axis];
    const [low, high] = [middle - size / 2 - min[axis], middle + size / 2 - max[axis]];
    // Un cohete largo sobresale por detrás, no por el asiento.
    if (low > high) return rocket && axis === 2 ? low : (low + high) / 2;
    const { grid } = options;
    return clamp(grid === null ? pointed[axis] : snap(pointed[axis], grid, middle), low, high);
  };
  const position: Vec3 = [along(0, width), at[1] - min[1], along(2, depth)];
  return compose(car.transform, { position, rotation: turn });
}

/** De pie sobre la superficie, con su eje perpendicular a ella. */
function standOn(
  entity: EntityRecord,
  hit: SurfaceHit,
  { yaw, grid }: PlacementOptions,
): Transform {
  const frame = hit.target?.transform ?? IDENTITY_TRANSFORM;
  const normal = rotate(invert(frame.rotation), hit.normal);
  const gap = mountOf(entity) === 'hinge' ? CLEARANCE : 0;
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

/** Recta que va del ojo del jugador a donde señala, con dirección unitaria. */
export interface Sight {
  readonly origin: Vec3;
  readonly direction: Vec3;
}

/** Radianes entre el cursor y un eje para que lo atraiga: unos 35 píxeles. */
const MAGNET_ANGLE = 0.045;
/** Un eje algo más lejos que lo señalado sigue a la vista; más allá, lo tapa. */
const MAGNET_DEPTH = 0.3;

const isRocket = (entity: EntityRecord) => getPart(entity.type).rocket !== undefined;
const isWing = (entity: EntityRecord) => getPart(entity.type).wing !== undefined;
/** Lo que hace volar: suelto en el suelo solo se apoya, porque fijo no despegaría. */
const isAirborne = (entity: EntityRecord) => {
  const { propeller, parachute, airborne } = getPart(entity.type);
  return (
    airborne === true ||
    isRocket(entity) ||
    isWing(entity) ||
    propeller !== undefined ||
    parachute !== undefined
  );
};
const isVehicle = (entity: EntityRecord) => getPart(entity.type).vehicle !== undefined;
/** Lo que mueve un coche, alimenta su motor o lo hace volar: va en su sitio, y no donde caiga. */
export const powersVehicle = (entity: EntityRecord) => {
  const { spindle, electrical } = getPart(entity.type);
  return (
    isAirborne(entity) ||
    (isMotor(entity) && spindle?.joint === 'hinge') ||
    electrical?.(entity.params).model.kind === 'battery'
  );
};

/** m por encima de la plataforma de un coche en los que algo cuenta como puesto en ella. */
const DECK_REACH = 0.8;

/** El coche en cuya plataforma está un punto, hasta `reach` m por encima. */
const carUnder = (point: Vec3, entities: readonly EntityRecord[], reach: number) =>
  entities.find((car) => {
    const deck = getPart(car.type).vehicle?.(car.params).deck;
    if (!deck) return false;
    const [x, y, z] = subtract(toLocal(car.transform, point), deck.at);
    return Math.abs(x) < deck.width / 2 && Math.abs(z) < deck.depth / 2 && y > -0.1 && y < reach;
  });

const isAxle = (entity: EntityRecord) => getPart(entity.type).spindle?.seat === null;
/** Motor o cilindro: mueve lo que se le monta. */
export const isDrive = (entity: EntityRecord) =>
  ['hinge', 'slider'].includes(getPart(entity.type).spindle?.joint ?? '');
/** Lo que se le pone encima, sea lo que sea, queda unido a ello. */
export const isHolder = (entity: EntityRecord) => isDrive(entity) || isVehicle(entity);

/**
 * Un eje es muy fino para acertarle con el ratón, y un motor pequeño o lejano también: si se
 * señala cerca de uno con algo que se le puede montar, cuenta como si se hubiera acertado. Con un
 * motor o una batería, señalar lo que ya hay en la plataforma de un coche es señalar el coche.
 */
export function aimAtSpindle(
  template: EntityRecord,
  hit: SurfaceHit,
  { origin, direction }: Sight,
  entities: readonly EntityRecord[],
): SurfaceHit {
  if (hit.target && !isVehicle(hit.target) && powersVehicle(template)) {
    const car = carUnder(hit.point, entities, DECK_REACH);
    return car ? { ...hit, target: car } : hit;
  }
  if (mountOf(template) !== 'hinge' || isAxle(template)) return hit;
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

const AXLE_STEPS = 40;
const DECK_STEPS = 20;

/** Sitios a lo ancho de la plataforma de un coche, del más cercano a lo señalado al más lejano. */
function* placesOnDeck(car: EntityRecord, hit: SurfaceHit): Generator<SurfaceHit> {
  const { at, width } = getPart(car.type).vehicle!(car.params).deck;
  const [from, , z] = toLocal(car.transform, hit.point);
  const across = Array.from(
    { length: DECK_STEPS + 1 },
    (_, i) => at[0] + width * (i / DECK_STEPS - 0.5),
  ).sort((a, b) => Math.abs(a - from) - Math.abs(b - from));
  for (const x of across) {
    const { position } = compose(car.transform, { position: [x, at[1], z], rotation: IDENTITY });
    yield { ...hit, point: position };
  }
}

/**
 * Sitios donde probar lo que se señala, del preferido al más lejano. En un eje, si junto a la pared
 * tropieza con algo, a lo largo de él suele haber hueco; en la plataforma de un coche, al lado.
 */
export function* placesAlong(
  template: EntityRecord,
  pointed: SurfaceHit,
  entities: readonly EntityRecord[],
): Generator<SurfaceHit> {
  yield pointed;
  if (pointed.target && isVehicle(pointed.target) && powersVehicle(template)) {
    yield* placesOnDeck(pointed.target, pointed);
    return;
  }
  if (!isThreaded(template)) return;
  const hit = throughAxle(template, pointed, entities);
  if (!hit.target || !isAxle(hit.target)) return;
  const { target, point } = hit;
  const [low, high] = [-reach(target, DOWN), reach(target, UP)];
  const [, from] = toLocal(target.transform, point);
  const heights = Array.from(
    { length: AXLE_STEPS + 1 },
    (_, i) => low + ((high - low) * i) / AXLE_STEPS,
  ).sort((a, b) => Math.abs(a - from) - Math.abs(b - from));
  for (const height of heights) {
    const at = compose(target.transform, { position: [0, height, 0], rotation: IDENTITY });
    yield { ...hit, point: at.position };
  }
}

/** Metros entre una pieza y la que la sujeta para considerar que se tocan. */
const TOUCH = 0.012;

/**
 * Pieza en la que está montada otra por la unión dada, a juzgar solo por dónde están: el eje que la
 * atraviesa, el motor que la mueve o, si no, la que toca con su base.
 */
export function supportOf(
  piece: EntityRecord,
  { kind, anchorA }: Pick<ConnectionRecord, 'kind' | 'anchorA'>,
  entities: readonly EntityRecord[],
): EntityRecord | undefined {
  const axle = kind === 'weld' && isThreaded(piece) ? axleOf(piece, entities) : undefined;
  if (axle) return axle;
  const base = compose(piece.transform, { position: anchorA, rotation: IDENTITY }).position;
  const touched = entities.flatMap((other) => {
    if (other.id === piece.id) return [];
    const { min, max } = boundsOf(getEntityShapes(other));
    const point = toLocal(other.transform, base);
    const away = Math.hypot(...point.map((n, i) => n - clamp(n, min[i as 0], max[i as 0])));
    const drives = getPart(other.type).spindle?.joint === kind && isDrive(other);
    return away < TOUCH ? [{ other, rank: drives ? -1 : away }] : [];
  });
  return touched.sort((a, b) => a.rank - b.rank)[0]?.other;
}

/** Distancia al eje de `target`, si la pieza está a su altura; si no, infinito. */
function distanceToSpindle(entity: EntityRecord, target: EntityRecord): number {
  const [x, y, z] = toLocal(target.transform, entity.transform.position);
  const low = -reach(target, DOWN) - reach(entity, UP);
  const high = reach(target, UP) + reach(entity, DOWN);
  return y > low && y < high ? Math.hypot(x, z) : Infinity;
}

/** La unión que sujeta una pieza mecánica por su propio eje, como las que crea `placePart`. */
export const isOwnMount = (
  { a, kind, anchorA, axis }: ConnectionRecord,
  { id, type }: EntityRecord,
) =>
  a === id &&
  (kind === 'weld' || kind === 'hinge' || kind === 'slider') &&
  Math.hypot(anchorA[0], anchorA[2]) < 1e-6 &&
  // Un carro corre a lo largo de su X.
  (Math.abs(axis[1]) > 0.999 || (kind === 'slider' && getPart(type).mount === 'slider'));

/** `rotation`, con el mínimo giro que pone su eje en la dirección de `axis`. */
const turnAxisTo = (rotation: Quat, axis: Vec3): Quat =>
  multiply(rotationBetween(rotate(rotation, UP), axis), rotation);

/**
 * Uniones que la pieza pierde al moverla: si es mecánica, la que la sujeta por su eje; si no,
 * solo la que la hacía girar en un motor.
 */
function mountsOf(world: WorldDocument, piece: EntityRecord): ConnectionRecord[] {
  const isMechanical = mountOf(piece) !== undefined;
  return Object.values(world.connections).filter((link) => {
    if (!isOwnMount(link, piece)) return false;
    const target = link.b === null ? undefined : world.entities[link.b];
    return isMechanical || (target !== undefined && isHolder(target));
  });
}

/** m a los que hay que acercar algo a la plataforma de un coche, con las flechas, para montarlo. */
const DECK_NEAR = 0.2;

const isSlide = (before: EntityRecord, after: EntityRecord) =>
  Math.abs(before.transform.position[1] - after.transform.position[1]) < 1e-4 &&
  before.transform.rotation.every((n, i) => Math.abs(n - after.transform.rotation[i]!) < 1e-9);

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
  magnet = true,
): WorldDocument {
  const carried = carriedBy(world, [moved.id]);
  // Lo que la sujeta al escenario solo sigue si se desliza por la misma superficie, sin girar ni
  // subir; si no, se suelta y cae al simular. Si se sale de ella, Mechanism tampoco la sujeta.
  const grounded = isSlide(world.entities[moved.id]!, moved)
    ? []
    : mountsOf(world, world.entities[moved.id]!).filter(({ b }) => b === null);
  if (grid === null) return replaceMount(relocate(world, moved, carried), grounded, null);
  if (powersVehicle(moved)) {
    const others = Object.values(world.entities).filter(({ id }) => !carried.has(id));
    const base = compose(moved.transform, {
      position: [0, -reach(moved, DOWN), 0],
      rotation: IDENTITY,
    }).position;
    const car = carUnder(base, others, DECK_NEAR);
    const mounts = mountsOf(world, moved);
    if (car) {
      const hit = { target: car, point: moved.transform.position, normal: UP };
      // Con las flechas se afina: se queda donde se lleva, sin saltar a la cuadrícula del coche.
      const options = { yaw: 0, grid: null, keep: moved.transform.rotation };
      const { entity, connection } = placePart(moved, hit, options, others);
      return replaceMount(relocate(world, entity, carried), mounts, connection);
    }
    // Al sacarlo del coche, deja de estar sujeto a él.
    const left = mounts.filter(({ b }) => b !== null && isVehicle(world.entities[b]!));
    return replaceMount(relocate(world, moved, carried), [...left, ...grounded], null);
  }
  if (mountOf(moved) !== 'hinge') {
    return replaceMount(
      alignBlock(relocate(world, moved, carried), carried, magnet),
      grounded,
      null,
    );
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
    left.push(...grounded);
    return replaceMount(alignBlock(relocate(world, moved, carried), carried, magnet), left, null);
  }

  const { target } = best;
  const hit = { target, point: moved.transform.position, normal: UP };
  const options = { yaw: 0, grid, magnet, keep: moved.transform.rotation };
  const { entity, connection, full } = placePart(moved, hit, options, others);
  if (full) return relocate(world, moved, carried);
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
  { yaw, grid, magnet = true }: PlacementOptions,
): WorldDocument {
  const piece = world.entities[id]!;
  const carried = carriedBy(world, ids);
  const options = { yaw, grid, magnet, keep: piece.transform.rotation };
  const isMechanical = mountOf(piece) !== undefined;
  if (ids.length === 1 && (isMechanical || (hit.target && isHolder(hit.target)))) {
    const others = Object.values(world.entities).filter((other) => !carried.has(other.id));
    const { entity, connection, full } = placePart(piece, hit, options, others);
    if (full) return world;
    const placed = relocate(world, entity, carried);
    // Un eje que ya lleva engranajes también los encaja con los vecinos.
    const threaded = hit.target && getPart(hit.target.type).spindle;
    const isLoose = grid !== null && !threaded;
    const aligned = isLoose ? alignBlock(placed, carried, magnet) : placed;
    return replaceMount(aligned, mountsOf(world, piece), connection);
  }

  const toPiece = inverse(piece.transform);
  const shapes = shapesOf([...carried].map((member) => world.entities[member]!)).map((placed) => ({
    ...placed,
    ...compose(toPiece, placed),
  }));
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
  if (ids.length === 1 && mountOf(piece)) {
    return add(position, rotate(rotation, [0, -reach(piece, DOWN), 0]));
  }
  const low = [...carried].map((id) => {
    const entity = world.entities[id]!;
    return boundsOf(getEntityShapes(entity), entity.transform).min[1];
  });
  return [position[0], Math.min(...low), position[2]];
}
