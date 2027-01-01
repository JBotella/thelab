import { afterEach, describe, expect, it } from 'vitest';
import { distance, quatFromEuler, type Vec3 } from '@/core/math';
import { buildableMaterials } from '@/materials/catalog';
import { jointsOf, toPiece } from '@/systems/ballistics/figure';
import { toWorld } from '@/systems/electricity/terminals';
import { AMMO } from '@/entities/ballistics/data';
import { placePart } from '@/editor/mounting';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { RAILS, SLED_START } from '@/entities/mechanics/sled';
import { seatAt } from '@/editor/onRail';
import { CABIN_HEIGHT, createJetPlane } from '@/experiments/aircraft';
import { createSled } from '@/experiments/sled';
import { ROAD } from '@/game/level/road';
import type { PlayerIntent } from '@/game/player/Player';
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
    run(25);
    expect(game.poseOf(dummy.id)!.position[1]).toBeGreaterThan(0.86);
    expect(game.lumpsOf(dummy.id)[0]!.limbs).toBeNull();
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
      // Con 400 g se parte o no según se repartan los contactos: aquí ha de partirse siempre.
      [0.3, 800],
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
    expect(left[1]).toBeLessThan(85);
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
    expect(results[1]!.left).toBeLessThan(99);
  });

  /** Lo pone a esa velocidad en medio segundo: de golpe, ya sería un choque. */
  const speedUp = (game: GameRuntime, kart: EntityRecord, speed: number) => {
    for (let i = 1; i <= 30; i++) {
      const body = game['mechanismOf'].get(kart.id)!.bodyOf(kart.id)!;
      // Sin nadie al volante, va frenado.
      body.addVelocity([0, 0, (-speed * i) / 30 - body.velocity[2]], [0, 0, 0]);
      game.advance(1 / 60, STILL);
    }
  };

  /** Un coche a tantos m/s contra un muro, o contra lo que haya. */
  const ride = async (
    speed: number,
    wall: boolean,
    dummy: EntityRecord,
    links: ConnectionRecord[],
  ) => {
    const kart = createEntity('vehicle.kart', { transform: { position: [0, 0.3, 28] } });
    const welds = links.map((link) => ({ ...link, b: kart.id }));
    const block = createEntity('primitive.box', {
      anchored: true,
      materialId: 'concrete',
      params: { width: 4, height: 3, depth: 0.5 },
      transform: { position: [0, 1.5, 18] },
    });
    const all = await play([kart, dummy, ...(wall ? [block] : [])], welds);
    all.run(1);
    speedUp(all.game, kart, speed);
    all.run(3);
    return all;
  };
  const seated = () =>
    createEntity('ballistics.dummy', {
      params: { posture: 1 },
      transform: { position: [0, 1.1, 28] },
    });

  it('sentado y soldado a un coche, nota lo que frena; a mucha velocidad, no lo cuenta', async () => {
    const felt: { force: number; hardest: number; knock: number; left: number }[] = [];
    for (const speed of [0, 14, 30]) {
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
    // Se dobla, así que reparte el golpe; aun así, se deja algo. Cuánto depende de cómo caiga.
    expect(fast!.left).toBeLessThan(99.9);
  });

  it('un atropello lo tira y lo marca', async () => {
    const dummy = dummyAt([0, 0.875, 20]);
    const { game, read, run } = await ride(14, false, dummy, []);
    expect(read(dummy, 'knock')).toBeGreaterThan(5);
    // El coche puede pasarle por encima antes de que acabe en el suelo.
    run(2);
    expect(game.lumpsOf(dummy.id)[0]!.limbs).not.toBeNull();
    expect(game.poseOf(dummy.id)!.position[1]).toBeLessThan(1);
  });

  /** Lo más que se dobla una parte respecto a otra, en radianes. */
  const bendOf = (game: GameRuntime, dummy: EntityRecord, a: number, b: number) => {
    const [lump] = game.lumpsOf(dummy.id);
    const [p, q] = [game.lumpPose(lump!, dummy, a), game.lumpPose(lump!, dummy, b)];
    const same = p.rotation.reduce((sum, n, i) => sum + n * q.rotation[i]!, 0);
    return 2 * Math.acos(Math.min(1, Math.abs(same)));
  };

  it('al perder el equilibrio se desploma doblándose, y acaba quieto en el suelo', async () => {
    const dummy = dummyAt([0, 0.95, 24], {
      transform: { position: [0, 0.95, 24], rotation: quatFromEuler(0.3, 0, 0.05) },
    });
    const { game, run } = await play([dummy]);
    let most = 0;
    let gap = 0;
    let last = 0;
    run(0.1);
    run(5, () => {
      last = 0;
      most = Math.max(most, bendOf(game, dummy, 2, 7), bendOf(game, dummy, 2, 9));
      // El codo y la rodilla no se separan.
      for (const { a, b, at } of jointsOf(0)) {
        const [lump] = game.lumpsOf(dummy.id);
        const [p, q] = [a, b].map((part) =>
          toWorld(game.lumpPose(lump!, dummy, part), toPiece(lump!.gel.body, at, 1.75)),
        );
        last = Math.max(last, distance(p!, q!));
        gap = Math.max(gap, last);
      }
    });
    expect(game.lumpsOf(dummy.id)).toHaveLength(1);
    expect(game.lumpsOf(dummy.id)[0]!.limbs?.size).toBe(10);
    expect(most).toBeGreaterThan(0.25);
    // Al dar en el suelo cede un instante, y vuelve.
    expect(gap).toBeLessThan(0.1);
    expect(last).toBeLessThan(0.01);
    const parts = Array.from({ length: 11 }, (_, i) => i);
    const spots = () =>
      parts.map((part) => {
        const [lump] = game.lumpsOf(dummy.id);
        const { body } = lump!.gel;
        const cell = body.cells.find((one) => body.part[one] === part)!;
        return toWorld(game.lumpPose(lump!, dummy, part), toPiece(body, body.centers[cell]!, 1.75));
      });
    const before = spots();
    for (const [, y] of before) {
      expect(y).toBeGreaterThan(-0.06);
      expect(y).toBeLessThan(0.6);
    }
    run(1);
    spots().forEach((at, i) => expect(distance(at, before[i]!)).toBeLessThan(0.05));
    // Las rodillas no se doblan hacia delante.
    expect(game.gaugeOf(dummy.id)!.status).not.toContain('perdido');
  });

  it('atado al asiento, al chocar el cuerpo se le va hacia delante y vuelve', async () => {
    const dummy = seated();
    // Con el morro rígido: el golpe le llega entero.
    const kart = createEntity('vehicle.kart', {
      params: { crumple: 2 },
      transform: { position: [0, 0.3, 28] },
    });
    const block = createEntity('primitive.box', {
      anchored: true,
      materialId: 'concrete',
      params: { width: 4, height: 3, depth: 0.5 },
      transform: { position: [0, 1.5, 18] },
    });
    const weld = createConnection('weld', dummy.id, kart.id);
    const { game, run } = await play([kart, dummy, block], [weld]);
    run(1);
    expect(game.lumpsOf(dummy.id)[0]!.limbs).toBeNull();
    speedUp(game, kart, 12);
    let most = 0;
    run(3, () => (most = Math.max(most, bendOf(game, dummy, 2, 1))));
    expect(most).toBeGreaterThan(0.3);
    expect(most).toBeLessThan(1.6);
    run(4);
    expect(bendOf(game, dummy, 2, 1)).toBeLessThan(0.8);
  });

  it('caído también arde donde le da la llama, y sigue entero mientras le quede cuerpo', async () => {
    const dummy = dummyAt([0, 0.95, 24], {
      transform: { position: [0, 0.95, 24], rotation: quatFromEuler(-0.3, 0, 0) },
    });
    const { game, run, status } = await play([dummy]);
    run(3);
    const chest = () => game.lumpsOf(dummy.id)[0]!.limbs!.get(1)!.body.center;
    const torch = torchOf(createEntity('chemistry.torch'))!;
    run(8, () => {
      const [x, y, z] = chest();
      game.aimTorch(torch, [x, y + 0.6, z], [0, -1, 0], true);
    });
    game.aimTorch(null);
    expect(status(dummy)).toBe('Está ardiendo');
    const [fire] = game.dummyFires();
    expect(distance(fire!, chest())).toBeLessThan(0.4);
    run(25);
    const flames = game.lumpsOf(dummy.id)[0]!.gel.flames();
    expect(flames.length).toBeGreaterThan(30);
    expect(chest()[1]).toBeGreaterThan(0);
    expect(chest()[1]).toBeLessThan(0.5);
  });

  it('puede ser de otro material: el de acero pesa casi ocho veces más y no se rompe', async () => {
    const [gel, steel] = [dummyAt(), dummyAt([0, 6.875, 24], { materialId: 'steel' })];
    expect(gel.materialId).toBe('ballistic-gel');
    expect(getEntityMass(steel) / getEntityMass(gel)).toBeCloseTo(7850 / 1030, 1);
    const { game, run, read } = await play([steel]);
    run(3);
    expect(read(steel, 'left')).toBeGreaterThan(99.9);
    expect(game.poseOf(steel.id)!.position[1]).toBeLessThan(0.7);
    stop();
    const [wood, gun] = [
      dummyAt([0, 0.875, 0], { materialId: 'wood' }),
      gunAt(named('9 mm Parabellum')),
    ];
    const second = await play([wood, gun]);
    second.run(0.2);
    second.press(gun);
    expect(second.read(wood, 'depth')).toBeLessThan(300);
    expect(buildableMaterials.some(({ id }) => id === 'ballistic-gel')).toBe(true);
  });

  /** Sentado donde lo dejaría el ratón. */
  const sitOn = (target: EntityRecord, at: Vec3) => {
    const point = toWorld(target.transform, at);
    const hit = { target, point, normal: [0, 1, 0] as Vec3 };
    const options = { yaw: 0, grid: null };
    const template = createEntity('ballistics.dummy', { params: { posture: 1 } });
    const { entity, connection } = placePart(template, hit, options, [target]);
    return { dummy: entity, link: connection! };
  };
  /** Lo más deprisa que va alguna de sus partes, en m/s. */
  const fastest = (game: GameRuntime, dummy: EntityRecord) =>
    Math.max(
      0,
      ...game
        .lumpsOf(dummy.id)
        .flatMap(({ body, limbs }) => [body, ...[...(limbs?.values() ?? [])].map((l) => l.body)])
        .map((body) => (body ? Math.hypot(...body.velocity) : 0)),
    );

  it('en un avión a reacción vuela tieso; al estrellarse se dobla, y nada sale disparado', async () => {
    const seat = {
      position: [ROAD.x, CABIN_HEIGHT, 60] as Vec3,
      rotation: quatFromEuler(0, Math.PI, 0),
    };
    const { cabin, entities, connections } = createJetPlane(seat);
    const size = cabin.params.size!;
    const { dummy, link } = sitOn(cabin, [0, -0.128 * size, -0.05 * size]);
    const { game, run, read } = await play([...entities, dummy], [...connections, link]);
    game.board(cabin.id);
    const fly = (seconds: number, intent: Partial<PlayerIntent>, each = () => {}) => {
      for (let i = 0; i < seconds * 60; i++) {
        game.advance(1 / 60, { ...STILL, forward: 1, ...intent });
        each();
      }
    };
    run(1);
    fly(15, {});
    expect(game.vehicleOf(cabin.id)!.flight!.altitude).toBeGreaterThan(5);
    fly(4, { jump: true });
    expect(game.lumpsOf(dummy.id)[0]!.limbs).toBeNull();
    expect(read(dummy, 'hardest')).toBeLessThan(6);
    let most = 0;
    fly(12, { dive: true }, () => (most = Math.max(most, fastest(game, dummy))));
    expect(game.lumpsOf(dummy.id)[0]!.limbs).not.toBeNull();
    expect(most).toBeLessThan(140);
    expect(read(dummy, 'hardest')).toBeGreaterThan(20);
    expect(read(dummy, 'hardest')).toBeLessThan(300);
  });

  it('en la vagoneta aguanta el lanzamiento; contra un muro a 500 km/h, se parte', async () => {
    const [rail] = RAILS;
    const { sled, entities, connections } = createSled(
      seatAt(createSled.size, SLED_START, rail),
      2,
      rail.rocket,
    );
    const size = sled.params.size!;
    const { dummy, link } = sitOn(sled, [0, 0.19 * size, -0.08 * size]);
    const first = await play([...entities, dummy], [...connections, link]);
    first.run(0.5);
    first.game.launch(sled.id);
    first.run(5);
    expect(first.game.sledOf(sled.id)!.top * 3.6).toBeGreaterThan(350);
    expect(first.read(dummy, 'hardest')).toBeGreaterThan(3);
    expect(first.read(dummy, 'hardest')).toBeLessThan(10);
    expect(first.game.lumpsOf(dummy.id)[0]!.limbs).toBeNull();
    stop();
    const wall = createEntity('primitive.box', {
      anchored: true,
      materialId: 'concrete',
      params: { width: 3, height: 2, depth: 1 },
      transform: { position: [rail.x, 1, SLED_START + 30] },
    });
    const { game, run, read } = await play([...entities, dummy, wall], [...connections, link]);
    run(0.5);
    game['mechanismOf'].get(sled.id)!.bodyOf(sled.id)!.addVelocity([0, 0, 140], [0, 0, 0]);
    let most = 0;
    run(3, () => (most = Math.max(most, fastest(game, dummy))));
    expect(most).toBeLessThan(280);
    expect(read(dummy, 'hardest')).toBeGreaterThan(100);
    expect(game.lumpsOf(dummy.id).length).toBeGreaterThan(1);
  });

  it('en la vía larga el tirón lo dobla, y la vagoneta sigue en sus raíles', async () => {
    const rail = RAILS[1];
    for (const posture of [0, 1]) {
      const { sled, entities, connections } = createSled(
        seatAt(createSled.size, SLED_START, rail),
        2,
        rail.rocket,
      );
      const hit = {
        target: sled,
        point: toWorld(sled.transform, [0, 0.19 * sled.params.size!, 0]),
        normal: [0, 1, 0] as Vec3,
      };
      const template = createEntity('ballistics.dummy', { params: { posture } });
      const on = placePart(template, hit, { yaw: 0, grid: null }, [sled]);
      const { game, run } = await play([...entities, on.entity], [...connections, on.connection!]);
      run(0.5);
      game.launch(sled.id);
      let along = 0;
      run(6, () => {
        const { position, rotation } = game.poseOf(sled.id)!;
        expect(position[0]).toBeCloseTo(sled.transform.position[0], 2);
        expect(position[1]).toBeCloseTo(sled.transform.position[1], 2);
        expect(Math.abs(rotation[1])).toBeCloseTo(Math.abs(sled.transform.rotation[1]), 3);
        const reading = game.sledOf(sled.id)!;
        expect(reading.along).toBeGreaterThan(along - 0.01);
        expect(reading.speed * 3.6).toBeLessThan(1300);
        along = reading.along;
      });
      expect(game.lumpsOf(on.entity.id)[0]!.limbs).not.toBeNull();
      expect(along).toBeGreaterThan(500);
      stop();
    }
  });

  it('apoyado en la vagoneta sin sujetar, se cae y no la frena', async () => {
    const [rail] = RAILS;
    const { sled, entities, connections } = createSled(
      seatAt(createSled.size, SLED_START, rail),
      2,
      rail.rocket,
    );
    const [x, y, z] = sled.transform.position;
    const dummy = dummyAt([x, y + 0.19 * sled.params.size! + 0.88, z + 0.6]);
    const { game, run } = await play(
      [...entities, dummy],
      connections,
      entities.map(({ id }) => id),
    );
    game.launch(sled.id);
    run(6);
    expect(game.sledOf(sled.id)!.along).toBeGreaterThan(300);
    expect(game.poseOf(dummy.id)!.position[1]).toBeLessThan(0.7);
  });

  it('de pie sobre un cohete, sube con él y se estrella con él', async () => {
    const hit = { target: null, point: [ROAD.x, 0, 300] as Vec3, normal: [0, 1, 0] as Vec3 };
    const params = { height: 1.2, radius: 0.15, thrust: 3000, propellant: 8 };
    const template = createEntity('motor.rocket', { params });
    const rocket = placePart(template, hit, { yaw: 0, grid: null }, []).entity;
    const dummy = dummyAt([ROAD.x, 1.2 + 0.875 + 0.02, 300]);
    const { game, run, read } = await play(
      [rocket, dummy],
      [createConnection('weld', dummy.id, rocket.id)],
    );
    let top = 0;
    run(4, () => (top = Math.max(top, game.poseOf(dummy.id)!.position[1])));
    expect(top).toBeGreaterThan(20);
    expect(game.lumpsOf(dummy.id)[0]!.limbs).toBeNull();
    let most = 0;
    run(9, () => (most = Math.max(most, fastest(game, dummy))));
    expect(game.poseOf(dummy.id)!.position[1]).toBeLessThan(1);
    expect(most).toBeLessThan(120);
    expect(read(dummy, 'hardest')).toBeGreaterThan(12);
  });

  it('caído, se le apunta a cualquier parte para recogerlo', async () => {
    const dummy = dummyAt([0, 0.95, 0]);
    const leaning = {
      ...dummy,
      transform: { ...dummy.transform, rotation: quatFromEuler(0.5, 0, 0) },
    };
    const { game, run } = await play([leaning]);
    run(4);
    const [lump] = game.lumpsOf(dummy.id);
    expect(lump!.limbs!.size).toBeGreaterThan(5);
    for (const { body } of lump!.limbs!.values()) {
      const [x, , z] = body.center;
      const hit = game.pick([x, 2, z], [0, -1, 0])!;
      expect(hit.target?.id).toBe(dummy.id);
      // Y a un palmo, también.
      expect(game.dummyBeside([x + 0.1, 0, z])?.id).toBe(dummy.id);
    }
    expect(game.dummyBeside([5, 0, 5])).toBeNull();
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
