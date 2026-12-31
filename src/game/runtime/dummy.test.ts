import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { AMMO } from '@/entities/ballistics/data';
import { placePart } from '@/editor/mounting';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { extinguisherOf } from '@/systems/thermal/extinguisher';
import { torchOf } from '@/systems/thermal/furnace';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let runtime: GameRuntime | null = null;
const stop = () => {
  runtime?.dispose();
  runtime = null;
};
afterEach(stop);

/** De pie en medio de la nave, con los pies en el suelo. */
const dummyAt = (at: Vec3 = [0, 0.875, 0], options: EntityOptions = {}) =>
  createEntity('ballistics.dummy', { transform: { position: at }, ...options });
/** A la altura del pecho, y disparando hacia −X. */
const gunAt = (ammo: number, y = 1.3, z = 0) =>
  createEntity('ballistics.gun', {
    anchored: true,
    params: { ammo },
    transform: { position: [2, y - 0.05, z], rotation: quatFromEuler(0, Math.PI, 0) },
  });
const named = (name: string) => AMMO.findIndex((one) => one.name === name);

async function play(
  entities: EntityRecord[],
  links: ConnectionRecord[] = [],
  running = entities.map(({ id }) => id),
) {
  let world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running,
    controls: {},
    programs: {},
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      const stirred = game.takeStirred();
      if (stirred.length > 0) {
        world = { ...world, running: [...world.running, ...stirred] };
        game.sync(world);
      }
      each?.();
      game.advance(1 / 60, STILL);
    }
  };
  const press = (piece: EntityRecord) => {
    game.press(piece.id);
    run(0.1);
    game.press(null);
    run(1.5);
  };
  const read = (piece: EntityRecord, key: string) =>
    game.gaugeOf(piece.id)!.quantities.find((one) => one.key === key)!.value!;
  const status = (piece: EntityRecord) => game.gaugeOf(piece.id)!.status!;
  return { game, run, press, read, status };
}

