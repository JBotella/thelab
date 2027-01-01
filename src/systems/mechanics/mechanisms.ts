import { getPart } from '@/entities/registry';
import { linkedPieces, type ConnectionRecord } from '@/entities/connections';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { tablesOf } from '@/systems/astronomy/Orrery';
import { isBuoyant } from '@/systems/gases/Balloon';
import { groupIds } from './assemblies';
import { engaged, rotorOf } from './transmission';

/** Piezas que dependen unas de otras: por uniones, por engranar o en una mesa de órbitas. Se enciende y apaga entera. */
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
  for (const [astro, table] of tablesOf(Object.values(entities))) pairs.push([table.id, astro]);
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

const SOURCES = ['battery', 'supply', 'alternator', 'solar', 'turbine'];
const WATERWORKS = ['tank', 'main', 'pump'];
/** Uniones que dejan moverse lo que unen: un péndulo no lleva motor, pero hace algo al soltarlo. */
const MOVING_JOINTS = ['hinge', 'slider', 'ball', 'spring'];

/** Un globo que sube solo. */
function isFloating({ type, params }: Pick<EntityRecord, 'type' | 'params'>): boolean {
  const balloon = getPart(type).balloon?.(params);
  return balloon !== undefined && isBuoyant(balloon);
}

/** Solo lo mueven sus globos: no se enciende, se suelta. */
export const onlyFloats = ({ entities }: MechanismPlan): boolean =>
  entities.some(isFloating) && entities.every((piece) => isFloating(piece) || !isMachine(piece));

/** Cómo se llama ponerlo en marcha, o pararlo. */
export function runVerb(plan: MechanismPlan): string {
  if (!canRun(plan))
    return plan.entities.some(({ type }) => type === 'ballistics.dummy')
      ? 'Recoger el maniquí: entero y en su sitio'
      : 'Dejar como al principio';
  if (onlyFloats(plan)) return plan.live ? 'Recoger el globo' : 'Soltar el globo';
  return plan.live ? 'Parar mecanismo' : 'Poner en marcha';
}

/** Funciona por sí sola: un motor, una fuente de corriente, agua que corre o una llave que gotea. */
export function isMachine({ type, params }: EntityRecord): boolean {
  const part = getPart(type);
  const chemical = part.chemical?.(params);
  return (
    part.drive !== undefined ||
    part.engine !== undefined ||
    part.rocket !== undefined ||
    part.propeller !== undefined ||
    part.vehicle !== undefined ||
    part.trolley !== undefined ||
    part.servo !== undefined ||
    part.orrery !== undefined ||
    part.runs === true ||
    SOURCES.includes(part.electrical?.(params).model.kind ?? '') ||
    isFloating({ type, params }) ||
    WATERWORKS.includes(part.hydraulic?.(params).model.kind ?? '') ||
    (chemical?.kind === 'vessel' && chemical.outlet !== undefined)
  );
}

/**
 * Se puede poner en marcha: lleva alguna máquina, o algo que se mueve en una unión. Una caja, una
 * viga o un vaso no: el vaso se usa, vertiendo en él o calentándolo.
 */
export const canRun = ({ entities, connections }: MechanismPlan): boolean =>
  entities.some(isMachine) || connections.some(({ kind }) => MOVING_JOINTS.includes(kind));

/** Recipiente que se coge con la mano, sin llave. */
export function isGlass({ type, params }: EntityRecord): boolean {
  const model = getPart(type).chemical?.(params);
  return model?.kind === 'vessel' && !model.outlet;
}

/** El mecanismo del que forma parte una pieza. */
export const mechanismOf = (id: EntityId, world: WorldDocument): MechanismPlan | undefined =>
  planMechanisms(world).find(({ entities }) => entities.some((entity) => entity.id === id));
