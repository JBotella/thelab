import { afterEach, describe, expect, it } from 'vitest';
import { StickControls } from '@/game/input/StickControls';
import { quatFromEuler, rotate, type Vec3 } from '@/core/math';
import { CABIN_HEIGHT, createJetPlane, createPlane } from '@/experiments/aircraft';
import { createStarterWorld } from '@/game/level/starterWorld';
import { ROAD } from '@/game/level/road';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { GameRuntime } from './GameRuntime';

const STILL: PlayerIntent = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const runtimes: GameRuntime[] = [];
afterEach(() => runtimes.splice(0).forEach((runtime) => runtime.dispose()));

async function plane({ z = 60, isJet = false } = {}) {
  const seat = {
    position: [ROAD.x, CABIN_HEIGHT, z] as Vec3,
    rotation: quatFromEuler(0, Math.PI, 0),
  };
  const { cabin, entities, connections } = isJet ? createJetPlane(seat) : createPlane(seat);
  const world = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((piece) => [piece.id, piece])),
    connections: Object.fromEntries(connections.map((link) => [link.id, link])),
    running: [cabin.id],
    controls: {},
    programs: {},
  };
  const game = await GameRuntime.create(createWorkshop(), world);
  runtimes.push(game);
  const run = (seconds: number, intent: Partial<PlayerIntent> = {}, each = () => {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.advance(1 / 60, { ...STILL, ...intent });
      each();
    }
  };
  const axis = (local: Vec3) => rotate(game.poseOf(cabin.id)!.rotation, local);
  return { game, cabin, run, axis, reading: () => game.vehicleOf(cabin.id)! };
}

/** Vuela con la palanca: `x` y `y`, donde se sujeta; sin ellas, suelta. */
async function pilot(isJet: boolean) {
  const flight = await plane({ isJet });
  const { game, cabin } = flight;
  game.board(cabin.id);
  flight.run(0.1);
  const lever = new StickControls();
  const fly = (
    seconds: number,
    { x = 0, y = 0, forward = 0, rudder = 0 } = {},
    each = () => {},
  ) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      if (x || y) [lever.x, lever.y] = [x, y];
      game.advance(1 / 60, lever.step(1 / 60, { ...STILL, forward }, game.flown!, rudder));
      each();
    }
  };
  const bank = () => -flight.axis([1, 0, 0])[1];
  return { ...flight, lever, fly, bank };
}

describe.each([true, false])('con palanca, como en un simulador (a reacción: %s)', (isJet) => {
  it('despega, y la palanca sube, baja y alabea; suelta, se queda como está', async () => {
    const { game, lever, fly, bank, reading } = await pilot(isJet);
    fly(2, { forward: 1 });
    fly(isJet ? 10 : 16);
    expect(reading().grounded).toBe(0);
    // La avioneta no tiene motor para una cuesta mayor.
    fly(isJet ? 0.5 : 0.4, { y: isJet ? 0.5 : 0.25 });
    fly(isJet ? 6 : 9);
    const { pitch } = game.flown!.course;
    expect(pitch).toBeGreaterThan(0.06);
    fly(2);
    expect(game.flown!.course.pitch).toBeCloseTo(pitch, 1);
    fly(isJet ? 0.5 : 0.8, { y: -0.5 });
    fly(1.5);
    expect(game.flown!.course.pitch).toBeLessThan(pitch - 0.08);
    // Deja de bajar, que la avioneta va a poca altura.
    for (let i = 0; i < 40 && game.flown!.course.pitch < 0.03; i++) fly(0.1, { y: 0.2 });
    fly(1);
    // Alabea a cada lado, y gira hacia él.
    for (const side of [1, -1]) {
      const before = game.flown!.course.yaw;
      fly(0.7, { x: side * 0.6 });
      fly(1.5);
      const leans = bank();
      expect(leans * side).toBeGreaterThan(0.3);
      fly(1);
      expect(bank()).toBeCloseTo(leans, 1);
      const turned = game.flown!.course.yaw - before;
      expect(Math.sin(turned) * side).toBeLessThan(-0.05);
      for (let i = 0; i < 40 && Math.abs(bank()) > 0.05; i++)
        fly(0.1, { x: bank() > 0 ? -0.2 : 0.2 });
      lever.x = 0;
      fly(1);
      expect(Math.abs(bank())).toBeLessThan(0.1);
    }
  });

  it('el timón mueve el morro sin alabear apenas', async () => {
    const { game, fly, bank } = await pilot(isJet);
    fly(2, { forward: 1 });
    fly(isJet ? 12 : 18);
    const before = game.flown!.course.yaw;
    fly(4, { rudder: 1 });
    expect(Math.sin(game.flown!.course.yaw - before)).toBeLessThan(-0.03);
    expect(Math.abs(bank())).toBeLessThan(0.25);
  });
});

it('el avión a reacción puede dar una vuelta de campana y seguir volando', async () => {
  const { fly, bank, axis, reading } = await pilot(true);
  fly(2, { forward: 1 });
  fly(10);
  fly(0.6, { y: 0.6 });
  fly(6);
  let lowest = 1;
  fly(4.2, { x: 1 }, () => {
    lowest = Math.min(lowest, axis([0, 1, 0])[1]);
  });
  expect(lowest).toBeLessThan(-0.9);
  for (let i = 0; i < 60 && (Math.abs(bank()) > 0.08 || axis([0, 1, 0])[1] < 0); i++)
    fly(0.1, { x: bank() > 0 ? -0.4 : 0.4 });
  fly(3);
  expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.8);
  expect(reading().flight!.altitude).toBeGreaterThan(20);
});
