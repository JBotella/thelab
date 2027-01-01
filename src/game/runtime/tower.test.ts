import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHistory } from '@/editor/history';
import type { WorldDocument } from '@/entities/types';
import { isInTube, LIFT_DOORS, LIFT_X, TOWER } from '@/game/level/dropTower';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { callLift, dropTower, loadTower, togglePump, TOWER_CARGOES, useTower } from '@/state/tower';
import { useWorldStore } from '@/state/worldStore';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let game: GameRuntime;
let stop = () => {};

async function begin(simulation: Partial<WorldDocument['simulation']> = {}) {
  const starter = createStarterWorld();
  const world: WorldDocument = {
    ...starter,
    ...{ entities: {}, connections: {}, controls: {}, programs: {}, running: [] },
    simulation: { ...starter.simulation, ...simulation },
  };
  useWorldStore.setState(createHistory(world));
  useTower.setState({ cargo: 0, falls: [], previous: [], isDue: false });
  game = await GameRuntime.create(createWorkshop(), world);
  const unsubscribe = useWorldStore.subscribe((state) => game.sync(state.world));
  stop = () => {
    unsubscribe();
    game.dispose();
  };
}
beforeEach(() => begin());
afterEach(() => stop());

const run = (seconds: number, intent: Partial<typeof STILL> = {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, { ...STILL, ...intent });
};
function drop(cargo: number, isEmpty: boolean) {
  useTower.setState({ cargo });
  if (isEmpty !== game.tower.isPumping) togglePump(game);
  run(15);
  loadTower(game);
  run(0.2);
  dropTower(game);
  for (let i = 0; i < 60 && game.tower.isBusy; i++) run(0.5);
  return game.tower.falls;
}
const nameOf = (id: string) => useWorldStore.getState().world.entities[id as never]!.name;

describe('torre de caída', () => {
  it('sin aire, la pluma y la bola llegan a la vez, y de ahí sale la gravedad', () => {
    const falls = drop(0, true);
    expect(falls).toHaveLength(2);
    for (const { lasts, gravity, air } of falls) {
      expect(lasts).toBeCloseTo(Math.sqrt(40 / 9.81), 2);
      expect(gravity).toBeCloseTo(9.81, 1);
      expect(air).toBeLessThan(1e-4);
    }
    expect(Math.abs(falls[0]!.lasts - falls[1]!.lasts)).toBeLessThan(0.002);
  });

  it('con aire, la pluma se queda muy atrás', () => {
    const falls = drop(0, false);
    expect(falls.map(({ id }) => nameOf(id))).toEqual(['Bola de acero', 'Pluma']);
    expect(falls[0]!.lasts).toBeLessThan(2.06);
    expect(falls[1]!.lasts).toBeGreaterThan(8);
  });

  it('el maniquí también, y cae dentro del tubo', () => {
    const [fall] = drop(
      TOWER_CARGOES.findIndex(({ name }) => name === 'Maniquí'),
      true,
    );
    expect(fall!.lasts).toBeCloseTo(2.02, 1);
    run(2);
    expect(isInTube(game.poseOf(fall!.id)!.position)).toBe(true);
  });

  it('en la Luna sale su gravedad', async () => {
    stop();
    await begin({ gravity: [0, -1.62, 0] } as never);
    expect(drop(0, true)[0]!.gravity).toBeCloseTo(1.62, 2);
  });

  it('el ascensor sube a lo alto y vuelve a bajar', () => {
    game.player.respawn(LIFT_DOORS.down);
    callLift(game, 'up');
    run(3);
    const [x, y] = game.player.position;
    expect(x).toBeCloseTo(LIFT_X, 2);
    expect(y).toBeGreaterThan(3);
    run(8);
    expect(game.player.position[1]).toBeCloseTo(TOWER.deck, 1);
    expect(game.player.position[0]).toBeCloseTo(LIFT_DOORS.up[0], 1);
    callLift(game, 'down');
    run(11);
    expect(game.player.position[1]).toBeCloseTo(0, 1);
  });

  it('sin la cabina no se puede caer por el hueco, y se la llama', () => {
    game.player.respawn(LIFT_DOORS.up);
    // Hacia −X, donde está el hueco.
    run(3, { forward: 1, yaw: Math.PI / 2 });
    expect(game.player.position[1]).toBeCloseTo(TOWER.deck, 1);
    callLift(game, 'down');
    expect(game.tower.isAboard).toBe(false);
    run(11);
    expect(game.tower.isLiftAt('up')).toBe(true);
  });
});
