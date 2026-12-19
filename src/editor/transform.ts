import { boundsOf, centerOf, extentAlong, unionBounds, type Bounds } from '@/core/geometry';
import {
  add,
  IDENTITY,
  invert,
  multiply,
  rotate,
  snap,
  subtract,
  type Quat,
  type Transform,
  type Vec3,
} from '@/core/math';
import { createId } from '@/core/id';
import type { ConnectionRecord } from '@/entities/connections';
import { clampParam } from '@/entities/params';
import { getEntityShapes, getPart } from '@/entities/registry';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';

type Entities = readonly EntityRecord[];

export const entityBounds = (entity: EntityRecord): Bounds =>
  boundsOf(getEntityShapes(entity), entity.transform);

/** Punto y orientación del gizmo: los de la pieza, o el centro del grupo. */
export function pivotOf(entities: Entities): Transform {
  if (entities.length === 1) return entities[0]!.transform;
  return { position: centerOf(unionBounds(entities.map(entityBounds))), rotation: IDENTITY };
}

/** Desplazamiento que deja el borde del grupo sobre la cuadrícula en los ejes que se mueven. */
export function snapMove(entities: Entities, delta: Vec3, grid: number): Vec3 {
  const { min } = unionBounds(entities.map(entityBounds));
  return delta.map((value, axis) => {
    const edge = min[axis as 0];
    return Math.abs(value) < 1e-6 ? 0 : snap(edge + value, grid) - edge;
  }) as unknown as Vec3;
}

/** Igual, pero a lo largo de los ejes propios de la pieza: se ajusta la distancia recorrida. */
export function snapMoveLocal(rotation: Quat, delta: Vec3, grid: number): Vec3 {
  const [x, y, z] = rotate(invert(rotation), delta);
  return rotate(rotation, [snap(x, grid), snap(y, grid), snap(z, grid)]);
}

const withTransform = (entity: EntityRecord, transform: Transform): EntityRecord => ({
  ...entity,
  transform,
});

export const moveEntities = (entities: Entities, delta: Vec3): EntityRecord[] =>
  entities.map((entity) =>
    withTransform(entity, {
      ...entity.transform,
      position: add(entity.transform.position, delta),
    }),
  );

export const rotateEntities = (entities: Entities, pivot: Vec3, turn: Quat): EntityRecord[] =>
  entities.map((entity) =>
    withTransform(entity, {
      position: add(pivot, rotate(turn, subtract(entity.transform.position, pivot))),
      rotation: multiply(turn, entity.transform.rotation),
    }),
  );

/** Cambia las dimensiones sin mover la base: una pieza apoyada sigue apoyada. */
export function resizeEntity(entity: EntityRecord, changes: PartParams): EntityRecord {
  const { params: specs } = getPart(entity.type);
  const params = { ...entity.params };
  for (const spec of specs) {
    const value = changes[spec.key];
    if (value !== undefined) params[spec.key] = clampParam(spec, value);
  }
  const resized = { ...entity, params };
  const depth = (e: EntityRecord) => extentAlong(getEntityShapes(e), IDENTITY, [0, -1, 0]);
  const { position, rotation } = entity.transform;
  const lift = rotate(rotation, [0, depth(resized) - depth(entity), 0]);
  return withTransform(resized, { position: add(position, lift), rotation });
}

/** Convierte los factores del gizmo de escala en dimensiones reales. */
export function scaleEntity(
  entity: EntityRecord,
  factors: Vec3,
  grid: number | null,
): EntityRecord {
  const changes: Record<string, number> = {};
  for (const { key, axes, isRadius, integer } of getPart(entity.type).params) {
    if (axes.length === 0) continue;
    // Un radio depende de varios ejes: manda el que más se haya estirado o encogido.
    const factor = axes
      .map((axis) => Math.max(Math.abs(factors[axis]), 0.001))
      .reduce((a, b) => (Math.abs(Math.log(b)) > Math.abs(Math.log(a)) ? b : a));
    if (Math.abs(factor - 1) < 1e-6) continue;
    const value = entity.params[key]! * factor;
    const step = grid && !integer && (isRadius ? grid / 2 : grid);
    changes[key] = step ? Math.max(step, snap(value, step)) : value;
  }
  return resizeEntity(entity, changes);
}

/** La misma pieza a otra escala: cambia todas sus medidas, pero no su funcionamiento. */
export function rescaleEntity(entity: EntityRecord, factor: number): EntityRecord {
  const lengths = getPart(entity.type).params.filter(({ unit }) => unit === 'm');
  const changes = lengths.map(({ key }) => [key, entity.params[key]! * factor]);
  return resizeEntity(entity, Object.fromEntries(changes));
}

/** Copias con identidad propia, pegadas al original por su lado +X, con sus mandos y las uniones entre ellas. */
export function duplicateEntities(
  entities: Entities,
  { connections, controls, programs }: Pick<WorldDocument, 'connections' | 'controls' | 'programs'>,
): Pick<WorldDocument, 'controls' | 'programs'> & {
  entities: EntityRecord[];
  connections: ConnectionRecord[];
} {
  const { min, max } = unionBounds(entities.map(entityBounds));
  const offset: Vec3 = [max[0] - min[0], 0, 0];
  const newId = new Map(entities.map((entity) => [entity.id, createId()]));
  const copyOf = <T>(items: Readonly<Record<string, T>>): Record<string, T> =>
    Object.fromEntries(
      Object.entries(items).flatMap(([id, value]) => {
        const copy = newId.get(id);
        return copy ? [[copy, value]] : [];
      }),
    );
  return {
    entities: moveEntities(entities, offset).map((e) => ({ ...e, id: newId.get(e.id)! })),
    controls: copyOf(controls),
    programs: copyOf(programs),
    connections: Object.values(connections).flatMap((link) => {
      const a = newId.get(link.a);
      const b = link.b === null ? null : newId.get(link.b);
      if (!a || b === undefined) return [];
      // Sin pieza `b`, su punto está en el mundo y se desplaza con la copia.
      const anchorB = b === null ? add(link.anchorB, offset) : link.anchorB;
      return [{ ...link, id: createId(), a, b, anchorB }];
    }),
  };
}
