import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { withEntities } from '@/editor/history';
import { createEntity, getPart } from '@/entities/registry';
import { Gun, Pendulum, Target } from '@/systems/apparatus/ballistics';
import type { WorldDocument } from '@/entities/types';
import type { GameRuntime } from './GameRuntime';
import { setUp, tearDown } from './testing/tableSetup';

afterEach(tearDown);

const table = async (id: string) => {
  const all = await setUp(id);
  const shoot = (name = 'Cañón') => {
    all.game.press(all.named(name).id);
    all.run(0.1);
    all.game.press(null);
    all.run(2);
  };
  const adjust = (name: string, params: Record<string, number>) => {
    const entity = all.named(name);
    all.game.sync(
      withEntities(all.world, [{ ...entity, params: { ...entity.params, ...params } }]),
    );
  };
  return { ...all, shoot, adjust };
};

/** Deja correr el tiempo, y pone en uso lo que se despierta, como hace la pantalla de juego. */
const liven =
  (game: GameRuntime, world: WorldDocument, run: (seconds: number) => void) =>
  (seconds: number) => {
    let live = world;
    for (let i = 0; i < seconds * 20; i++) {
      const stirred = game.takeStirred();
      if (stirred.length > 0) {
        live = { ...live, running: [...live.running, ...stirred] };
        game.sync(live);
      }
      run(0.05);
    }
  };

describe('el túnel de tiro', () => {
  it('lo que pierde la bala se lo queda la placa', async () => {
    const { read, run, shoot } = await table('atravesar');
    run(0.5);
    expect(read('Antes', 'speed')).toBeNull();
    shoot();
    const [before, after] = [read('Antes', 'speed')!, read('Después', 'speed')!];
    expect(before).toBeGreaterThan(900);
    expect(after).toBeLessThan(before * 0.95);
    const lost = (0.004 / 2) * (before ** 2 - after ** 2);
    expect(read('Aluminio', 'absorbed')! / lost).toBeGreaterThan(0.9);
    expect(read('Aluminio', 'absorbed')! / lost).toBeLessThan(1.1);
    expect(read('Gel', 'depth')!).toBeGreaterThan(100);
  });

  it('los tres cañones del maniquí le dan a él, y no a los de delante', async () => {
    for (const name of ['Al cuello', 'Al pecho', 'A la pierna']) {
      const { game, named, run, shoot } = await table('maniqui');
      run(0.3);
      shoot(name);
      const first = game.gaugeOf(named(name).id)!.status!.split(', ')[0];
      expect(first, name).toMatch(/(atraviesa|se queda en|rebota en) Maniquí/);
      tearDown();
    }
  });

  it('cada munición atraviesa sus tablas', async () => {
    const counts: number[] = [];
    for (const ammo of [1, 2, 4]) {
      const { read, run, shoot, adjust } = await table('tablas');
      adjust('Cañón', { ammo });
      run(0.2);
      shoot();
      counts.push([1, 2, 3, 4, 5, 6].filter((i) => (read(`Tabla ${i}`, 'leaves') ?? 0) > 0).length);
      tearDown();
    }
    expect(counts[0]).toBe(0);
    expect(counts[1]).toBeGreaterThan(1);
    expect(counts[1]).toBeLessThan(6);
    expect(counts[2]).toBe(6);
  });

  it('el péndulo sube lo que dice la cantidad de movimiento', async () => {
    const { game, named, read, run, shoot } = await table('pendulo-balistico');
    run(0.2);
    shoot();
    const speed = read('Cronógrafo', 'speed')!;
    const rise = ((0.008 * speed) / 2.008) ** 2 / (2 * 9.81);
    expect(read('Péndulo', 'rise')! / 1000 / rise).toBeGreaterThan(0.93);
    expect(read('Péndulo', 'rise')! / 1000 / rise).toBeLessThan(1.05);
    expect(game.apparatusOf(named('Péndulo').id)).toBeInstanceOf(Pendulum);
  });

  it('se para en lo que se ponga delante', async () => {
    const { game, named, read, run, shoot, world } = await table('chaleco');
    const gun = named('Cañón').transform.position;
    const jacket = named('Chaleco').transform.position;
    const block = createEntity('primitive.box', {
      anchored: true,
      materialId: 'steel',
      params: { width: 0.3, height: 0.6, depth: 0.3 },
      transform: {
        position: gun.map((n, i) => (n + jacket[i]!) / 2) as unknown as typeof gun,
      },
    });
    game.sync(withEntities(world, [block]));
    run(0.2);
    shoot();
    expect(read('Chaleco', 'enters')).toBeNull();
    const cannon = game.apparatusOf(named('Cañón').id) as Gun;
    expect(cannon.shots).toBe(1);
    expect(cannon.marks.map(({ id }) => id)).toEqual([block.id]);
  });

  it('a lo ligero lo tira', async () => {
    const { game, named, run, world } = await table('chaleco');
    const [x, y, z] = named('Cañón').transform.position;
    const block = createEntity('primitive.box', {
      materialId: 'wood',
      params: { width: 0.06, height: 0.3, depth: 0.1 },
      transform: { position: [x + 1.2, y, z] },
    });
    const now = withEntities(world, [block]);
    game.sync(now);
    run(0.2);
    game.press(named('Cañón').id);
    run(0.1);
    game.press(null);
    liven(game, now, run)(2);
    expect(game.poseOf(block.id)!.position[0]).toBeGreaterThan(x + 1.22);
  });

  it('da en lo que ponga el jugador: rompe el cristal, atraviesa la madera y la empuja', async () => {
    const { game, named, run, world } = await table('dispara-lo-que-quieras');
    run(0.2);
    game.press(named('Cañón').id);
    run(0.1);
    game.press(null);
    liven(game, world, run)(3);
    const cannon = game.apparatusOf(named('Cañón').id) as Gun;
    expect(cannon.reading.status).toContain('rompe Cristal, atraviesa Taco de madera');
    expect(game.isGone(named('Cristal').id)).toBe(true);
    const wood = named('Taco de madera');
    expect(cannon.marks.filter(({ id }) => id === wood.id)).toHaveLength(2);
  });
});

