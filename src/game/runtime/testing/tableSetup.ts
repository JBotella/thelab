import { IDENTITY } from '@/core/math';
import { moveFragment, withFragment } from '@/editor/fragment';
import type { WorldDocument } from '@/entities/types';
import { buildExperiment, findExperiment, originOf } from '@/game/level/experiments';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from '../GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
export const level = createWorkshop();

let runtime: GameRuntime | null = null;
export function tearDown(): void {
  runtime?.dispose();
  runtime = null;
}

/** Monta un experimento en su mesa, solo él en el laboratorio. */
export async function setUp(id: string) {
  const { table, experiment } = findExperiment(id)!;
  const { fragment, running } = buildExperiment(experiment);
  const empty: WorldDocument = {
    ...createStarterWorld(),
    ...{ entities: {}, connections: {}, controls: {}, programs: {} },
    running,
  };
  const position = originOf(table);
  const world = withFragment(empty, moveFragment(fragment, { position, rotation: IDENTITY }));
  const game = (runtime = await GameRuntime.create(level, world));
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
  };
  const named = (name: string) =>
    Object.values(world.entities).find((entity) => entity.name === name)!;
  const read = (name: string, key: string) =>
    game.gaugeOf(named(name).id)!.quantities.find((one) => one.key === key)!.value;
  return { game, world, run, named, read };
}
