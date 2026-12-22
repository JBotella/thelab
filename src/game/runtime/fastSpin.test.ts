import { afterEach, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createConnection } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
let runtime: GameRuntime;
afterEach(() => runtime.dispose());

const RPM = 60 / (2 * Math.PI);
const put = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position } });

/** Un motor con una polea que mueve otra del doble de radio, tras `seconds` en marcha. */
async function spinBelt(speed: number, seconds: number) {
  const motor = put('motor.electric', [0, 0.2, 0], {
    anchored: true,
    params: { speed, torque: 5000 },
  });
  const small = put('mechanics.pulley', [0, 0.5, 0], { params: { radius: 0.1, height: 0.1 } });
  const big = put('mechanics.pulley', [0.9, 0.5, 0], { params: { radius: 0.2, height: 0.1 } });
  const axle = put('mechanics.axle', [0.9, 0.5, 0], {
    anchored: true,
    params: { radius: 0.03, height: 1 },
  });
  const pieces = [motor, small, big, axle];
  const links = [
    createConnection('hinge', small.id, motor.id),
    createConnection('hinge', big.id, axle.id),
    createConnection('belt', small.id, big.id),
  ];
  runtime = await GameRuntime.create(createWorkshop(), {
    ...createStarterWorld(),
    entities: Object.fromEntries(pieces.map((piece) => [piece.id, piece])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [],
    controls: {},
    programs: {},
  });
  runtime.setPhase('running');
  for (let i = 0; i < seconds * 60; i++) runtime.advance(1 / 60, IDLE);
  const [fast, slow] = [small, big].map(({ id }) => runtime.motionOf(id).spin * RPM);
  return [fast!, small.id, slow!] as const;
}

it.each([300, 3000, 10_000])('una correa transmite %i rpm con su relación', async (speed) => {
  const [fast, , slow] = await spinBelt(speed, 4);
  expect(fast).toBeGreaterThan(speed * 0.97);
  expect(fast).toBeLessThan(speed * 1.01);
  expect(fast / slow).toBeCloseTo(2, 1);
});

it('una pausa no pierde el giro de lo que va muy deprisa', async () => {
  const [before, small] = await spinBelt(3000, 2);
  expect(before).toBeGreaterThan(2500);
  runtime.setPhase('paused');
  runtime.advance(0.5, IDLE);
  runtime.setPhase('running');
  runtime.advance(1 / 60, IDLE);
  expect(runtime.motionOf(small).spin * RPM).toBeGreaterThan(2400);
});
