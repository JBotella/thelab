import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHistory } from '@/editor/history';
import type { WorldDocument } from '@/entities/types';
import { CATAPULT } from '@/game/level/catapult';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import {
  armCatapult,
  CARGOES,
  fireCatapult,
  readyCatapult,
  tuneCatapult,
  useCatapult,
} from '@/state/catapult';
import { useWorldStore } from '@/state/worldStore';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const USUAL = { weight: 4000, sling: 5, release: 45, cargo: 0, last: null, previous: null };
let game: GameRuntime;
let stop = () => {};

beforeEach(async () => {
  const world: WorldDocument = {
    ...createStarterWorld(),
    ...{ entities: {}, connections: {}, controls: {}, programs: {}, running: [] },
  };
  useWorldStore.setState(createHistory(world));
  useCatapult.setState({ ...USUAL, isDue: false });
  game = await GameRuntime.create(createWorkshop(), world);
  const unsubscribe = useWorldStore.subscribe((state) => game.sync(state.world));
  stop = () => {
    unsubscribe();
    game.dispose();
  };
});
afterEach(() => stop());

const run = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
};
function shoot(change: Partial<typeof USUAL> = {}) {
  useCatapult.setState({ ...USUAL, ...change });
  armCatapult(game);
  run(0.1);
  fireCatapult(game);
  for (let i = 0; i < 60 && !game.catapult.shot; i++) run(0.5);
  return game.catapult.shot!;
}
const pieces = () => Object.values(useWorldStore.getState().world.entities);

describe('catapulta', () => {
  it('al llegar ya hay una bola en la honda, y no pone otra', () => {
    readyCatapult(game);
    readyCatapult(game);
    expect(pieces()).toHaveLength(1);
    const [x, y, z] = pieces()[0]!.transform.position;
    const { load } = game.catapultPose!;
    expect([x, y, z]).toEqual([CATAPULT.x, load[1] + 0.2, CATAPULT.z + load[0]]);
  });

  it('la bola va dentro de la honda hasta que se suelta', () => {
    armCatapult(game);
    run(0.1);
    fireCatapult(game);
    let checked = 0;
    while (!game.catapultPose!.isReleased) {
      game.advance(1 / 60, STILL);
      const { load, isReleased } = game.catapultPose!;
      if (isReleased) break;
      const [, y, z] = game.poseOf(pieces()[0]!.id)!.position;
      expect(Math.hypot(y - load[1] - 0.2, z - CATAPULT.z - load[0])).toBeLessThan(0.05);
      checked++;
    }
    expect(checked).toBeGreaterThan(30);
  });

  it('lanza la bola y mide dónde cae', () => {
    const shot = shoot();
    expect(shot).not.toBeNull();
    // Cerca de lo que da la cuenta sin aire, y algo menos.
    expect(shot.distance).toBeGreaterThan(120);
    expect(shot.distance).toBeLessThan(215);
    expect(shot.height).toBeGreaterThan(35);
    expect(Math.abs(shot.at[0] - CATAPULT.x)).toBeLessThan(3);
  });

  it('con el doble de contrapeso llega mucho más lejos', () => {
    const usual = shoot().distance;
    expect(shoot({ weight: 8000 }).distance).toBeGreaterThan(usual * 1.4);
  });

  it('el corcho blanco sale más deprisa que la piedra, y cae antes', () => {
    const [stone, foam] = [shoot(), shoot({ cargo: 2 })];
    expect(foam.speed).toBeGreaterThan(stone.speed);
    expect(foam.distance).toBeLessThan(stone.distance * 0.8);
  });

  it('lanza al maniquí', () => {
    const shot = shoot({ cargo: 3, weight: 4000 });
    expect(shot.distance).toBeGreaterThan(40);
    expect(shot.height).toBeGreaterThan(12);
    // No sube más de lo que da la velocidad con la que sale.
    expect(shot.height).toBeLessThan(18 + (shot.speed * Math.SQRT1_2) ** 2 / (2 * 9.81));
  });

  it('al caer la carga, el brazo sigue balanceándose hasta pararse', () => {
    shoot({ cargo: 2 });
    const angle = () => game.catapultPose!.tip[0];
    const swing = () => {
      const before = angle();
      run(0.3);
      return Math.abs(angle() - before);
    };
    expect(swing()).toBeGreaterThan(0.05);
    run(36);
    expect(swing()).toBeLessThan(0.05);
    expect(game.catapult.hasFailed).toBe(false);
  });

  it('con poco contrapeso no puede, y no se queda esperando', () => {
    useCatapult.setState({ cargo: 3, weight: 500 });
    armCatapult(game);
    fireCatapult(game);
    run(12);
    expect(game.catapult.isBusy).toBe(false);
    tuneCatapult(game, 'weight', 1);
    expect(game.catapult.isArmed).toBe(true);
  });

  it('la repetición enseña el brazo donde estaba', () => {
    armCatapult(game);
    fireCatapult(game);
    run(1.1);
    const { tip } = game.catapultPose!;
    run(1);
    game.replay.open(1);
    expect(game.catapultPose!.tip[1]).toBeCloseTo(tip[1], 0);
    game.replay.close();
  });

  it('solo hay una carga, y cambiar algo la vuelve a armar', () => {
    shoot();
    armCatapult(game);
    tuneCatapult(game, 'cargo', 1);
    expect(pieces()).toHaveLength(1);
    expect(pieces()[0]!.name).toBe(CARGOES[1]!.name);
    expect(game.catapult.isArmed).toBe(true);
    tuneCatapult(game, 'sling', 1);
    expect(useCatapult.getState().sling).toBe(5.5);
  });
});
