import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { distance } from '@/core/math';
import { createHistory } from '@/editor/history';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { CRASH } from '@/game/level/crashTrack';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import {
  bringCar,
  changeCrashSpeed,
  changeNose,
  changeProtection,
  crashCar,
  describeProtection,
  launchCrash,
  useCrash,
} from '@/state/crash';
import { setCarFinder } from '@/state/parking';
import { useWorldStore } from '@/state/worldStore';
import { headInjury, lengthOf, peakOf, type CrashRecord } from '@/systems/ballistics/injury';
import { GameRuntime } from './GameRuntime';
import { worstOf } from './Dents';
import { isDummy } from './Dummies';
import { createEntity } from '@/entities/registry';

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
/** Con el morro rígido, el golpe llega entero: lo que se compara es lo demás. */
function stiffen(): void {
  while (crashCar()!.params.crumple !== 2) changeNose(game);
}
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
    expect(peakOf(record.samples, 3)).toBeGreaterThan(10);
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

  it('sin cinturón la cabeza da contra el coche; con él, o con airbag, sale mucho mejor', () => {
    useCrash.setState({ speed: 60 });
    const wear = (belt: number, airbag: number) => {
      bringCar(game);
      run(0.2);
      const change = (kind: 'belt' | 'airbag', value: number) => {
        while (dummy().params[kind] !== value) changeProtection(game, kind);
      };
      stiffen();
      change('belt', belt);
      change('airbag', airbag);
      return headInjury(crash().samples);
    };
    const [loose, lap, three, bag] = [wear(2, 0), wear(0, 0), wear(1, 0), wear(1, 1)];
    expect(loose).toBeGreaterThan(1000);
    expect(lap).toBeLessThan(loose / 2);
    expect(three).toBeLessThan(lap);
    expect(bag).toBeLessThan(lap);
    expect(describeProtection(dummy())).toBe('Cinturón de tres puntos + airbag');
    expect(game.bagOf(dummy())).toBeGreaterThan(0);
  });

  it('sin cinturón sale del asiento; con él, vuelve', () => {
    useCrash.setState({ speed: 50 });
    const away = (belt: number) => {
      bringCar(game);
      while (dummy().params.belt !== belt) changeProtection(game, 'belt');
      crash();
      run(2);
      const [main] = game.lumpsOf(dummy().id).filter((lump) => lump.main);
      const [hips, seat] = [game.lumpPose(main!, dummy(), 2), game.poseOf(dummy().id)!];
      return distance(hips.position, seat.position);
    };
    expect(away(1)).toBeLessThan(0.25);
    expect(away(2)).toBeGreaterThan(0.5);
  });

  it('un morro largo se aplasta y se come parte del golpe; el rígido lo pasa entero', () => {
    useCrash.setState({ speed: 60 });
    const hit = (nose: number) => {
      bringCar(game);
      const change = (kind: 'belt' | 'airbag') => {
        while (dummy().params[kind] !== 1) changeProtection(game, kind);
      };
      change('belt');
      change('airbag');
      while (crashCar()!.params.crumple !== nose) changeNose(game);
      const { samples } = crash();
      const { id } = crashCar()!;
      const { mass } = game['mechanismOf'].get(id)!.bodyOf(id)!;
      return { samples, mass, dented: game.dentOf(id) };
    };
    const [long, rigid] = [hit(1), hit(2)];
    expect(rigid.dented).toBeNull();
    expect(worstOf(long.dented)).toBeGreaterThan(0.3);
    expect(headInjury(long.samples)).toBeLessThan(headInjury(rigid.samples) * 0.75);
    expect(peakOf(long.samples, 2)).toBeLessThan(peakOf(rigid.samples, 2));
    // Al recogerlo, está como nuevo.
    while (crashCar()!.params.crumple !== 1) changeNose(game);
    run(0.2);
    expect(game.dentOf(crashCar()!.id)).toBeNull();
  });

  it('despacio no se abolla, y contra algo ligero tampoco', () => {
    bringCar(game);
    useCrash.setState({ speed: 20 });
    launchCrash(game);
    run(0.6);
    const { id } = crashCar()!;
    const { position } = game.poseOf(id)!;
    const box = createEntity('primitive.box', {
      materialId: 'foam',
      transform: { position: [CRASH.x, 0.5, position[2] + 6], rotation: [0, 0, 0, 1] },
    });
    useWorldStore.setState((state) => ({
      world: {
        ...state.world,
        entities: { ...state.world.entities, [box.id]: box },
        running: [...state.world.running, box.id],
      },
    }));
    run(3.5);
    expect(game.poseOf(box.id)!.position[2]).toBeGreaterThan(position[2] + 6.5);
    expect(worstOf(game.dentOf(id))).toBe(0);
  });

  it('va a la velocidad que se pide, y la cadera lo nota antes que la cabeza', () => {
    bringCar(game);
    stiffen();
    for (const speed of [20, 100]) {
      useCrash.setState({ speed });
      const { speed: real, samples } = crash();
      expect((real * 3.6) / speed).toBeGreaterThan(0.93);
      expect((real * 3.6) / speed).toBeLessThan(1.05);
      expect(lengthOf(samples)).toBeLessThan(260);
      const when = (column: 1 | 3) =>
        samples.find((one) => one[column] === peakOf(samples, column))![0];
      // Despacio, van tan a la vez que caen en el mismo paso.
      expect(when(1)).toBeGreaterThanOrEqual(when(3));
      if (speed === 100) expect(when(1)).toBeGreaterThan(when(3));
    }
  });
});