describe('la cámara ignífuga', () => {
  it('el acero falla enseguida; el yeso y el hormigón aguantan más', async () => {
    const { game, world, read, run } = await table('cortafuegos');
    run(1);
    expect(read('Acero', 'minutes')).toBe(0);
    game.sync({ ...world, running: Object.keys(world.entities) });
    run(8);
    const lasted = (name: string) => read(name, 'failed') ?? Infinity;
    expect(lasted('Acero')).toBeLessThan(10);
    expect(lasted('Yeso')).toBeGreaterThan(30);
    expect(lasted('Hormigón')).toBeGreaterThan(30);
    expect(read('Acero', 'back')!).toBeGreaterThan(500);
  });

  it('lo que hay alrededor de la carga sale despedido, y el cristal se rompe', async () => {
    const { game, named, run, world } = await table('revienta-lo-que-quieras');
    run(0.2);
    game.press(named('Carga').id);
    run(0.05);
    game.press(null);
    const stirred = game.takeStirred();
    expect(stirred).toContain(named('Cristal').id);
    game.sync({ ...world, running: [...world.running, ...stirred] });
    run(1);
    expect(game.isGone(named('Cristal').id)).toBe(true);
    const bricks = Object.values(world.entities).filter(({ name }) => name.startsWith('Ladrillo'));
    const moved = bricks.filter(({ id, transform }) => {
      const [x, y, z] = game.poseOf(id)!.position;
      const [x0, y0, z0] = transform.position;
      return Math.hypot(x - x0, y - y0, z - z0) > 0.2;
    });
    expect(moved.length).toBeGreaterThan(6);
  });

  it('la onda no pasa a otra planta ni a otra sala: ni mueve, ni rompe, ni despierta nada', async () => {
    const { game, named, run, world } = await table('revienta-lo-que-quieras');
    const [x, , z] = named('Carga').transform.position;
    const glass = (position: Vec3) =>
      createEntity('primitive.box', {
        materialId: 'glass',
        params: { width: 0.4, height: 0.3, depth: 0.006 },
        transform: { position },
      });
    const beaker = (position: Vec3) =>
      createEntity('chemistry.beaker', { transform: { position } });
    // Justo encima, en la nave; y al otro lado del muro de la cámara.
    const safe = [glass([x, 0.15, z]), beaker([x + 0.8, 0.1, z]), glass([x - 5, -3.5, z])];
    const gauge = createEntity('ballistics.pressureGauge', {
      transform: { position: [x, 0.3, z + 1] },
    });
    const all = withEntities(world, [
      ...safe,
      gauge,
      { ...named('Carga'), params: { ...named('Carga').params, grams: 100 } },
    ]);
    // Unas en uso y otras no.
    const now = { ...all, running: [...all.running, safe[0]!.id, gauge.id] };
    game.sync(now);
    run(0.5);
    const before = safe.map(({ id }) => game.poseOf(id)!.position);
    game.press(named('Carga').id);
    run(0.05);
    game.press(null);
    const stirred = game.takeStirred();
    for (const { id } of safe) expect(stirred).not.toContain(id);
    game.sync({ ...now, running: [...now.running, ...stirred] });
    run(1);
    expect(game.isGone(named('Cristal').id)).toBe(true);
    safe.forEach(({ id }, i) => {
      expect(game.isGone(id)).toBe(false);
      game.poseOf(id)!.position.forEach((n, k) => expect(n).toBeCloseTo(before[i]![k]!, 2));
    });
    expect(game.gaugeOf(gauge.id)!.status).toBe('Esperando una onda');
  });

  it('5 g rompen un cristal a medio metro, aunque esté fijo, y no a tres', async () => {
    const { game, named, run, world } = await table('revienta-lo-que-quieras');
    const { transform } = named('Carga');
    const [x, y, z] = transform.position;
    const pane = (away: number) =>
      createEntity('primitive.box', {
        materialId: 'glass',
        anchored: true,
        params: { width: 0.2, height: 0.2, depth: 0.006 },
        transform: { position: [x, y + 0.2, z + away] },
      });
    const [near, far] = [pane(0.5), pane(3)];
    const now = withEntities(world, [
      { ...named('Carga'), params: { ...named('Carga').params, grams: 5 } },
      near,
      far,
    ]);
    game.sync(now);
    run(0.2);
    game.press(named('Carga').id);
    run(0.05);
    game.press(null);
    expect(game.takeBangs().find(({ kind }) => kind === 'charge')!.energy).toBeCloseTo(20.92, 2);
    liven(game, now, run)(1);
    expect(game.isGone(near.id)).toBe(true);
    expect(game.isGone(far.id)).toBe(false);
  });

  it('un cohete parado al que se dispara se mueve, pero no se enciende', async () => {
    const { game, named, run, world } = await table('chaleco');
    const [x, y, z] = named('Cañón').transform.position;
    const rocket = createEntity('motor.rocket', {
      params: { height: 0.4, radius: 0.05 },
      transform: { position: [x + 1, y, z] },
    });
    const now = withEntities(world, [rocket]);
    game.sync(now);
    run(0.1);
    game.press(named('Cañón').id);
    run(0.1);
    game.press(null);
    liven(game, now, run)(2);
    expect(game.isActive(rocket.id)).toBe(true);
    expect(game.rocketOf(rocket.id)).toEqual({ left: 1, power: 0 });
  });

  it('cambiar la placa de una diana caída no la devuelve a su sitio', async () => {
    const { game, run, world } = await table('chaleco');
    const target = createEntity('ballistics.target', { transform: { position: [0, 3, 6] } });
    const now = withEntities({ ...world, running: [...world.running, target.id] }, [target]);
    game.sync(now);
    run(2);
    const fallen = game.poseOf(target.id)!.position;
    expect(fallen[1]).toBeLessThan(1);
    const params = { ...target.params, plate: (target.params.plate! + 1) % 5 };
    game.sync(withEntities(now, [{ ...target, params }]));
    run(0.2);
    expect(game.poseOf(target.id)!.position[1]).toBeCloseTo(fallen[1], 1);
    const seen = game.apparatusOf(target.id) as Target;
    expect(seen.model.plate).toBe(params.plate);
  });

  it('el péndulo se va hacia donde iba la bala, venga de donde venga', async () => {
    for (const yaw of [0, Math.PI]) {
      const { game, run, world } = await table('chaleco');
      const gun = createEntity('ballistics.gun', {
        anchored: true,
        transform: { position: [0, 1, 6], rotation: quatFromEuler(0, yaw, 0) },
      });
      const way = yaw === 0 ? 1 : -1;
      const pendulum = createEntity('ballistics.pendulum', { anchored: true });
      const { window } = new Pendulum(
        pendulum,
        getPart(pendulum.type).apparatus!(pendulum.params) as never,
      );
      const muzzle = getPart(gun.type).apparatus!(gun.params) as { muzzle: Vec3 };
      const height = 1 + muzzle.muzzle[1] - window.at[1];
      const hung = {
        ...pendulum,
        transform: { ...pendulum.transform, position: [way * 2, height, 6] as Vec3 },
      };
      game.sync(withEntities(world, [gun, hung]));
      run(0.1);
      game.press(gun.id);
      const seen = game.apparatusOf(hung.id) as Pendulum;
      for (let i = 0; i < 300 && Math.abs(seen.angle) < 0.005; i++) run(1 / 60);
      game.press(null);
      // Se dibuja girado al revés: con el ángulo negativo, el bloque va hacia +X.
      expect(Math.sign(seen.angle)).toBe(-way);
      tearDown();
    }
  });

  it('un soplete quema la madera que se le ponga delante, y no el acero', async () => {
    const { game, named, run, world } = await table('quema-lo-que-quieras');
    const lit = Object.fromEntries(
      ['madera', 'acero'].map((name) => [named(`Soplete de ${name}`).id, 1]),
    );
    const now = { ...world, controls: { ...world.controls, ...lit } };
    game.sync(now);
    const live = liven(game, now, run);
    live(25);
    expect(game.burnOf(named('Madera').id)?.burning ?? game.isGone(named('Madera').id)).toBe(true);
    expect(game.burnOf(named('Acero').id)?.burning ?? false).toBe(false);
    expect(game.burnOf(named('Plástico').id)).toBeNull();
  });

  it('la onda baja con la distancia, y no se puede detonar dos veces seguidas', async () => {
    const { game, named, read, run } = await table('onda-choque');
    run(0.2);
    for (let i = 0; i < 2; i++) {
      game.press(named('Carga').id);
      run(0.1);
      game.press(null);
      run(0.1);
    }
    expect(read('Carga', 'blasts')).toBe(1);
    const [near, middle, far] = [40, 80, 160].map((cm) => read(`Sensor a ${cm} cm`, 'peak')!);
    expect(near!).toBeGreaterThan(middle! * 3);
    expect(middle!).toBeGreaterThan(far! * 2);
  });
});
