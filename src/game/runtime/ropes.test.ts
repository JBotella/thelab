import { afterEach, describe, expect, it } from 'vitest';
import { add, distance, quatFromEuler, rotate, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createSampleCrane } from '@/game/level/sampleCrane';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { onSupports } from './supports.testing';
import { GameRuntime } from './GameRuntime';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
const G = 9.81;
/** El eje Y de la pieza, en horizontal hacia +Z. */
const SIDEWAYS = quatFromEuler(Math.PI / 2, 0, 0);
let runtime: GameRuntime;
afterEach(() => runtime?.dispose());

const world = (entities: EntityRecord[], connections: ConnectionRecord[]): WorldDocument =>
  onSupports({
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((e) => [e.id, e])),
    connections: Object.fromEntries(connections.map((c) => [c.id, c])),
  });

async function start(entities: EntityRecord[], connections: ConnectionRecord[]) {
  runtime = await GameRuntime.create(createWorkshop(), world(entities, connections));
  runtime.setPhase('running');
}
const run = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) runtime.advance(1 / 60, IDLE);
};
const part = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position, ...options.transform } });
const height = (entity: EntityRecord) => runtime.poseOf(entity.id)!.position[1];
/** Cubo de acero de 20 cm: 62,8 kg. */
const load = (position: Vec3) =>
  part('primitive.box', position, {
    materialId: 'steel',
    params: { width: 0.2, height: 0.2, depth: 0.2 },
  });