describe('el maniquí de gel', () => {
  it('pesa como una persona, y se tiene de pie', async () => {
    const dummy = dummyAt();
    expect(getEntityMass(dummy)).toBeGreaterThan(60);
    expect(getEntityMass(dummy)).toBeLessThan(80);
    const { game, run, status } = await play([dummy]);
    run(4);
    expect(game.poseOf(dummy.id)!.position[1]).toBeGreaterThan(0.86);
    expect(status(dummy)).toBe('Entero');
  });

  it('sin tocar, sigue en pie aunque nada esté en marcha', async () => {
    const [dummy, gun] = [dummyAt(), gunAt(named('9 mm Parabellum'))];
    const { read, run, press } = await play([dummy, gun], [], [gun.id]);
    run(0.2);
    press(gun);
    expect(read(dummy, 'shots')).toBe(1);
  });

  it('una bala lenta lo atraviesa por el pecho y no lo tira; una bola de goma rebota', async () => {
    const [dummy, gun] = [dummyAt(), gunAt(named('9 mm Parabellum'))];
    const { game, read, run, press, status } = await play([dummy, gun]);
    run(0.2);
    press(gun);
    expect(read(dummy, 'depth')).toBeGreaterThan(300);
    expect(read(dummy, 'absorbed')).toBeGreaterThan(300);
    expect(game.lumpsOf(dummy.id)[0]!.gel.tracks.length).toBeGreaterThan(3);
    expect(status(dummy)).toBe('Agujereado');
    expect(game.poseOf(dummy.id)!.position[1]).toBeGreaterThan(0.85);
    stop();
    const [other, soft] = [dummyAt(), gunAt(0)];
    const second = await play([other, soft]);
    second.run(0.2);
    second.press(soft);
    expect(second.game.gaugeOf(soft.id)!.status).toContain('rebota');
    expect(second.game.lumpsOf(other.id)[0]!.gel.tracks).toHaveLength(0);
  });

  it('una .50 en el brazo se lo arranca', async () => {
    // Está girado: el brazo le queda delante, y el tronco, detrás.
    const [dummy, gun] = [dummyAt([0, 0.875, 0.32]), gunAt(named('.50 BMG'), 1.0, 0)];
    const turned = {
      ...dummy,
      transform: { ...dummy.transform, rotation: quatFromEuler(0, Math.PI / 2, 0) },
    };
    const { game, run, press, status } = await play([turned, gun]);
    run(0.2);
    press(gun);
    expect(game.lumpsOf(dummy.id).length).toBeGreaterThan(1);
    expect(status(turned)).toMatch(/^Ha perdido el antebrazo/);
    run(2);
    const [, arm] = game.lumpsOf(dummy.id);
    expect(game.lumpPose(arm!, turned).position[1]).toBeLessThan(0.875);
  });

  it('una carga lejos lo tira; pegada, lo parte', async () => {
    const charge = (x: number, grams: number) =>
      createEntity('ballistics.charge', {
        anchored: true,
        params: { grams },
        transform: { position: [x, 1.2, 0] },
      });
    const left: number[] = [];
    for (const [x, grams] of [
      [2.5, 200],
      [0.35, 400],
    ] as const) {
      const [dummy, bomb] = [dummyAt(), charge(x, grams)];
      const { game, read, run, press } = await play([dummy, bomb]);
      run(0.2);
      press(bomb);
      run(2);
      left.push(read(dummy, 'left'));
      expect(read(dummy, 'peak')).toBeGreaterThan(20);
      if (x > 1) expect(game.poseOf(dummy.id)!.position[1]).toBeLessThan(0.7);
      else expect(game.lumpsOf(dummy.id).length).toBeGreaterThan(1);
      stop();
    }
    expect(left[0]).toBeGreaterThan(99);
    expect(left[1]).toBeLessThan(80);
  });

  it('con un soplete se funde, prende y arde; con agua se apaga', async () => {
    const dummy = dummyAt([0, 0.875, 0], { anchored: true });
    const { game, read, run, status } = await play([dummy]);
    const torch = torchOf(createEntity('chemistry.torch'))!;
    run(8, () => game.aimTorch(torch, [0, 1.3, 0.6], [0, 0, -1], true));
    game.aimTorch(null);
    expect(read(dummy, 'hottest')).toBeGreaterThan(300);
    expect(status(dummy)).toBe('Está ardiendo');
    run(20);
    expect(read(dummy, 'left')).toBeLessThan(99.8);
    const lit = () => game.lumpsOf(dummy.id)[0]!.gel.flames().length;
    expect(lit()).toBeGreaterThan(30);
    const water = extinguisherOf(createEntity('chemistry.extinguisher', { params: { agent: 1 } }))!;
    let [y, turn] = [0.3, 0];
    run(16, () => {
      y = y > 1.8 ? 0.1 : y + 0.01;
      const side = (turn += 1) % 240 < 120 ? 1 : -1;
      game.aimExtinguisher(
        water,
        [Math.sin(turn * 0.13) * 0.3, y, 1.5 * side],
        [0, 0, -side],
        true,
      );
    });
    expect(lit()).toBe(0);
  });

  it('caído de un metro se magulla; de treinta, se rompe', async () => {
    const results: { knock: number; left: number }[] = [];
    for (const drop of [1, 30]) {
      const dummy = dummyAt([0, 0.875 + drop, 24]);
      const { read, run } = await play([dummy]);
      run(4);
      results.push({ knock: read(dummy, 'knock'), left: read(dummy, 'left') });
      stop();
    }
    expect(results[0]!.knock).toBeGreaterThan(12);
    expect(results[0]!.knock).toBeLessThan(25);
    expect(results[0]!.left).toBeGreaterThan(99);
    expect(results[1]!.left).toBeLessThan(97);
  });

  /** Un coche a tantos m/s contra un muro, o contra lo que haya. */
  const ride = async (
    speed: number,
    wall: boolean,
    dummy: EntityRecord,
    links: ConnectionRecord[],
  ) => {
    const kart = createEntity('vehicle.kart', { transform: { position: [0, 0.3, 24] } });
    const welds = links.map((link) => ({ ...link, b: kart.id }));
    const block = createEntity('primitive.box', {
      anchored: true,
      materialId: 'concrete',
      params: { width: 4, height: 3, depth: 0.5 },
      transform: { position: [0, 1.5, 18] },
    });
    const all = await play([kart, dummy, ...(wall ? [block] : [])], welds);
    all.run(1);
    all.game['mechanismOf'].get(kart.id)!.bodyOf(kart.id)!.addVelocity([0, 0, -speed], [0, 0, 0]);
    all.run(2.5);
    return all;
  };
  const seated = () =>
    createEntity('ballistics.dummy', {
      params: { posture: 1 },
      transform: { position: [0, 1.1, 24] },
    });

  it('sentado y soldado a un coche, nota lo que frena; a mucha velocidad, no lo cuenta', async () => {
    const felt: { force: number; hardest: number; knock: number; left: number }[] = [];
    for (const speed of [0, 8, 30]) {
      const dummy = seated();
      const weld = createConnection('weld', dummy.id, dummy.id);
      const { read } = await ride(speed, true, dummy, [weld]);
      felt.push({
        force: read(dummy, 'force'),
        hardest: read(dummy, 'hardest'),
        knock: read(dummy, 'knock'),
        left: read(dummy, 'left'),
      });
      stop();
    }
    const [still, slow, fast] = felt;
    expect(still!.force).toBeGreaterThan(0.8);
    expect(still!.force).toBeLessThan(1.2);
    expect(slow!.knock).toBeGreaterThan(15);
    expect(slow!.knock).toBeLessThan(45);
    expect(slow!.left).toBeGreaterThan(99);
    expect(fast!.hardest).toBeGreaterThan(slow!.hardest * 1.5);
    expect(fast!.left).toBeLessThan(99);
  });

  it('un atropello lo tira y lo marca', async () => {
    const dummy = dummyAt([0, 0.875, 20]);
    const { game, read } = await ride(14, false, dummy, []);
    expect(read(dummy, 'knock')).toBeGreaterThan(5);
    expect(game.poseOf(dummy.id)!.position[1]).toBeLessThan(0.8);
  });

  it('se suelda al coche en el que se sienta', () => {
    const kart = createEntity('vehicle.kart', { transform: { position: [0, 0.3, 0] } });
    const on = { target: kart, point: [0, 0.4, 0] as Vec3, normal: [0, 1, 0] as Vec3 };
    const put = (posture: number) =>
      placePart(
        createEntity('ballistics.dummy', { params: { posture } }),
        on,
        { yaw: 0, grid: null },
        [kart],
      ).connection;
    expect(put(1)?.kind).toBe('weld');
  });
});
