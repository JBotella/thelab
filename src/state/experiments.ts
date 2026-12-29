import { createId } from '@/core/id';
import { IDENTITY } from '@/core/math';
import { moveFragment, withFragment, type Fragment } from '@/editor/fragment';
import * as history from '@/editor/history';
import type { WorldDocument } from '@/entities/types';
import { buildExperiment, findExperiment, topOf, themedTables } from '@/game/level/experiments';
import type { Bench } from '@/experiments/Bench';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

/** Reconoce lo que ha puesto el cartel de una mesa: lo del jugador no se toca nunca. */
const markOf = (table: string) => `mesa-${table}-`;

function marked({ fragment, running }: Bench, table: string): Fragment & { running: string[] } {
  const names = new Map(fragment.entities.map(({ id }) => [id, markOf(table) + createId()]));
  const rename = (id: string) => names.get(id)!;
  return {
    entities: fragment.entities.map((entity) => ({ ...entity, id: rename(entity.id) })),
    connections: fragment.connections.map((link) => ({
      ...link,
      a: rename(link.a),
      b: link.b === null ? null : rename(link.b),
    })),
    controls: Object.fromEntries(
      Object.entries(fragment.controls).map(([id, value]) => [rename(id), value]),
    ),
    programs: {},
    running: running.map(rename),
  };
}

function cleared(world: WorldDocument, table: string): WorldDocument {
  const old = Object.keys(world.entities).filter((id) => id.startsWith(markOf(table)));
  const { running } = world;
  return history.withoutEntities(
    { ...world, running: running.filter((id) => !old.includes(id)) },
    old,
  );
}

/** Monta en su mesa un experimento, en lugar del que hubiera; null: solo la recoge. */
export function showExperiment(runtime: GameRuntime, tableId: string, id: string | null): void {
  const say = (notice: string) => useSessionStore.setState({ notice });
  const { world } = useWorldStore.getState();
  const empty = cleared(world, tableId);
  if (id === null) {
    if (empty.entities === world.entities) return say('No hay ningún experimento en la mesa.');
    useWorldStore.setState((state) => history.commit(state, empty));
    return say('Mesa recogida.');
  }
  const { experiment } = findExperiment(id)!;
  const table = themedTables.find((one) => one.id === tableId)!;
  const { running, ...fragment } = marked(buildExperiment(experiment), tableId);
  const placed = moveFragment(fragment, {
    position: [table.x, topOf(table), table.z],
    rotation: IDENTITY,
  });
  // Lo que hay puesto por el jugador no se aparta solo.
  const isInTheWay = (other: string | null) =>
    other !== null && empty.entities[other] !== undefined;
  if (isInTheWay(runtime.overlapOf(placed.entities, placed.connections)?.id ?? null)) {
    return say('Hay cosas tuyas en la mesa: apártalas antes.');
  }
  useWorldStore.setState((state) =>
    history.commit(state, {
      ...withFragment(empty, placed),
      running: [...empty.running, ...running],
    }),
  );
  say(`${experiment.name}. ${experiment.note}`);
}