describe('cuerdas', () => {
  it('una carga colgada se queda quieta y la cuerda aguanta su peso', async () => {
    const box = load([0, 2, 0]);
    const rope = createConnection('rope', box.id, null, {
      anchorA: [0, 0.1, 0],
      anchorB: [0, 3.5, 0],
    });
    await start([box], [rope]);
    run(2);
    expect(height(box)).toBeCloseTo(2, 1);
    const weight = getEntityMass(box) * G;
    expect(runtime.ropeReading(rope)!.tension).toBeGreaterThan(weight * 0.9);
    expect(runtime.ropeReading(rope)!.tension).toBeLessThan(weight * 1.1);
  });

  it('un péndulo no estira la cuerda al oscilar', async () => {
    const box = load([0, 2, 0]);
    const rope = createConnection('rope', box.id, null, {
      anchorA: [0, 0.1, 0],
      anchorB: [0.6, 2.1, 0],
    });
    await start([box], [rope]);
    for (let i = 0; i < 6; i++) {
      run(0.5);
      const { position, rotation } = runtime.poseOf(box.id)!;
      const top = add(position, rotate(rotation, [0, 0.1, 0]));
      expect(distance(top, [0.6, 2.1, 0])).toBeCloseTo(0.6, 1);
    }
    expect(height(box)).toBeLessThan(1.9);
  });

  it('un polipasto de dos tramos reparte el peso entre los dos', async () => {
    const top = part('primitive.box', [-0.3, 3.5, 0], {
      anchored: true,
      params: { width: 0.1, height: 0.1, depth: 0.1 },
    });
    const pulley = part('mechanics.pulley', [0, 1.5, 0], {
      materialId: 'steel',
      params: { radius: 0.3 / 0.85, height: 0.1 },
      transform: { rotation: SIDEWAYS },
    });
    const box = load([0, 1, 0]);
    const weld = createConnection('weld', box.id, pulley.id);
    const rope = createConnection('rope', top.id, null, {
      anchorA: [0, -0.05, 0],
      anchorB: [0.3, 3.5, 0],
      route: [pulley.id],
    });
    await start([top, pulley, box], [weld, rope]);
    run(2);
    expect(height(box)).toBeCloseTo(1, 1);
    const weight = (getEntityMass(box) + getEntityMass(pulley)) * G;
    expect(runtime.ropeReading(rope)!.tension / (weight / 2)).toBeCloseTo(1, 1);
  });

  it('una polea en su eje lleva el tirón al bloque que la sostiene', async () => {
    const top = part('primitive.box', [-0.3, 3.5, 0], {
      anchored: true,
      params: { width: 0.1, height: 0.1, depth: 0.1 },
    });
    // Bloque con un eje que lo atraviesa y la polea montada en el eje, que gira libre.
    const block = load([0, 1, 0]);
    const axle = part('mechanics.axle', [0, 1.5, 0], {
      params: { radius: 0.02, height: 0.3 },
      transform: { rotation: SIDEWAYS },
    });
    const pulley = part('mechanics.pulley', [0, 1.5, 0], {
      params: { radius: 0.3 / 0.85, height: 0.1 },
      transform: { rotation: SIDEWAYS },
    });
    const holder = createConnection('weld', axle.id, block.id);
    const spin = createConnection('hinge', pulley.id, axle.id);
    const rope = createConnection('rope', top.id, null, {
      anchorA: [0, -0.05, 0],
      anchorB: [0.3, 3.5, 0],
      route: [pulley.id],
    });
    await start([top, block, axle, pulley], [holder, spin, rope]);
    run(2);
    expect(height(block)).toBeCloseTo(1, 1);
    const weight = [block, axle, pulley].reduce((sum, e) => sum + getEntityMass(e), 0) * G;
    expect(runtime.ropeReading(rope)!.tension / (weight / 2)).toBeCloseTo(1, 1);
  });

  it('un brazo con bisagra al suelo se queda levantado si lo sujeta una cuerda', async () => {
    // Brazo de 2 m que sale en horizontal de una bisagra, atado por la punta a lo alto.
    const arm = part('primitive.box', [1, 1, 0], {
      params: { width: 2, height: 0.1, depth: 0.1 },
    });
    const hinge = createConnection('hinge', arm.id, null, {
      anchorA: [-1, 0, 0],
      axis: [0, 0, 1],
    });
    const rope = createConnection('rope', arm.id, null, {
      anchorA: [1, 0.05, 0],
      anchorB: [0, 3, 0],
    });
    await start([arm], [hinge, rope]);
    run(2);
    expect(height(arm)).toBeCloseTo(1, 1);
    // Momentos respecto a la bisagra: m·g·1 m = T·(brazo de palanca de la cuerda).
    const lever = (2 * 1.95) / Math.hypot(2, 1.95);
    const tension = (getEntityMass(arm) * G * 1) / lever;
    expect(runtime.ropeReading(rope)!.tension / tension).toBeCloseTo(1, 1);
  });

  it('un tambor en un motor enrolla la cuerda y sube la carga', async () => {
    const drive = part('motor.electric', [0, 2.5, 0], {
      anchored: true,
      params: { speed: 60, torque: 1000 },
      transform: { rotation: SIDEWAYS },
    });
    const drum = part('mechanics.drum', [0, 2.5, 0.35], {
      params: { radius: 0.1, height: 0.3 },
      transform: { rotation: SIDEWAYS },
    });
    const box = load([0.1, 1, 0.35]);
    const hinge = createConnection('hinge', drum.id, drive.id);
    const rope = createConnection('rope', drum.id, box.id, { anchorB: [0, 0.1, 0] });
    await start([drive, drum, box], [hinge, rope]);
    run(0.5);
    const before = height(box);
    run(1);
    // 60 rpm con 0,1 m de radio: 2π · 0,1 = 0,63 m por segundo.
    expect(height(box) - before).toBeCloseTo(0.63, 1);
    expect(runtime.ropeReading(rope)!.paidOut).toBeLessThan(-0.6);
  });

  it('se rompe si tiran de ella más de lo que aguanta', async () => {
    const box = load([0, 2, 0]);
    const rope = createConnection('rope', box.id, null, {
      anchorA: [0, 0.1, 0],
      anchorB: [0, 3.5, 0],
    });
    const weak = { ...rope, params: { ...rope.params, strength: 300 } };
    await start([box], [weak]);
    run(1);
    expect(runtime.ropeReading(weak)!.broken).toBe(true);
    expect(height(box)).toBeLessThan(1);
  });

  it('un gancho cerrado agarra lo que toca y lo suelta al abrirlo', async () => {
    const drive = part('motor.electric', [0, 2.5, 0], {
      anchored: true,
      params: { speed: 30, torque: 2000 },
      transform: { rotation: SIDEWAYS },
    });
    const drum = part('mechanics.drum', [0, 2.5, 0.35], {
      params: { radius: 0.1, height: 0.3 },
      transform: { rotation: SIDEWAYS },
    });
    const hook = part('mechanics.hook', [0.1, 1.1, 0.35], { params: { size: 0.3 } });
    // Apoyada en la mesa. El fondo del gancho se mete unos milímetros en ella: se tocan desde el principio.
    const box = part('primitive.box', [0.16, 0.9, 0.35], {
      materialId: 'wood',
      params: { width: 0.4, height: 0.2, depth: 0.4 },
    });
    const table = part('primitive.box', [0.16, 0.4, 0.35], {
      anchored: true,
      params: { width: 1, height: 0.8, depth: 1 },
    });
    const hinge = createConnection('hinge', drum.id, drive.id);
    const rope = createConnection('rope', drum.id, hook.id, { anchorB: [0, 0.14, 0] });
    const entities = [drive, drum, hook, box, table];
    await start(entities, [hinge, rope]);
    const before = height(box);
    run(1);
    expect(height(box) - before).toBeGreaterThan(0.2);

    // Abierto, la suelta: cae sobre la mesa, o sobre el gancho, que se queda debajo.
    runtime.sync({ ...world(entities, [hinge, rope]), controls: { [hook.id]: 0 } });
    run(1.5);
    expect(height(box)).toBeLessThan(1.05);
  });

  it('si se cambia el montaje con algo agarrado, soltarlo no toca las uniones nuevas', async () => {
    const crane = createSampleCrane([0, 0, 0]);
    await start(crane.entities, crane.connections);
    run(1);
    const drive = part('motor.electric', [0, 0.2, 0], { anchored: true });
    const wheel = part('mechanics.pulley', [0, 0.6, 0]);
    // Cada una de estas uniones ocupa uno de los sitios que deja libres la grúa.
    const hinge = createConnection('hinge', wheel.id, drive.id);
    const battery = part('electric.battery', [2, 0.2, 0], { anchored: true });
    const wires = [
      createConnection('wire', battery.id, drive.id, { terminals: ['+', '+'] }),
      createConnection('wire', drive.id, battery.id, { terminals: ['-', '-'] }),
    ];
    runtime.sync(world([drive, wheel, battery], [hinge, ...wires]));
    run(2);
    expect(runtime.outputSpin(drive.id)).toBeGreaterThan(5);
  });

  it('la grúa del patio levanta la caja', async () => {
    const { entities, connections } = createSampleCrane([0, 0, 0]);
    await start(entities, connections);
    const crate = entities.find(({ name }) => name === 'Caja')!;
    run(3);
    // 10 rpm con un tambor de 0,1 m: algo más de 0,1 m por segundo.
    expect(height(crate) - 0.2).toBeGreaterThan(0.25);
    expect(runtime.jams).toEqual([]);
  });
});
