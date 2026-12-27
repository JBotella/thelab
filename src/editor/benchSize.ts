import { centerOf, unionBounds, type Bounds } from '@/core/geometry';
import { add, IDENTITY, scale, subtract, ZERO, type Vec3 } from '@/core/math';
import { benchScaleOf, MODEL_SCALE } from '@/entities/benchScale';
import { isLineKind } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { fragmentOf, moveFragment, scaleFragment, withFragment } from './fragment';
import { withEntities } from './history';
import { entityBounds } from './transform';

/** Lo que puede haber cambiado de tamaño una pieza y seguir contando como salida a 1:5. */
const TOLERANCE = 1.35;
/** m que puede haber entre dos piezas apoyadas, y los que pueden meterse una en otra. */
const CONTACT = 0.012;
const OVERLAP = 0.002;

/** Cuánto hay que agrandar una pieza que salió a escala 1:5 en una mesa; 1 si ya está bien. */
export function growthOf(entity: EntityRecord): number {
  const wanted = benchScaleOf([entity]) / MODEL_SCALE;
  if (wanted === 1) return 1;
  const ratios = getPart(entity.type).params.flatMap(({ key, unit, default: normal }) =>
    unit === 'm' && normal > 0 ? [entity.params[key]! / normal / MODEL_SCALE] : [],
  );
  const isOld = ratios.every((ratio) => ratio > 1 / TOLERANCE && ratio < TOLERANCE);
  return ratios.length > 0 && isOld ? wanted : 1;
}

/** Piezas unidas entre sí; un cable o un tubo no las une, porque se estira. */
function groupsOf(world: WorldDocument, pieces: readonly EntityRecord[]): EntityRecord[][] {
  const groupOf = new Map(pieces.map((piece) => [piece.id, [piece]]));
  for (const { kind, a, b, route = [] } of Object.values(world.connections)) {
    if (isLineKind(kind) || b === null) continue;
    for (const other of [b, ...route]) {
      const [one, two] = [groupOf.get(a), groupOf.get(other)];
      if (!one || !two || one === two) continue;
      one.push(...two);
      for (const { id } of two) groupOf.set(id, one);
    }
  }
  return [...new Set(groupOf.values())];
}

interface Group {
  readonly ids: readonly EntityId[];
  readonly bounds: Bounds;
  /** Punto de su base que no se mueve al agrandarlo. */
  readonly base: Vec3;
  readonly growth: number;
}

const isWithin = ({ min, max }: Bounds, [x, y, z]: Vec3) =>
  x > min[0] && x < max[0] && z > min[2] && z < max[2] && y > min[1] && y < max[1] + CONTACT;

const collide = (a: Bounds, b: Bounds) =>
  a.min.every((n, i) => n < b.max[i as 0] - OVERLAP && b.min[i as 0] < a.max[i as 0] - OVERLAP);

/** Le da a cada grupo su tamaño. Lo que tiene encima o dentro va con él. */
function grown(world: WorldDocument, groups: readonly Group[], kept: ReadonlySet<Group>) {
  const factors = new Map<EntityId, number>();
  const shifts = new Map<Group, Vec3>();
  let next = world;
  // De abajo arriba: antes de colocar algo, ya se sabe dónde queda lo que lo sostiene.
  const upwards = groups.toSorted((a, b) => a.base[1] - b.base[1]);
  for (const group of upwards) {
    const holder = upwards.findLast(
      (other) => other.base[1] < group.base[1] - 0.001 && isWithin(other.bounds, group.base),
    );
    let shift = holder ? shifts.get(holder)! : ZERO;
    if (holder && !kept.has(holder)) {
      const offset = subtract(group.base, holder.base);
      shift = add(shift, scale(offset, holder.growth - 1));
    }
    shifts.set(group, shift);
    const growth = kept.has(group) ? 1 : group.growth;
    if (growth === 1 && shift === ZERO) continue;
    const away = { position: scale(group.base, -1), rotation: IDENTITY };
    const back = { position: add(group.base, shift), rotation: IDENTITY };
    const scaled = scaleFragment(moveFragment(fragmentOf(world, group.ids), away), growth);
    next = withFragment(next, moveFragment(scaled.fragment, back));
    for (const id of group.ids) factors.set(id, scaled.factor);
  }
  // Una lente mayor con el mismo foco: así no hay que mover la pantalla.
  const lenses = [...factors.keys()].flatMap((id) => {
    const { focal } = world.entities[id]!.params;
    const entity = next.entities[id]!;
    return focal === undefined ? [] : [{ ...entity, params: { ...entity.params, focal } }];
  });
  next = withEntities(next, lenses);
  const connections = Object.entries(next.connections).map(([id, link]) => {
    // Los de dentro de un grupo ya han cambiado con él.
    if (!isLineKind(link.kind) || world.connections[id] !== link) return [id, link] as const;
    const anchorA = scale(link.anchorA, factors.get(link.a) ?? 1);
    const anchorB = scale(link.anchorB, (link.b !== null && factors.get(link.b)) || 1);
    return [id, { ...link, anchorA, anchorB }] as const;
  });
  return { ...next, connections: Object.fromEntries(connections) };
}

/**
 * Pone a su tamaño de verdad lo que sigue a escala 1:5 en las mesas. Lo que no cabe donde está se
 * queda como estaba, y se devuelve en `cramped`.
 */
export function toRealSize(
  world: WorldDocument,
  isOnBench: (entity: EntityRecord) => boolean,
  fits: (pieces: readonly EntityRecord[]) => boolean = () => true,
): { world: WorldDocument; resized: number; cramped: readonly EntityRecord[] } {
  const pieces = Object.values(world.entities).filter(isOnBench);
  const groups = groupsOf(world, pieces).map((members): Group => {
    const bounds = unionBounds(members.map(entityBounds));
    // Desde su eje: el centro de la caja de un prisma no es el suyo, y la luz lo cruzaría por otro sitio.
    const [x, , z] = members.length === 1 ? members[0]!.transform.position : centerOf(bounds);
    // Unido a algo que no cambia, como un motor, dejaría de encajar.
    const growth = Math.min(...members.map(growthOf));
    return { ids: members.map(({ id }) => id), bounds, base: [x, bounds.min[1], z], growth };
  });
  const growing = groups.filter(({ growth }) => growth > 1);
  const kept = new Set<Group>();
  for (;;) {
    const next = grown(world, groups, kept);
    const inside = (group: Group) => group.ids.map((id) => next.entities[id]!);
    const boxes = new Map(
      groups.map((group) => [group, unionBounds(inside(group).map(entityBounds))]),
    );
    const isStuck = (group: Group) =>
      !fits(inside(group)) ||
      groups.some(
        (other) =>
          other !== group &&
          collide(boxes.get(group)!, boxes.get(other)!) &&
          !collide(group.bounds, other.bounds),
      );
    const stuck = growing.findLast((group) => !kept.has(group) && isStuck(group));
    if (!stuck) {
      const cramped = [...kept].flatMap(({ ids }) => ids.map((id) => world.entities[id]!));
      const done = growing.filter((group) => !kept.has(group));
      return { world: next, cramped, resized: done.reduce((sum, { ids }) => sum + ids.length, 0) };
    }
    kept.add(stuck);
  }
}
