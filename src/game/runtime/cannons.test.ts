import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHistory } from '@/editor/history';
import type { WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { fireCannons, placeTargets, readyCannons, useCannons } from '@/state/cannons';
import { useWorldStore } from '@/state/worldStore';
import { ENERGIES } from './Cannons';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let game: GameRuntime;
let stop = () => {};

beforeEach(async () => {
  const world: WorldDocument = {
    ...createStarterWorld(),
    ...{ entities: {}, connections: {}, controls: {}, programs: {}, running: [] },
  };
  useWorldStore.setState(createHistory(world));
  useCannons.setState({ targets: 0, custom: null });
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
function shoot(level: number, targets = 0) {
  useCannons.setState({ targets });
  game.cannons.energy = ENERGIES[level]!;
  fireCannons(game);
  for (let i = 0; i < 40 && game.cannons.isBusy; i++) run(0.5);
  const { rail, coil } = game.cannons.barrels;
  return { rail: rail.result!, coil: coil.result! };
}

describe('los cañones eléctricos', () => {
  it('al llegar hay tres dianas en cada calle, y no se repiten', () => {
    readyCannons(game);
    readyCannons(game);
    expect(Object.keys(useWorldStore.getState().world.entities)).toHaveLength(6);
  });

  it('con 20 kJ el raíl no llega a salir, y el de bobinas da en la primera chapa', () => {
    const { rail, coil } = shoot(0);
    expect(rail.end).toBe('no llega a salir');
    expect(coil.end).toMatch(/Acero de 3 mm/);
  });

  it('con 320 kJ el raíl atraviesa lo que a las bobinas las para', () => {
    const { rail, coil } = shoot(4);
    expect(rail.end).toMatch(/atraviesa Acero de 12 mm/);
    expect(coil.end).not.toMatch(/atraviesa Acero de 12 mm/);
    expect(rail.speed).toBeGreaterThan(coil.speed * 3);
  });

  it('carga a 60 kW: con el doble de energía tarda el doble', () => {
    placeTargets();
    game.cannons.energy = ENERGIES[1];
    fireCannons(game);
    run(0.5);
    expect(game.cannons.stored).toBeCloseTo(30e3, -3);
    expect(game.cannons.shots).toBe(0);
    run(0.3);
    expect(game.cannons.shots).toBe(1);
  });

  it('solo dispara el elegido', () => {
    game.cannons.which = 'rail';
    const { rail, coil } = shoot(3, 1);
    expect(rail.speed).toBeGreaterThan(800);
    expect(coil).toBeNull();
  });
});
