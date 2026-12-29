import { afterEach, describe, expect, it } from 'vitest';
import { isOnBench } from '@/game/level/benches';
import { themedTables } from '@/game/level/experiments';
import { parseLab, serializeLab } from '@/persistence/format';
import { level, setUp, tearDown } from './testing/tableSetup';

const every = themedTables.flatMap(({ experiments }) => experiments.map(({ id }) => id));

afterEach(tearDown);

describe('experimentos de las mesas', () => {
  it('tienen identificadores distintos', () => {
    expect(new Set(every).size).toBe(every.length);
  });

  it.each(every)('%s: cabe en su mesa, no choca con nada y se guarda', async (id) => {
    const { game, world } = await setUp(id);
    for (const entity of Object.values(world.entities)) {
      expect(isOnBench(level, entity.transform.position), entity.name).toBe(true);
    }
    const { entities, connections } = world;
    // Se monta en una mesa vacía: ni la mesa ni el cartel estorban.
    expect(game.overlapOf(Object.values(entities), Object.values(connections))).toBeNull();
    expect(parseLab(serializeLab(world, 1)).world).toEqual(world);
  });
});

describe('lo que enseñan', () => {
  it('los péndulos tardan 2π·√(L/g)', async () => {
    const { game, run, read } = await setUp('pendulos');
    game.setPhase('running');
    run(4);
    for (const length of [0.25, 0.5, 1]) {
      const measured = read(`Barrera de ${length * 100} cm`, 'period')!;
      expect(measured / (2 * Math.PI * Math.sqrt(length / 9.81))).toBeCloseTo(1, 1);
      expect(Math.abs(measured / (2 * Math.PI * Math.sqrt(length / 9.81)) - 1)).toBeLessThan(0.02);
    }
  });

  it('la caída entre dos barreras da g', async () => {
    const { game, run, read } = await setUp('caida');
    game.setPhase('running');
    run(1);
    const gained = read('Barrera de abajo', 'speed')! - read('Barrera de arriba', 'speed')!;
    expect(Math.abs(gained / read('Barrera de abajo', 'since')! / 9.81 - 1)).toBeLessThan(0.03);
  });

  it('la ley de Ohm, ya en marcha', async () => {
    const { run, read } = await setUp('ohm');
    run(1);
    expect(read('Voltímetro', 'voltage')! / read('Amperímetro', 'current')!).toBeCloseTo(47, 0);
  });

  it('el agua quita al peso lo que pesa la que aparta', async () => {
    const { game, run, read } = await setUp('empuje');
    game.setPhase('running');
    run(4);
    const [air, water] = ['aire', 'agua'].map((place) =>
      read(`Dinamómetro: en el ${place}`, 'force')!,
    );
    const displaced = 1000 * 9.81 * Math.PI * 0.05 ** 2 * 0.12;
    expect(Math.abs((air! - water!) / displaced - 1)).toBeLessThan(0.05);
  });

  it('la presión solo depende de la profundidad', async () => {
    const { run, read } = await setUp('presion');
    run(0.2);
    for (const depth of [10, 25, 45]) {
      const name = `Manómetro a ${depth} cm`;
      expect(read(name, 'depth')!).toBeGreaterThan(depth - 1.5);
      expect(read(name, 'depth')!).toBeLessThan(depth + 1.5);
      expect(read(name, 'gauge')! / read(name, 'depth')!).toBeCloseTo(0.0981, 3);
    }
  });
});
