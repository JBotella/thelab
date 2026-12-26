import { getPart } from '@/entities/registry';
import { linkedPieces, type ConnectionRecord } from '@/entities/connections';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { groupIds } from './assemblies';
import { engaged, rotorOf } from './transmission';

/** Piezas que dependen unas de otras: por uniones o por engranar. Se enciende y apaga entera. */
export interface MechanismPlan {
  readonly entities: readonly EntityRecord[];
  readonly connections: readonly ConnectionRecord[];
  /** Funciona aunque la simulación general esté detenida. */
  readonly live: boolean;
}

const plans = new WeakMap<WorldDocument, MechanismPlan[]>();

/** El documento es inmutable, así que el resultado se recuerda. */
export function planMechanisms(world: WorldDocument): MechanismPlan[] {
  let plan = plans.get(world);
  if (!plan) {
    plan = computePlans(world);
    plans.set(world, plan);
  }
  return plan;
}

function computePlans({ entities, connections, running }: WorldDocument): MechanismPlan[] {
  const links = Object.values(connections);
  const gears = Object.values(entities).filter((entity) =>
    ['gear', 'bevel'].includes(rotorOf(entity)?.kind ?? ''),
  );
  const pairs = [
    ...links.flatMap((link) =>
      linkedPieces(link)
        .slice(1)
        .map((other) => [link.a, other] as const),
    ),
    ...gears.flatMap((a, i) =>
      gears.slice(i + 1).flatMap((b) => (engaged(a, b) ? [[a.id, b.id] as const] : [])),
    ),
  ];
  const groups = groupIds(Object.keys(entities), pairs);
  const groupOf = new Map<EntityId, number>();
  groups.forEach((ids, index) => ids.forEach((id) => groupOf.set(id, index)));

  const linksOf = groups.map((): ConnectionRecord[] => []);
  for (const link of links) linksOf[groupOf.get(link.a)!]!.push(link);
  const live = new Set(running.map((id) => groupOf.get(id)));
  return groups.map((ids, index) => ({
    entities: ids.map((id) => entities[id]!),
    connections: linksOf[index]!,
    live: live.has(index),
  }));
}

/** Hay algo que lo haga funcionar: un motor, una fuente de corriente, agua o reactivos. */
export const hasPower = ({ entities }: MechanismPlan) =>
  entities.some(({ type, params }) => {
    const { drive, engine, rocket, electrical, hydraulic, chemical } = getPart(type);
    return (
      drive ||
      engine ||
      rocket ||
      ['battery', 'supply'].includes(electrical?.(params).model.kind ?? '') ||
      ['tank', 'main', 'pump'].includes(hydraulic?.(params).model.kind ?? '') ||
      chemical?.(params).kind === 'vessel'
    );
  });

/** El mecanismo del que forma parte una pieza. */
export const mechanismOf = (id: EntityId, world: WorldDocument): MechanismPlan | undefined =>
  planMechanisms(world).find(({ entities }) => entities.some((entity) => entity.id === id));
