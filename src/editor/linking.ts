import { invert, rotate, toLocal, type Vec3 } from '@/core/math';
import {
  createConnection,
  isLineKind,
  type ConnectionKind,
  type ConnectionRecord,
} from '@/entities/connections';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { areParallel, rotorOf } from '@/systems/mechanics/transmission';
import { snapToFace } from './mounting';
import { connectTerminals } from './wiring';
import type { SurfaceHit } from './placement';

/** Punto de una pieza, o del escenario, elegido para unirla. En su sistema de referencia. */
export interface LinkPoint {
  readonly entity: EntityId | null;
  readonly point: Vec3;
  readonly normal: Vec3;
  /** Borne, si lo que se une es un cable. */
  readonly terminal?: string;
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
  | { readonly connection: ConnectionRecord }
  /** Soldar al escenario es lo mismo que fijar la pieza. */
  | { readonly anchor: EntityRecord }
  | { readonly error: string };

/** Une dos puntos, o explica por qué no se puede. */
export function linkPoints(
  kind: ConnectionKind,
  first: LinkPoint,
  second: LinkPoint,
  { entities, connections }: Pick<WorldDocument, 'entities' | 'connections'>,
): LinkResult {
  if (isLineKind(kind)) return connectTerminals(kind, first, second, { connections });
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
