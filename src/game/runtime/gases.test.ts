import { afterEach, describe, expect, it } from 'vitest';
import { setUp, tearDown } from './testing/tableSetup';

afterEach(tearDown);

describe('la mesa de gases', () => {
  it('la jeringa cumple P·V constante, y se calienta si se aprieta de golpe', async () => {
    const { game, world, run, named, read } = await setUp('boyle');
    const { id } = named('Jeringa');
    run(1);
    const start = read('Jeringa', 'pressure')! * read('Jeringa', 'volume')!;
    expect(read('Jeringa', 'pressure')!).toBeCloseTo(101.3, 0);
    game.sync({ ...world, controls: { [id]: 10 } });
    run(0.5);
    expect(read('Jeringa', 'celsius')!).toBeGreaterThan(80);
    for (const percent of [10, 25, 80]) {
      game.sync({ ...world, controls: { [id]: percent } });
      run(20);
      const now = read('Jeringa', 'pressure')! * read('Jeringa', 'volume')!;
      expect(Math.abs(now / start - 1)).toBeLessThan(0.01);
    }
  });

  it('en la campana el agua hierve fría, y al entrar el aire deja de hacerlo', async () => {
    const { game, world, run, named, read } = await setUp('hervir');
    game.setPhase('running');
    const water = () => game.mixtureOf(named('Agua'))!.reading;
    run(1);
    expect(water().boiling).toBe(false);
    game.sync({ ...world, controls: { [named('Campana').id]: 1 } });
    run(40);
    expect(water().boiling).toBe(true);
    expect(water().temperature).toBeLessThan(20.1);
    // No baja del todo: el vapor llena el sitio que deja el aire.
    expect(read('Campana', 'pressure')!).toBeGreaterThan(0.6);
    expect(read('Campana', 'pressure')!).toBeLessThan(4);
    // El de fuera ni se entera.
    expect(read('Aire de la sala', 'total')!).toBeCloseTo(101.3, 0);
    const before = water().temperature;
    run(40);
    expect(water().temperature).toBeLessThan(before - 1);
    game.sync({ ...world, controls: { [named('Campana').id]: 0 } });
    run(6);
    expect(water().boiling).toBe(false);
  });

  it('sin aire, la espuma cae a la vez que el plomo', async () => {
    const { game, run, named } = await setUp('pluma');
    game.setPhase('running');
    run(0.4);
    const fallen = (name: string) =>
      named(name).transform.position[1] - game.poseOf(named(name).id)!.position[1];
    expect(fallen('Espuma sin aire') / fallen('Plomo sin aire')).toBeCloseTo(1, 1);
    expect(fallen('Espuma con aire') / fallen('Plomo con aire')).toBeLessThan(0.93);
  });

  it('el globo de helio se hincha y sube; el de CO₂ se queda abajo', async () => {
    const { game, world, run, named } = await setUp('globos');
    game.setPhase('running');
    const open = Object.fromEntries(
      ['helio', 'CO₂'].map((gas) => [named(`Bombona de ${gas}`).id, 50]),
    );
    game.sync({ ...world, controls: open });
    run(5.5);
    game.sync(world);
    run(3);
    const height = (gas: string) => {
      const { id, transform } = named(`Globo de ${gas}`);
      expect(game.isGone(id)).toBe(false);
      return game.poseOf(id)!.position[1] - transform.position[1];
    };
    expect(height('helio')).toBeGreaterThan(0.5);
    expect(height('CO₂')).toBeLessThan(0.1);
  });

  it('hincha el globo aunque solo esté en marcha la bombona', async () => {
    const { game, world, run, named } = await setUp('globos');
    const { id } = named('Bombona de CO₂');
    const open = { ...world, controls: { [id]: 50 } };
    game.sync({ ...open, running: [id] });
    run(0.2);
    const stirred = game.takeStirred();
    expect(stirred).toEqual([named('Globo de CO₂').id]);
    game.sync({ ...open, running: [id, ...stirred] });
    const before = game.balloonOf(named('Globo de CO₂').id)!.radius;
    run(3);
    expect(game.balloonOf(named('Globo de CO₂').id)!.radius).toBeGreaterThan(before * 1.5);
  });

  it('la máquina de vapor coge presión y mueve el volante', async () => {
    const { game, run, named, read } = await setUp('vapor');
    run(5);
    expect(game.outputSpin(named('Máquina').id)).toBeLessThan(1);
    run(50);
    expect(read('Máquina', 'pressure')!).toBeGreaterThan(0.3);
    expect(read('Máquina', 'pressure')!).toBeLessThan(3.6);
    expect(game.outputSpin(named('Máquina').id)).toBeGreaterThan(20);
    expect(read('Máquina', 'water')!).toBeLessThan(300);
  });

  it('los golpes de las moléculas dan la presión de la ley de los gases', async () => {
    const { game, world, run, named, read } = await setUp('moleculas');
    run(12);
    const compare = () => {
      for (const gas of ['helio', 'CO₂']) {
        const name = `Moléculas de ${gas}`;
        expect(read(name, 'pressure')! / read(name, 'theory')!).toBeGreaterThan(0.85);
        expect(read(name, 'pressure')! / read(name, 'theory')!).toBeLessThan(1.15);
      }
    };
    compare();
    const ratio = read('Moléculas de helio', 'speed')! / read('Moléculas de CO₂', 'speed')!;
    expect(ratio).toBeCloseTo(Math.sqrt(44 / 4), 1);
    const cold = read('Moléculas de helio', 'theory')!;
    game.sync({ ...world, controls: { [named('Moléculas de helio').id]: 313 } });
    run(12);
    compare();
    expect(read('Moléculas de helio', 'theory')! / cold).toBeCloseTo(2, 1);
  });
});
