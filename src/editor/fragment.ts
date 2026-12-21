import { centerOf, unionBounds } from '@/core/geometry';
import { createId } from '@/core/id';
import { clamp, compose, IDENTITY, scale, type Transform, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { getConnectionKind, linkedPieces, type ConnectionRecord } from '@/entities/connections';
import { getEntityShapes, getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, ParamSpec, WorldDocument } from '@/entities/types';
import { withConnections, withEntities } from './history';
import { entityBounds, rescaleEntity } from './transform';

/** Unas piezas con sus mandos, sus programas y las uniones que hay entre ellas. */
export interface Fragment extends Pick<WorldDocument, 'controls' | 'programs'> {
  readonly entities: readonly EntityRecord[];
  readonly connections: readonly ConnectionRecord[];
}

/** Las uniones con piezas que se quedan fuera no se incluyen; las que van al escenario, sí. */
export function fragmentOf(
  world: Pick<WorldDocument, 'entities' | 'connections' | 'controls' | 'programs'>,
  ids: readonly EntityId[],
): Fragment {
  const members = new Set(ids);
  const only = <T>(items: Readonly<Record<EntityId, T>>): Record<EntityId, T> =>
    Object.fromEntries(Object.entries(items).filter(([id]) => members.has(id)));
  return {
    entities: ids.flatMap((id) => world.entities[id] ?? []),
    connections: Object.values(world.connections).filter((link) =>
      linkedPieces(link).every((id) => members.has(id)),
    ),
    controls: only(world.controls),
    programs: only(world.programs),
  };
}

export function withFragment(world: WorldDocument, fragment: Fragment): WorldDocument {
  const joined = withConnections(withEntities(world, fragment.entities), fragment.connections);
  return {
    ...joined,
    controls: { ...world.controls, ...fragment.controls },
    programs: { ...world.programs, ...fragment.programs },
  };
}

/**
 * El mismo, con identidades nuevas: puede convivir con el original. Si una unión lo sujeta a una
 * pieza de fuera, como el eje en el que se acaba de montar, sigue siendo a esa.
 */
export function cloneFragment({ entities, connections, controls, programs }: Fragment): Fragment {
  const newId = new Map(entities.map(({ id }) => [id, createId()]));
  const nameOf = (id: EntityId) => newId.get(id) ?? id;
  const renamed = <T>(items: Readonly<Record<EntityId, T>>): Record<EntityId, T> =>
    Object.fromEntries(Object.entries(items).map(([id, value]) => [nameOf(id), value]));
  return {
    entities: entities.map((entity) => ({ ...entity, id: nameOf(entity.id) })),
    connections: connections.map((link) => ({
      ...link,
      id: createId(),
      a: nameOf(link.a),
      b: link.b === null ? null : nameOf(link.b),
      ...(link.route && { route: link.route.map(nameOf) }),
    })),
    controls: renamed(controls),
    programs: renamed(programs),
  };
}

/** Lo lleva, como un bloque, al sistema de referencia `frame`. */
export const moveFragment = (fragment: Fragment, frame: Transform): Fragment => ({
  ...fragment,
  entities: fragment.entities.map((entity) => ({
    ...entity,
    transform: compose(frame, entity.transform),
  })),
  // Sin pieza `b`, su punto está en el mundo y se mueve con lo demás.
  connections: fragment.connections.map((link) =>
    link.b === null ? { ...link, anchorB: pointIn(frame, link.anchorB) } : link,
  ),
});

const pointIn = (frame: Transform, point: Vec3): Vec3 =>
  compose(frame, { position: point, rotation: IDENTITY }).position;

/**
 * El factor más cercano a `wanted` con el que ninguna medida se sale de sus límites. Si cada pieza
 * se quedara en el suyo, dejarían de encajar entre ellas.
 */
function feasibleFactor({ entities }: Fragment, wanted: number): number {
  let [low, high] = [0, Infinity];
  for (const { type, params } of entities) {
    for (const { key, unit, min, max } of getPart(type).params) {
      const value = params[key]!;
      if (unit !== 'm' || value <= 0) continue;
      low = Math.max(low, min / value);
      high = Math.min(high, max / value);
    }
  }
  return clamp(wanted, Math.min(low, 1), Math.max(high, 1));
}

/** A otra escala, alrededor del origen. Como en `rescaleEntity`, cambian las medidas y nada más. */
export function scaleFragment(
  fragment: Fragment,
  wanted: number,
): { fragment: Fragment; factor: number } {
  const factor = feasibleFactor(fragment, wanted);
  if (factor === 1) return { fragment, factor };
  const isLength = ({ unit }: ParamSpec) => unit === 'm';
  return {
    factor,
    fragment: {
      ...fragment,
      entities: fragment.entities.map((entity) => {
        const { position, rotation } = entity.transform;
        return {
          ...rescaleEntity(entity, factor),
          transform: { position: scale(position, factor), rotation },
        };
      }),
      connections: fragment.connections.map((link) => {
        const lengths = getConnectionKind(link.kind).params.filter(isLength);
        const params = { ...link.params };
        for (const { key, min, max } of lengths) {
          params[key] = clamp(params[key]! * factor, min, max);
        }
        return {
          ...link,
          params,
          anchorA: scale(link.anchorA, factor),
          anchorB: scale(link.anchorB, factor),
        };
      }),
    },
  };
}

/** Formas de varias piezas en un mismo sistema de referencia. */
export const shapesOf = (entities: readonly EntityRecord[]): PlacedShape[] =>
  entities.flatMap((entity) =>
    getEntityShapes(entity).map((placed) => ({ ...placed, ...compose(entity.transform, placed) })),
  );

/** Copia pegada al original por su lado +X. */
export function duplicate(fragment: Fragment): Fragment {
  const { min, max } = unionBounds(fragment.entities.map(entityBounds));
  const position: Vec3 = [max[0] - min[0], 0, 0];
  return cloneFragment(moveFragment(fragment, { position, rotation: IDENTITY }));
}

/**
 * Listo para guardarse y colocarse en cualquier sitio: con el centro de su base en el origen y a
 * tamaño normal, aunque se haya construido en una mesa a escala `builtAt`.
 */
export function normalize(fragment: Fragment, builtAt: number): Fragment {
  const bounds = unionBounds(fragment.entities.map(entityBounds));
  const [x, , z] = centerOf(bounds);
  const position: Vec3 = [-x, -bounds.min[1], -z];
  const centred = moveFragment(cloneFragment(fragment), { position, rotation: IDENTITY });
  return scaleFragment(centred, 1 / builtAt).fragment;
}
