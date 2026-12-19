import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
const NOMINAL = 2 * Math.PI;
let runtime: GameRuntime;
let world: WorldDocument;
afterEach(() => runtime?.dispose());

const part = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { anchored: true, ...options, transform: { position } });
const cord = (a: EntityRecord, from: string, b: EntityRecord, to: string): ConnectionRecord => ({
  ...createConnection('cord', a.id, b.id, { terminals: [from, to] }),
  params: { section: 200 },
});

/** Motor en el suelo con una rueda en su eje. */
function motorWithWheel(x: number, params = {}) {
  const motor = part('motor.electric', [x, 0.2, 0], { params });
  const top = { target: motor, point: [x, 0.4, 0] as Vec3, normal: [0, 1, 0] as Vec3 };
  const wheel = placePart(createEntity('mechanics.wheel'), top, { yaw: 0, grid: null }, []);
  return { motor, wheel: wheel.entity, joint: wheel.connection! };
}

async function start(
  entities: EntityRecord[],
  connections: ConnectionRecord[],
  controls: Record<string, number> = {},
) {
  world = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((e) => [e.id, e])),
    connections: Object.fromEntries(connections.map((c) => [c.id, c])),
    controls,
    running: entities.map(({ id }) => id),
  };
  runtime = await GameRuntime.create(createWorkshop(), world);
}
function run(seconds: number) {
  for (let i = 0; i < Math.round(seconds * 60); i++) runtime.advance(1 / 60, IDLE);
}
const turn = (id: string, value: number) => {
  world = { ...world, controls: { ...world.controls, [id]: value } };
  runtime.sync(world);
};
const spin = (entity: EntityRecord) => runtime.motionOf(entity.id).spin;

describe('motores en un circuito', () => {
  it('el interruptor arranca y suelta el motor sin rehacer la máquina', async () => {
    const battery = part('electric.battery', [3, 0.175, 0]);
    const toggle = part('electric.switch', [3, 0.06, 1]);
    const { motor, wheel, joint } = motorWithWheel(0);
    const wire = (a: EntityRecord, from: string, b: EntityRecord, to: string) =>
      createConnection('wire', a.id, b.id, { terminals: [from, to] });
    await start(
      [battery, toggle, motor, wheel],
      [
        joint,
        wire(battery, '+', toggle, 'a'),
        wire(toggle, 'b', motor, '+'),
        wire(motor, '-', battery, '-'),
      ],
    );
    run(1);
    expect(spin(wheel)).toBeLessThan(0.05);
    turn(toggle.id, 1);
    run(3);
    expect(spin(wheel)).toBeGreaterThan(NOMINAL * 0.9);
    expect(spin(wheel)).toBeLessThan(NOMINAL * 1.02);
    const position = runtime.poseOf(wheel.id)!.rotation;
    turn(toggle.id, 0);
    // Sigue donde estaba y gira por inercia: nada ha vuelto a empezar.
    expect(runtime.poseOf(wheel.id)!.rotation).toEqual(position);
    run(0.2);
    expect(spin(wheel)).toBeGreaterThan(NOMINAL * 0.7);
  });

  it('enchufe, transformador y motor: la velocidad sigue al regulador', async () => {
    const outlet = part('electric.outlet', [3, 0.015, 0]);
    const transformer = part('electric.transformer', [3, 0.16, 1], { params: { power: 5000 } });
    const { motor, wheel, joint } = motorWithWheel(0);
    await start(
      [outlet, transformer, motor, wheel],
      [joint, cord(outlet, '+', transformer, 'in+'), cord(transformer, 'out+', motor, '+')],
      { [transformer.id]: 12 },
    );
    run(3);
    expect(spin(wheel) / NOMINAL).toBeCloseTo(1, 1);
    turn(transformer.id, 24);
    run(3);
    expect(spin(wheel) / NOMINAL).toBeCloseTo(2, 1);
    expect(runtime.readingOf(transformer.id)!.input!.voltage).toBeCloseTo(230, 0);
  });

  it('un motor sin cables sigue con su propia alimentación', async () => {
    const { motor, wheel, joint } = motorWithWheel(0);
    await start([motor, wheel], [joint]);
    run(2);
    expect(spin(wheel)).toBeCloseTo(NOMINAL, 1);
    expect(runtime.readingOf(motor.id)).toBeNull();
  });

  it('un motor que mueve a otro por una correa lo convierte en generador', async () => {
    const drive = motorWithWheel(0);
    const generator = motorWithWheel(2);
    const bulb = part('electric.bulb', [2, 0.2, 2]);
    const pulley = (motor: EntityRecord) =>
      placePart(
        createEntity('mechanics.pulley'),
        { target: motor, point: motor.transform.position, normal: [0, 1, 0] },
        { yaw: 0, grid: null },
        [],
      );
    const [a, b] = [pulley(drive.motor), pulley(generator.motor)];
    await start(
      [drive.motor, generator.motor, a.entity, b.entity, bulb],
      [
        a.connection!,
        b.connection!,
        createConnection('belt', a.entity.id, b.entity.id),
        cord(generator.motor, '+', bulb, 'a'),
      ],
    );
    run(3);
    const { voltage, current } = runtime.readingOf(bulb.id)!;
    expect(voltage).toBeGreaterThan(10);
    expect(voltage * current).toBeGreaterThan(14);
    expect(runtime.readingOf(generator.motor.id)!.current).toBeLessThan(0);
  });

  it('es estable con un cable tan fino que apenas llega corriente', async () => {
    const battery = part('electric.battery', [3, 0.175, 0]);
    const { motor, wheel, joint } = motorWithWheel(0);
    const thin = { ...cord(battery, '+', motor, '+'), params: { section: 0.05 } };
    await start([battery, motor, wheel], [joint, thin]);
    let last = 0;
    for (let i = 0; i < 300; i++) {
      run(1 / 60);
      // Acelera poco a poco, sin sacudidas.
      expect(spin(wheel)).toBeGreaterThan(last - 0.02);
      expect(spin(wheel)).toBeLessThan(NOMINAL * 1.02);
      last = spin(wheel);
    }
    expect(last).toBeGreaterThan(0.1);
  });
});
