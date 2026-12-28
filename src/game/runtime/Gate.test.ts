import { afterEach, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createEntity } from '@/entities/registry';
import type { WorldDocument } from '@/entities/types';
import { YARD } from '@/game/level/dimensions';
import { GATE, ROAD } from '@/game/level/road';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { CAR_HEIGHT, createPetrolCar } from '@/lessons/car';
import { GameRuntime } from './GameRuntime';

const IDLE: PlayerIntent = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
const OUT = { forward: 1, sprint: true, yaw: Math.PI };
const level = createWorkshop();
let runtime: GameRuntime;
afterEach(() => runtime.dispose());

async function start(position: Vec3, changes: Partial<WorldDocument> = {}) {
  runtime = await GameRuntime.create(
    { ...level, spawn: { ...level.spawn, position } },
    { ...createStarterWorld(), entities: {}, connections: {}, ...changes },
  );
}
const run = (seconds: number, intent: Partial<PlayerIntent> = {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++)
    runtime.advance(1 / 60, { ...IDLE, ...intent });
};

it('mide 10 m; cerrada no deja salir y, abierta a mano, sí', async () => {
  expect(GATE.width).toBe(10);
  await start([GATE.x, 0.05, YARD.to - 4]);
  run(3, OUT);
  expect(runtime.player.position[2]).toBeLessThan(YARD.to);
  runtime.gate.setOpen(true);
  run(5);
  expect(runtime.gate.slideAt(1)).toBeCloseTo(GATE.width);
  run(4, OUT);
  expect(runtime.player.position[2]).toBeGreaterThan(YARD.to + 8);
  expect(runtime.player.position[1]).toBeCloseTo(0, 1);
  // A mano, se queda abierta.
  run(6);
  expect(runtime.gate.open).toBe(true);
  runtime.gate.setOpen(false);
  run(5);
  expect(runtime.gate.slideAt(1)).toBe(0);
});

it('no se cierra sobre algo: vuelve a abrirse', async () => {
  const piece = createEntity('primitive.box', { transform: { position: [GATE.x, 0.5, GATE.z] } });
  await start([4, 0.05, 6], { entities: { [piece.id]: piece } });
  runtime.gate.setOpen(true);
  run(5);
  runtime.gate.setOpen(false);
  run(6);
  expect(runtime.gate.open).toBe(true);
  expect(runtime.gate.takeObstructed()).toBe(true);
});

it('se reconoce al mirarla, y también sus mandos', async () => {
  await start([4, 0.05, 6]);
  run(0.1);
  expect(runtime.pick([GATE.x, 1.2, 30], [0, 0, 1])).toMatchObject({ onGate: true, target: null });
  const [x, y] = GATE.controls[0]!.position;
  expect(runtime.pick([x, y, 33], [0, 0, 1])?.onGate).toBe(true);
});

it('se abre sola al llegar un coche, se cierra detrás, y por la carretera se corre de verdad', async () => {
  const { entities, connections, car } = createPetrolCar(
    { position: [GATE.x, CAR_HEIGHT, 8], rotation: quatFromEuler(0, Math.PI, 0) },
    { params: { torque: 2000 } },
  );
  await start([4, 0.05, 6], {
    entities: Object.fromEntries(entities.map((e) => [e.id, e])),
    connections: Object.fromEntries(connections.map((c) => [c.id, c])),
    running: [car.id],
    controls: {},
  });
  runtime.board(car.id);
  const place = () => runtime.poseOf(car.id)!.position;
  const speed = () => runtime.vehicleOf(car.id)!.speed;
  // Se acerca despacio, como quien espera a que se abra.
  for (let i = 0; i < 1200 && place()[2] < 28; i++) run(1 / 60, { forward: speed() < 4 ? 1 : 0 });
  expect(place()[2], 'algo corta el paso hacia la puerta').toBeGreaterThanOrEqual(28);
  expect(runtime.gate.open).toBe(true);
  for (let i = 0; i < 600 && place()[2] < YARD.to + 25; i++) {
    run(1 / 60, { forward: speed() < 4 ? 1 : 0 });
  }
  expect(place()[2]).toBeGreaterThan(YARD.to + 24);
  run(16, { forward: 1 });
  expect(runtime.gate.slideAt(1)).toBe(0);
  expect(speed() * 3.6).toBeGreaterThan(90);
  expect(Math.abs(place()[0] - ROAD.x)).toBeLessThan(ROAD.width);
  expect(place()[1]).toBeCloseTo(CAR_HEIGHT, 0);
});

it('fuera hay suelo por todas partes, también lejos', async () => {
  const far: Vec3 = [600, 0.6, 1500];
  const piece = createEntity('primitive.box', { transform: { position: far } });
  await start([4, 0.05, 6], { entities: { [piece.id]: piece } });
  runtime.setPhase('running');
  run(3);
  expect(runtime.poseOf(piece.id)!.position[1]).toBeCloseTo(0.44, 1);
});
