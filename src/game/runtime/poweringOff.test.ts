import { afterEach, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createConnection } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
const RPM = 60 / (2 * Math.PI);
let runtime: GameRuntime;
let world: WorldDocument;
afterEach(() => runtime.dispose());

const put = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position } });
const run = (seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) runtime.advance(1 / 60, IDLE);
};
const spin = (piece: EntityRecord) => runtime.motionOf(piece.id).spin * RPM;
const update = (changes: Partial<WorldDocument>) =>
  runtime.sync((world = { ...world, ...changes }));

/** Dos motores separados, cada uno con su polea. */
async function startTwo(speed = 300) {
  const pieces = [0, 2].map((x) => ({
    motor: put('motor.electric', [x, 0.2, 0], { anchored: true, params: { speed } }),
    wheel: put('mechanics.pulley', [x, 0.5, 0], { params: { radius: 0.1, height: 0.1 } }),
  }));
  const links = pieces.map(({ motor, wheel }) => createConnection('hinge', wheel.id, motor.id));
  world = {
    ...createStarterWorld(),
    entities: Object.fromEntries(
      pieces.flatMap(({ motor, wheel }) => [
        [motor.id, motor],
        [wheel.id, wheel],
      ]),
    ),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [],
    controls: {},
    programs: {},
  };
  runtime = await GameRuntime.create(createWorkshop(), world);
  runtime.autoStart = false;
  return pieces as [(typeof pieces)[0], (typeof pieces)[0]];
}

it('iniciar no enciende los motores: cada uno espera a que lo pongan en marcha', async () => {
  const [one, other] = await startTwo();
  runtime.setPhase('running');
  run(1);
  expect(spin(one.wheel)).toBeLessThan(0.1);
  expect(runtime.jams).toHaveLength(0);
  update({ running: [one.motor.id] });
  run(1);
  expect(spin(one.wheel)).toBeGreaterThan(290);
  expect(runtime.outputSpin(one.motor.id) * RPM).toBeCloseTo(spin(one.wheel), 0);
  expect(spin(other.wheel)).toBeLessThan(0.1);
});

it('al apagarlo se frena poco a poco, también sin iniciar, y luego vuelve a su sitio', async () => {
  const [{ motor, wheel }] = await startTwo();
  update({ running: [motor.id] });
  run(1);
  update({ running: [] });
  run(0.5);
  const soon = spin(wheel);
  expect(soon).toBeGreaterThan(240);
  run(3);
  expect(spin(wheel)).toBeLessThan(soon * 0.8);
  expect(spin(wheel)).toBeGreaterThan(20);
  run(20);
  expect(runtime.isActive(wheel.id)).toBe(false);
  expect(runtime.poseOf(wheel.id)).toEqual(wheel.transform);
});

it('volver a encenderlo mientras frena sigue desde donde iba', async () => {
  const [{ motor, wheel }] = await startTwo();
  update({ running: [motor.id] });
  run(1);
  update({ running: [] });
  run(1);
  update({ running: [motor.id] });
  runtime.advance(1 / 60, IDLE);
  expect(spin(wheel)).toBeGreaterThan(200);
});

it('detener lo devuelve todo a su sitio, aunque algo siga girando', async () => {
  const [{ motor, wheel }] = await startTwo();
  runtime.setPhase('running');
  update({ running: [motor.id] });
  run(1);
  update({ running: [] });
  run(0.2);
  runtime.setPhase('stopped');
  expect(runtime.isActive(wheel.id)).toBe(false);
});
