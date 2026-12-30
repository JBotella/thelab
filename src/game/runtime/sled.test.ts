import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHistory } from '@/editor/history';
import { isSled, seatAt } from '@/editor/onRail';
import { getEntityMass } from '@/entities/mass';
import { RAIL, railEnd, RAILS, SLED_SIZE, SLED_START } from '@/entities/mechanics/sled';
import { createEntity } from '@/entities/registry';
import type { WorldDocument } from '@/entities/types';
import { createSled } from '@/experiments/sled';
import { ROAD, roadZones } from '@/game/level/road';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { addCopyOf, commitEntities, toggleRunning } from '@/state/editorActions';
import { setCarFinder } from '@/state/parking';
import { useRecordStore, followSled } from '@/state/recordStore';
import {
  bringBack,
  changeRockets,
  chasedBy,
  collectSled,
  endChase,
  launchSled,
  swapEngines,
} from '@/state/sled';
import { setRoom } from '@/state/solidRoom';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { EXHAUST } from '@/systems/engines/Rocket';
import { GameRuntime } from './GameRuntime';

const STILL: PlayerIntent = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const level = createWorkshop();
let game: GameRuntime;
let stop = () => {};

const now = () => useWorldStore.getState().world;
const sled = () => Object.values(now().entities).find(isSled)!;
const trial = () => game.sledOf(sled().id)!;
const place = () => game.poseOf(sled().id)!.position;
const run = (seconds: number, intent: Partial<PlayerIntent> = {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, { ...STILL, ...intent });
};
/** Hasta que se para, o se acaba el tiempo. */
const finish = () => {
  for (let i = 0; i < 180 && trial().state !== 'done'; i++) run(1);
};

async function start(simulation: Partial<WorldDocument['simulation']> = {}) {
  const starter = createStarterWorld();
  const world: WorldDocument = {
    ...starter,
    ...{ entities: {}, connections: {}, controls: {}, programs: {}, running: [] },
    simulation: { ...starter.simulation, ...simulation },
  };
  useWorldStore.setState(createHistory(world));
  game = await GameRuntime.create(level, world);
  const unsubscribe = useWorldStore.subscribe((state) => game.sync(state.world));
  setRoom((pieces) => game.pushOut(pieces));
  setCarFinder((id) => game.carPiecesOf(id));
  stop = () => {
    unsubscribe();
    setRoom(null);
    setCarFinder(null);
    game.dispose();
  };
  run(0.1);
}
beforeEach(() => start());
afterEach(() => stop());

it('las vías miden 2, 5 y 10 km, van aparte de la carretera, y las ruedas caen en los raíles', () => {
  expect(RAILS.map((rail) => rail.length)).toEqual([2000, 5000, 10_000]);
  expect(RAILS[0].x - ROAD.x).toBeGreaterThan(ROAD.width);
  // Por todas puede ir la cámara.
  expect(Math.max(...roadZones(0).map(({ max }) => max[2]))).toBeGreaterThan(railEnd(RAILS[2]));
});

