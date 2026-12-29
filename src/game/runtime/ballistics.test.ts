import { afterEach, describe, expect, it } from 'vitest';
import { withEntities } from '@/editor/history';
import { Gun, Pendulum } from '@/systems/apparatus/ballistics';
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
    const { createEntity } = await import('@/entities/registry');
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
  });
});

describe('la cámara ignífuga', () => {
  it('el acero falla enseguida; el yeso y el hormigón aguantan más', async () => {
    const { read, run } = await table('cortafuegos');
    run(8);
    const lasted = (name: string) => read(name, 'failed') ?? Infinity;
    expect(lasted('Acero')).toBeLessThan(10);
    expect(lasted('Yeso')).toBeGreaterThan(30);
    expect(lasted('Hormigón')).toBeGreaterThan(30);
    expect(read('Acero', 'back')!).toBeGreaterThan(500);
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
