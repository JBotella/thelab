import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { distance, type Transform } from '@/core/math';
import { createHistory } from '@/editor/history';
import type { WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { bringCar, crashCar, launchCrash, useCrash } from '@/state/crash';
import { setCarFinder } from '@/state/parking';
import { useWorldStore } from '@/state/worldStore';
import { GameRuntime } from './GameRuntime';
import { isDummy } from './Dummies';
import { REPLAY_KEEPS, Track } from './Replay';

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
describe('repetición', () => {
  it('interpola entre dos momentos, y lo quieto sigue quieto hasta que se mueve', () => {
    const track = new Track<number>();
    track.push(0, 1);
    track.push(2, 5);
    expect(track.at(1, 0.1)).toEqual({ now: 1, next: 5, share: 0 });
    expect(track.at(1.95, 0.1)!.share).toBeCloseTo(0.5);
    expect(track.at(3, 0.1)).toEqual({ now: 5, next: 5, share: 0 });
    // Al olvidar lo viejo, queda lo que valía entonces.
    track.trim(1.5);
    expect(track.at(1.6, 0.1)!.now).toBe(1);
  });

  it('vuelve a pasar un choque, sin tocar el laboratorio, y lo deja como estaba', () => {
    useCrash.setState({ speed: 60 });
    const seen: { at: number; car: Transform; head: Transform }[] = [];
    const { replay } = game;
    const look = () => {
      const [main] = game.lumpsOf(dummy().id).filter((lump) => lump.main);
      return {
        car: game.poseOf(crashCar()!.id)!,
        head: game.lumpPose(main!, dummy(), 0),
      };
    };
    bringCar(game);
    run(0.1);
    launchCrash(game);
    let time = 0;
    for (let i = 0; i < 60 * 8; i++) {
      game.advance(1 / 60, STILL);
      time += 1 / 60;
      seen.push({ at: time, ...look() });
    }
    const after = look();
    replay.open(8);
    replay.isPlaying = false;
    const start = replay.at;
    expect(game.lumpsOf(dummy().id)).toHaveLength(1);
    // Donde estaba en cada momento, también doblado.
    for (const { at, car, head } of seen.filter((_, i) => i % 20 === 19)) {
      replay.seek(start + at - replay.at);
      // La física de antes no se mueve.
      game.advance(1 / 60, STILL);
      const now = look();
      expect(distance(now.car.position, car.position)).toBeLessThan(0.35);
      expect(distance(now.head.position, head.position)).toBeLessThan(0.45);
    }
    // El airbag no salta hasta que choca.
    replay.seek(-REPLAY_KEEPS);
    expect(replay.at).toBe(0);
    expect(game.bagOf({ ...dummy(), params: { ...dummy().params, airbag: 1 } })).toBeNull();
    // A cámara lenta tarda más.
    replay.isPlaying = true;
    replay.speed = 0.1;
    replay.advance(1);
    expect(replay.at).toBeCloseTo(0.1, 5);
    replay.close();
    const last = look();
    expect(last.car).toEqual(after.car);
    expect(last.head).toEqual(after.head);
  });
});