describe('vagoneta', () => {
  it('el poste pone una, la lanza sola y se para antes del tope, sin salirse', () => {
    collectSled(game);
    expect(place()[2]).toBeCloseTo(SLED_START, 3);
    launchSled(game);
    run(1);
    expect(trial().pull).toBeGreaterThan(2);
    finish();
    const { state, top, left, splits, paces, time, burn, covered, curve, push, braking } = trial();
    expect(state).toBe('done');
    expect(top * 3.6).toBeGreaterThan(400);
    expect(left).toBeGreaterThan(3);
    expect(covered).toBeCloseTo(place()[2] - SLED_START, 0);
    expect(place()[0]).toBeCloseTo(RAILS[0].x, 4);
    expect(burn).toBeCloseTo((16 * EXHAUST) / 9000, 1);
    // Los tiempos van en orden y cuadran con la velocidad media de cada tramo.
    expect(paces.map(({ at }) => at).slice(0, 4)).toEqual([100, 200, 300, 400]);
    for (const [i, { time: at }] of paces.entries()) {
      expect(at).toBeGreaterThan(paces[i - 1]?.time ?? 0);
    }
    expect(splits.map(({ at }) => at)).toEqual([100, 400, 1000]);
    const [, from, to] = splits;
    const mean = 600 / (to!.time - from!.time);
    expect(mean).toBeLessThan(top);
    expect(mean).toBeGreaterThan(Math.min(from!.speed, to!.speed));
    expect(time).toBeGreaterThan(to!.time);
    expect(push).toBeGreaterThan(3);
    expect(braking).toBeGreaterThan(0.3);
    expect(curve.length).toBeGreaterThan(60);
  });

  it('sin aire corre lo que dice la ecuación del cohete', async () => {
    stop();
    await start({ air: 0 });
    collectSled(game);
    const full = Object.values(now().entities).reduce((sum, e) => sum + getEntityMass(e), 0) + 32;
    launchSled(game);
    run(5);
    const ideal = EXHAUST * Math.log(full / (full - 32));
    expect(trial().top / ideal).toBeCloseTo(1, 1);
  });

  it('se recoge con los cohetes llenos, y la segunda prueba sale igual', () => {
    collectSled(game);
    const { id } = sled();
    launchSled(game);
    finish();
    const first = trial().top;
    followSled('prueba', trial());
    expect(useRecordStore.getState().cars.prueba!.sled!.top).toBe(first);
    collectSled(game);
    expect(Object.values(now().entities)).toHaveLength(3);
    expect(sled().id).toBe(id);
    expect(place()[2]).toBeCloseTo(SLED_START, 3);
    launchSled(game);
    expect(trial().state).toBe('ready');
    finish();
    expect(trial().top).toBeCloseTo(first, 1);
  });

  it('montado, F una vez basta; con quien conduce corre menos, y vuelve con él', () => {
    collectSled(game);
    launchSled(game);
    finish();
    const alone = trial();
    collectSled(game);
    const { id } = sled();
    toggleRunning(id);
    expect(game.board(id)).toBe(true);
    run(0.5);
    expect(trial().state).toBe('ready');
    run(0.1, { rockets: true });
    run(3);
    expect(game.eye[2]).toBeGreaterThan(SLED_START + 100);
    finish();
    expect(trial().top).toBeLessThan(alone.top - 2);
    expect(trial().push).toBeLessThan(alone.push);
    collectSled(game);
    expect(game.driving).toBe(id);
    run(0.2);
    expect(place()[2]).toBeCloseTo(SLED_START, 1);
    expect(game.eye[2]).toBeLessThan(SLED_START + 3);
    expect(trial().state).toBe('ready');
  });

  it('los motores se apagan en la zona de frenado, y con el freno', () => {
    const rail = RAILS[2];
    collectSled(game, rail);
    const { id } = sled();
    const rocket = Object.values(now().entities).find(({ type }) => type === 'motor.rocket')!;
    toggleRunning(id);
    game.board(id);
    run(0.1, { rockets: true });
    run(3);
    expect(game.rocketOf(rocket.id)!.power).toBeGreaterThan(0.9);
    run(0.1, { jump: true });
    run(0.1);
    expect(game.rocketOf(rocket.id)!.power).toBe(0);
    // Se pueden volver a encender.
    run(0.1, { rockets: true });
    for (let i = 0; i < 60 && !trial().slowing; i++) run(0.5);
    run(0.2, { rockets: true });
    expect(trial().slowing).toBe(true);
    expect(game.rocketOf(rocket.id)!.power).toBe(0);
    expect(game.rocketOf(rocket.id)!.left).toBeGreaterThan(0);
    finish();
    expect(trial().left).toBeLessThan(20);
    expect(trial().left).toBeGreaterThan(3);
  });

  it('lanzada sin nadie se ve desde fuera, y desde ahí se trae de vuelta', () => {
    collectSled(game);
    launchSled(game);
    const eye = game.eye;
    expect(chasedBy(game)).toBe(sled().id);
    finish();
    game.eye.forEach((n, i) => expect(n).toBeCloseTo(eye[i]!, 1));
    bringBack(game);
    expect(chasedBy(game)).toBeNull();
    expect(place()[2]).toBeCloseTo(SLED_START, 2);
    toggleRunning(sled().id);
    game.board(sled().id);
    useSessionStore.setState({ chasing: sled().id });
    expect(chasedBy(game)).toBeNull();
    endChase();
  });

  it('se cambian los cohetes por reactores: tardan en empujar, gastan poco y sin aire no van', async () => {
    collectSled(game);
    swapEngines(game, RAILS[0]);
    const jets = () => Object.values(now().entities).filter(({ type }) => type === 'motor.jet');
    expect(jets()).toHaveLength(2);
    expect(useSessionStore.getState().notice).toContain('2 reactores');
    launchSled(game);
    run(0.3);
    const slow = trial().pull;
    run(3);
    expect(trial().pull).toBeGreaterThan(slow * 2);
    finish();
    expect(trial().top * 3.6).toBeGreaterThan(300);
    expect(trial().left).toBeGreaterThan(3);
    expect(game.rocketOf(jets()[0]!.id)!.left).toBeGreaterThan(0.5);
    collectSled(game);
    swapEngines(game, RAILS[0]);
    expect(jets()).toHaveLength(0);
    stop();
    await start({ air: 0 });
    collectSled(game);
    swapEngines(game, RAILS[0]);
    launchSled(game);
    run(5);
    expect(trial().speed).toBeLessThan(0.1);
  });

  it('se frena antes con el freno, y despacio se coloca donde se quiera', () => {
    collectSled(game);
    const { id } = sled();
    toggleRunning(id);
    game.board(id);
    run(6, { forward: 1 });
    expect(trial().speed).toBeCloseTo(3, 0);
    expect(trial().state).toBe('ready');
    run(1, { jump: true });
    expect(trial().speed).toBeCloseTo(0, 1);
    run(20, { forward: -1 });
    expect(place()[2]).toBeGreaterThan(RAIL.from);
  });

  it('soltada cerca de la vía, encaja con lo que lleva; lejos, no', () => {
    const at = { ...seatAt(SLED_SIZE, 500), position: [RAILS[0].x + 1.2, 0.9, 500] as const };
    const built = createSled({ position: at.position, rotation: [0, 0, 0, 1] }, 1);
    addCopyOf({ ...built, controls: {}, programs: {} });
    const seat = seatAt(SLED_SIZE, 500);
    expect(sled().transform.position).toEqual(seat.position);
    const rocket = Object.values(now().entities).find(({ type }) => type === 'motor.rocket')!;
    expect(rocket.transform.position[2]).toBeLessThan(500);
    expect(Math.abs(rocket.transform.position[0] - RAILS[0].x)).toBeLessThan(0.05);
    toggleRunning(sled().id);
    expect(trial().onRails).toBe(true);
    toggleRunning(sled().id);
    const away = { ...sled(), transform: { ...sled().transform, position: [30, 1, 500] as const } };
    commitEntities([away]);
    toggleRunning(sled().id);
    expect(trial().onRails).toBe(false);
    expect(game.launch(sled().id)).toBe(false);
  });

  it('con un empuje enorme pasa de 1440 km/h y la vía la para igual', () => {
    const motor = { height: 1.1, radius: 0.1, thrust: 1_000_000, propellant: 100 };
    const built = createSled(seatAt(SLED_SIZE, SLED_START), 2, motor);
    addCopyOf({ ...built, controls: {}, programs: {} });
    launchSled(game);
    for (let s = 0; s < 60 && trial().state !== 'done'; s++) run(1);
    expect(trial().top * 3.6).toBeGreaterThan(2000);
    expect(trial().state).toBe('done');
    expect(trial().left).toBeGreaterThan(0);
    expect(trial().onRails).toBe(true);
  });

  it.each([1, 2])('la vía %d pone la suya, que llega a la zona roja y para antes del tope', (i) => {
    const rail = RAILS[i]!;
    collectSled(game);
    collectSled(game, rail);
    const [near, far] = Object.values(now().entities).filter(isSled);
    launchSled(game, rail);
    const of = () => game.sledOf(far!.id)!;
    for (let s = 0; s < 180 && of().state !== 'done'; s++) run(1);
    expect(of().state).toBe('done');
    expect(of().left).toBeGreaterThan(3);
    expect(of().left).toBeLessThan(rail.braking);
    expect(game.poseOf(far!.id)!.position[0]).toBeCloseTo(rail.x, 3);
    expect(game.poseOf(near!.id)!.position[2]).toBeCloseTo(SLED_START, 2);
    collectSled(game, rail);
    expect(game.poseOf(far!.id)!.position[2]).toBeCloseTo(SLED_START, 2);
    expect(Object.values(now().entities)).toHaveLength(6);
  });

  it('los botones ponen y quitan cohetes, y con más corre más', () => {
    const rockets = () =>
      Object.values(now().entities).filter(({ type }) => type === 'motor.rocket');
    const topOf = () => {
      launchSled(game);
      finish();
      return trial().top;
    };
    collectSled(game);
    const two = topOf();
    changeRockets(game, RAILS[0], 1);
    expect(useSessionStore.getState().notice).toContain('No hay ninguna vagoneta en la salida');
    collectSled(game);
    for (let i = 0; i < 4; i++) changeRockets(game, RAILS[0], 1);
    expect(rockets()).toHaveLength(6);
    expect(topOf()).toBeGreaterThan(two * 1.3);
    collectSled(game);
    for (let i = 0; i < 9; i++) changeRockets(game, RAILS[0], 1);
    expect(rockets()).toHaveLength(10);
    expect(useSessionStore.getState().notice).toContain('No caben más');
    // Ninguno se mete en otro.
    const spots = rockets().map(({ transform: { position } }) => position);
    for (const [i, a] of spots.entries())
      for (const b of spots.slice(i + 1))
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(0.199);
    for (let i = 0; i < 11; i++) changeRockets(game, RAILS[0], -1);
    expect(rockets()).toHaveLength(0);
    expect(Object.keys(now().connections)).toHaveLength(0);
    changeRockets(game, RAILS[0], 1);
    expect(rockets()[0]!.params).toMatchObject(RAILS[0].rocket);
  });

  it('sin cohetes, F no empieza ninguna prueba', () => {
    const { sled: bare } = createSled(seatAt(SLED_SIZE, SLED_START), 0);
    addCopyOf({ entities: [bare], connections: [], controls: {}, programs: {} });
    toggleRunning(sled().id);
    game.board(sled().id);
    run(1, { rockets: true });
    expect(trial().state).toBe('ready');
    game.leaveVehicle();
    launchSled(game);
    expect(useSessionStore.getState().notice).toContain('No lleva cohetes');
    expect(trial().state).toBe('ready');
  });

  it('con dos en la vía, R trae la propia y no la otra', () => {
    for (const z of [160, 960]) {
      addCopyOf({ ...createSled(seatAt(SLED_SIZE, z), 1), controls: {}, programs: {} });
    }
    const [mine, other] = Object.values(now().entities).filter(isSled);
    toggleRunning(mine!.id);
    game.board(mine!.id);
    collectSled(game);
    expect(game.driving).toBe(mine!.id);
    expect(game.poseOf(mine!.id)!.position[2]).toBeCloseTo(SLED_START, 2);
    expect(game.poseOf(other!.id)!.position[2]).toBeCloseTo(960, 2);
  });

  it('fijada a su sitio, lo dice', () => {
    const built = createSled(seatAt(SLED_SIZE, SLED_START), 1);
    const entities = built.entities.map((piece) => ({ ...piece, anchored: true }));
    addCopyOf({ entities, connections: built.connections, controls: {}, programs: {} });
    launchSled(game);
    expect(useSessionStore.getState().notice).toContain('fijada a su sitio');
  });

  it('no aparta lo que haya en la salida, y dice por qué', () => {
    const seat = seatAt(SLED_SIZE, SLED_START);
    const block = createEntity('primitive.box', {
      transform: { ...seat, position: [RAILS[0].x, 0.9, SLED_START] },
    });
    addCopyOf({ entities: [block], connections: [], controls: {}, programs: {} });
    run(0.1);
    collectSled(game);
    expect(Object.values(now().entities)).toHaveLength(1);
    expect(useSessionStore.getState().notice).toContain('Hay algo en la salida');
    launchSled(game);
    expect(useSessionStore.getState().notice).toContain('No hay ninguna vagoneta');
  });
});
