import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHistory } from '@/editor/history';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { CRASH } from '@/game/level/crashTrack';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { bringCar, crashCar, changeCrashSpeed, launchCrash, useCrash } from '@/state/crash';
import { setCarFinder } from '@/state/parking';
import { useWorldStore } from '@/state/worldStore';
import { headInjury, lengthOf, peakOf, type CrashRecord } from '@/systems/ballistics/injury';
import { GameRuntime } from './GameRuntime';
import { isDummy } from './Dummies';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let game: GameRuntime;
let stop = () => {};

beforeEach(async () => {
  const world: WorldDocument = {
    ...createStarterWorld(),
    ...{ entities: {}, connections: {}, controls: {}, programs: {}, running: [] },
  };
  useWorldStore.setState(createHistory(world));
  useCrash.setState({ speed: 50, last: null, previous: null, car: null, isDue: false });
  game = await GameRuntime.create(createWorkshop(), world);
  // Como en el juego: un coche parado se queda donde está.
  setCarFinder((id) => game.carPiecesOf(id));
  const unsubscribe = useWorldStore.subscribe((state) => game.sync(state.world));
  stop = () => {
    unsubscribe();
    setCarFinder(null);
    game.dispose();
  };
});
afterEach(() => stop());

const run = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
};
const pieces = () => Object.values(useWorldStore.getState().world.entities);
const dummy = () => pieces().find(isDummy)!;
/** Lanza el coche y espera a que acabe. */
function crash(prepare: (car: EntityRecord) => void = () => {}): CrashRecord {
  bringCar(game);
  run(0.5);
  prepare(crashCar()!);
  launchCrash(game);
  for (let i = 0; i < 60 && !game.crashOf(dummy().id); i++) run(0.5);
  run(1);
  return game.crashOf(dummy().id)!;
}

describe('pista de choques', () => {
  it('pone un coche con su maniquí, y lo estrella a la velocidad elegida', () => {
    bringCar(game);
    expect(pieces()).toHaveLength(2);
    expect(crashCar()!.transform.position[2]).toBeCloseTo(CRASH.start);
    const record = crash();
    expect(record.speed * 3.6).toBeGreaterThan(45);
    expect(record.speed * 3.6).toBeLessThan(52);
    expect(game.poseOf(crashCar()!.id)!.position[2]).toBeGreaterThan(CRASH.wall - 6);
    expect(Math.abs(game.poseOf(crashCar()!.id)!.position[0] - CRASH.x)).toBeLessThan(1);
    // Antes del golpe no nota casi nada.
    expect(record.samples[0]![1]).toBeLessThan(6);
    expect(peakOf(record.samples, 1)).toBeGreaterThan(20);
    // Al recogerlo, vuelve a la salida entero.
    bringCar(game);
    run(0.2);
    expect(pieces()).toHaveLength(2);
    expect(game.poseOf(crashCar()!.id)!.position[2]).toBeCloseTo(CRASH.start, 1);
    expect(game.lumpsOf(dummy().id)[0]?.limbs ?? null).toBeNull();
  });

  it('CHOCAR otra vez lo devuelve a la salida y lo lanza de nuevo, sin poner otro coche', () => {
    const first = crash();
    launchCrash(game);
    expect(useCrash.getState().isDue).toBe(true);
    run(0.2);
    expect(game.poseOf(crashCar()!.id)!.position[2]).toBeCloseTo(CRASH.start, 1);
    launchCrash(game);
    run(12);
    expect(pieces()).toHaveLength(2);
    expect(game.crashOf(dummy().id)!.id).toBeGreaterThan(first.id);
  });

  it('al doble de velocidad, mucho más del doble de daño', () => {
    const found: Record<number, CrashRecord> = {};
    for (const speed of [30, 60]) {
      while (useCrash.getState().speed !== speed)
        changeCrashSpeed(speed > useCrash.getState().speed ? 1 : -1);
      found[speed] = crash();
    }
    expect(headInjury(found[60]!.samples)).toBeGreaterThan(headInjury(found[30]!.samples) * 2.5);
  });

  it('va a la velocidad que se pide, y la cadera lo nota antes que la cabeza', () => {
    for (const speed of [20, 100]) {
      useCrash.setState({ speed });
      const { speed: real, samples } = crash();
      expect((real * 3.6) / speed).toBeGreaterThan(0.93);
      expect((real * 3.6) / speed).toBeLessThan(1.05);
      expect(lengthOf(samples)).toBeLessThan(120);
      const when = (column: 1 | 3) =>
        samples.find((one) => one[column] === peakOf(samples, column))![0];
      expect(when(1)).toBeGreaterThan(when(3));
    }
  });
});
