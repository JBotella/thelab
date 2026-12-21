import {
  add,
  clamp,
  compose,
  cross,
  dot,
  IDENTITY,
  rotate,
  scale,
  subtract,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { ConnectionRecord } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { rotorOf } from './transmission';

/** Rueda por la que pasa o en la que se enrolla la cuerda. Su eje es la Y de la pieza. */
export interface RopeWheel {
  readonly radius: number;
  readonly width: number;
  /** Tambor: la cuerda acaba en él y se enrolla al girar. Si no, es una polea por la que pasa. */
  readonly winch: boolean;
}

/** Punto por el que pasa una cuerda: donde se ata, una polea o un tambor. */
export interface RopeStop {
  /** null: el escenario. */
  readonly entity: EntityId | null;
  /** En el sistema de la pieza, o del mundo si no hay pieza. El centro, si es una rueda. */
  readonly point: Vec3;
  readonly wheel: RopeWheel | null;
}

/** Cuerda en el mundo, tal como está ahora. */
export interface RopeShape {
  /** Por cada parada, el punto que se mueve con la pieza y empuja de ella: centro o contacto. */
  readonly handles: readonly Vec3[];
  /** Tramos rectos, de una parada a la siguiente. */
  readonly spans: readonly (readonly [Vec3, Vec3])[];
  /** Lo que rodea cada polea; vacío en el resto. */
  readonly arcs: readonly (readonly Vec3[])[];
  /** Largo de los tramos y los arcos. No cuenta lo enrollado en los tambores. */
  readonly length: number;
}

const ARC_STEPS = 10;

export const winchOf = (entity: EntityRecord): RopeWheel | null => {
  const winch = getPart(entity.type).winch?.(entity.params);
  return winch ? { ...winch, winch: true } : null;
};

/** Una polea por la que puede pasar una cuerda. Un tambor, no: la cuerda acaba en él. */
export function pulleyOf(entity: EntityRecord): RopeWheel | null {
  const rotor = rotorOf(entity);
  if (rotor?.kind !== 'pulley' || winchOf(entity)) return null;
  return { radius: rotor.radius, width: rotor.height, winch: false };
}

/** Las paradas de una cuerda, de `a` a `b`. */
export function ropeStops(
  { a, b, anchorA, anchorB, route }: ConnectionRecord,
  entities: Readonly<Record<EntityId, EntityRecord>>,
): RopeStop[] {
  const end = (id: EntityId | null, point: Vec3): RopeStop => {
    const entity = id === null ? undefined : entities[id];
    const winch = entity && winchOf(entity);
    return winch
      ? { entity: id, point: [0, 0, 0], wheel: winch }
      : { entity: id, point, wheel: null };
  };
  const vias = (route ?? []).map((id): RopeStop => {
    const wheel = pulleyOf(entities[id]!);
    return { entity: id, point: [0, 0, 0], wheel };
  });
  return [end(a, anchorA), ...vias, end(b, anchorB)];
}

const unit = (v: Vec3): Vec3 => {
  const size = Math.hypot(...v);
  return size < 1e-9 ? [0, 0, 0] : scale(v, 1 / size);
};

/** Lo que tiene `v` perpendicular a la dirección unitaria `normal`. */
const flatten = (v: Vec3, normal: Vec3): Vec3 => subtract(v, scale(normal, dot(v, normal)));

/** Donde la cuerda deja el tambor camino de `toward`. Siempre por el mismo lado. */
function winchContact(center: Vec3, axis: Vec3, wheel: RopeWheel, toward: Vec3): Vec3 {
  const offset = subtract(toward, center);
  const flat = flatten(offset, axis);
  const away = Math.hypot(...flat);
  const along = clamp(dot(offset, axis), -wheel.width / 2, wheel.width / 2);
  const side = scale(axis, along);
  if (away <= wheel.radius) return add(add(center, side), scale(unit(flat), wheel.radius));
  const out = scale(flat, 1 / away);
  const cos = wheel.radius / away;
  const sin = Math.sqrt(1 - cos * cos);
  const radial = add(scale(out, cos), scale(cross(axis, out), sin));
  return add(add(center, side), scale(radial, wheel.radius));
}

/** Arco que rodea una polea de `from` a `to` (desde el centro), por el lado de `around`. */
function arcAround(center: Vec3, axis: Vec3, from: Vec3, to: Vec3, around: Vec3): Vec3[] {
  const normal = cross(from, to);
  let angle = Math.atan2(dot(normal, axis), dot(from, to));
  // Se va por el lado en el que está la cuerda.
  const mid = (t: number) => rotate(quatAxis(axis, angle * t), from);
  if (dot(mid(0.5), around) < 0) angle -= Math.sign(angle || 1) * 2 * Math.PI;
  return Array.from({ length: ARC_STEPS + 1 }, (_, i) =>
    add(center, rotate(quatAxis(axis, (angle * i) / ARC_STEPS), from)),
  );
}

function quatAxis(axis: Vec3, angle: number) {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)] as const;
}

/** La cuerda con las piezas donde están ahora. */
export function ropeShape(
  stops: readonly RopeStop[],
  poseOf: (id: EntityId) => Transform,
): RopeShape {
  const frames = stops.map(({ entity, point }) => {
    const pose =
      entity === null ? { position: [0, 0, 0] as Vec3, rotation: IDENTITY } : poseOf(entity);
    return {
      center: compose(pose, { position: point, rotation: IDENTITY }).position,
      axis: rotate(pose.rotation, [0, 1, 0]),
    };
  });
  const centers = frames.map(({ center }) => center);
  // Contacto de cada parada con el tramo anterior y con el siguiente.
  const inward: Vec3[] = [];
  const outward: Vec3[] = [];
  const arcs: Vec3[][] = [];
  stops.forEach(({ wheel }, k) => {
    const { center, axis } = frames[k]!;
    const [previous, next] = [centers[k - 1], centers[k + 1]];
    if (!wheel) {
      inward.push(center);
      outward.push(center);
      arcs.push([]);
      return;
    }
    if (wheel.winch || !previous || !next) {
      const toward = (previous ?? next)!;
      const contact = winchContact(center, axis, wheel, toward);
      inward.push(contact);
      outward.push(contact);
      arcs.push([]);
      return;
    }
    const back = unit(flatten(subtract(previous, center), axis));
    const ahead = unit(flatten(subtract(next, center), axis));
    const side = (toward: Vec3, other: Vec3) =>
      scale(unit(flatten(subtract(toward, other), toward)), wheel.radius);
    const [entry, exit] = [side(back, ahead), side(ahead, back)];
    inward.push(add(center, entry));
    outward.push(add(center, exit));
    const around = scale(add(back, ahead), -1);
    const flat = Math.hypot(...entry) > 1e-9 && Math.hypot(...exit) > 1e-9;
    arcs.push(flat ? arcAround(center, axis, entry, exit, around) : []);
  });

  const spans = stops.slice(1).map((_, k) => [outward[k]!, inward[k + 1]!] as const);
  let length = 0;
  for (const [from, to] of spans) length += Math.hypot(...subtract(to, from));
  for (const arc of arcs) {
    for (let i = 1; i < arc.length; i++) length += Math.hypot(...subtract(arc[i]!, arc[i - 1]!));
  }
  // Las poleas tiran de su centro: así no se ponen a girar por donde las toca la cuerda.
  const handles = stops.map(({ wheel }, k) => (wheel && !wheel.winch ? centers[k]! : inward[k]!));
  return { handles, spans, arcs, length };
}
