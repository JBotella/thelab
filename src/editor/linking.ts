import { add, dot, invert, rotate, scale, subtract, toLocal, type Vec3 } from '@/core/math';
import {
  createConnection,
  isLineKind,
  type ConnectionKind,
  type ConnectionRecord,
} from '@/entities/connections';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { pulleyOf } from '@/systems/mechanics/ropes';
import { areParallel, offsetBetween, rotorOf } from '@/systems/mechanics/transmission';
import { axleOf, freeHeight, snapToFace } from './mounting';
import { connectTerminals } from './wiring';
import type { SurfaceHit } from './placement';

/** Punto de una pieza, o del escenario, elegido para unirla. En su sistema de referencia. */
export interface LinkPoint {
  readonly entity: EntityId | null;
  readonly point: Vec3;
  readonly normal: Vec3;
  /** Borne, si lo que se une es un cable. */
  readonly terminal?: string;
  /** Cuerda: poleas elegidas después de este punto, en orden. */
  readonly route?: readonly EntityId[];
}

/**
 * Una cuerda empezada que pasa por una polea más. null si el punto no es una polea nueva: entonces
 * es donde acaba.
 */
export function throughPulley(
  start: LinkPoint,
  point: LinkPoint,
  entities: Readonly<Record<EntityId, EntityRecord>>,
): LinkPoint | null {
  const pulley = point.entity === null ? undefined : entities[point.entity];
  if (!pulley || !pulleyOf(pulley) || pulley.id === start.entity) return null;
  if (start.route?.includes(pulley.id)) return null;
  return { ...start, route: [...(start.route ?? []), pulley.id] };
}

export function toLinkPoint(hit: SurfaceHit, grid: number | null): LinkPoint {
  const point = snapToFace(hit, grid);
  if (!hit.target) return { entity: null, point, normal: hit.normal };
  const { id, transform } = hit.target;
  return {
    entity: id,
    point: toLocal(transform, point),
    normal: rotate(invert(transform.rotation), hit.normal),
  };
}

export type LinkResult =
  /** `moved`: la polea que hay que subir o bajar para que la correa quede recta. */
  | { readonly connection: ConnectionRecord; readonly moved?: EntityRecord }
  /** Soldar al escenario es lo mismo que fijar la pieza. */
  | { readonly anchor: EntityRecord }
  | { readonly error: string };

/** La correa admite un pequeño desvío entre las dos poleas. */
function isLevel(a: EntityRecord, b: EntityRecord): boolean {
  const thickness = Math.min(rotorOf(a)!.height, rotorOf(b)!.height);
  return Math.abs(offsetBetween(a, b).axial) < thickness * 0.25;
}

/** `pulley` deslizada por su eje hasta la altura de `other`; null si no tiene eje o no cabe ahí. */
function levelWith(
  pulley: EntityRecord,
  other: EntityRecord,
  entities: readonly EntityRecord[],
): EntityRecord | null {
  const axle = axleOf(pulley, entities);
  if (!axle) return null;
  const along = rotate(axle.transform.rotation, [0, 1, 0]);
  const height = dot(subtract(other.transform.position, axle.transform.position), along);
  const free = freeHeight(axle, pulley, height, entities);
  if (free === null || Math.abs(free - height) > 1e-3) return null;
  const position = add(axle.transform.position, scale(along, height));
  return { ...pulley, transform: { ...pulley.transform, position } };
}

/** Une dos puntos, o explica por qué no se puede. */
export function linkPoints(
  kind: ConnectionKind,
  first: LinkPoint,
  second: LinkPoint,
  { entities, connections }: Pick<WorldDocument, 'entities' | 'connections'>,
): LinkResult {
  if (isLineKind(kind)) return connectTerminals(kind, first, second, { connections });
  if (kind === 'rope') return tieRope(first, second);
  // El escenario no se mueve, así que siempre es el que sujeta.
  const [a, b] = first.entity === null ? [second, first] : [first, second];
  const pieceA = a.entity === null ? undefined : entities[a.entity];
  const pieceB = b.entity === null ? undefined : entities[b.entity];
  if (!pieceA) return { error: 'Al menos uno de los dos puntos tiene que ser de una pieza.' };
  if (pieceA === pieceB) return { error: 'Elige dos piezas distintas.' };

  if (kind === 'belt') {
    if (!pieceB || [pieceA, pieceB].some((piece) => rotorOf(piece)?.kind !== 'pulley')) {
      return { error: 'La correa une dos poleas.' };
    }
    if (!areParallel(pieceA, pieceB)) return { error: 'Las poleas tienen que estar paralelas.' };
    const connection = createConnection(kind, pieceA.id, pieceB.id);
    const repeated = Object.values(connections).some(
      (link) =>
        link.kind === kind && [link.a, link.b].every((id) => [a.entity, b.entity].includes(id)),
    );
    if (repeated) return { error: 'Esas dos poleas ya tienen su correa.' };
    if (!isLevel(pieceA, pieceB)) {
      const all = Object.values(entities);
      const moved = levelWith(pieceB, pieceA, all) ?? levelWith(pieceA, pieceB, all);
      if (moved) return { connection, moved };
      return { error: 'Las poleas tienen que estar a la misma altura, o la correa se saldría.' };
    }
    return { connection };
  }
  if (kind === 'weld' && !pieceB) return { anchor: { ...pieceA, anchored: true } };
  return {
    connection: createConnection(kind, pieceA.id, pieceB?.id ?? null, {
      anchorA: a.point,
      anchorB: b.point,
      axis: a.normal,
    }),
  };
}

/** Cuerda de `start`, por sus poleas, hasta `end`. */
function tieRope(start: LinkPoint, end: LinkPoint): LinkResult {
  const route = start.route ?? [];
  if (start.entity === null && end.entity === null) {
    return { error: 'Al menos uno de los dos extremos tiene que ser una pieza.' };
  }
  if (start.entity === end.entity && route.length === 0) {
    return { error: 'Ata la cuerda a otra pieza, o pásala antes por una polea.' };
  }
  // El escenario no se mueve, así que va al final; la cuerda se recorre al revés.
  const [a, b, path] =
    start.entity === null ? [end, start, [...route].reverse()] : [start, end, route];
  return {
    connection: createConnection('rope', a.entity!, b.entity, {
      anchorA: a.point,
      anchorB: b.point,
      route: path,
    }),
  };
}
