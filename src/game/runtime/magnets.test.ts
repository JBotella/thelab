import { afterEach, describe, expect, it } from 'vitest';
import { setUp, tearDown } from './testing/tableSetup';

afterEach(tearDown);

describe('la mesa de magnetismo', () => {
  it('el imán cae despacio por el cobre y deprisa por el plástico', async () => {
    const { game, run, named } = await setUp('tubos');
    game.setPhase('running');
    run(0.6);
    const heights = ['cobre', 'plástico'].map((name) => {
      const magnet = named(`Imán del ${name}`);
      return [magnet.transform.position[1], game.poseOf(magnet.id)!.position[1]] as const;
    });
    const [copper, plastic] = heights.map(([from, now]) => from - now) as [number, number];
    expect(plastic).toBeGreaterThan(0.6);
    expect(copper).toBeLessThan(0.3);
    run(8);
    const magnet = named('Imán del cobre');
    // Baja, no se queda colgado.
    expect(magnet.transform.position[1] - game.poseOf(magnet.id)!.position[1]).toBeGreaterThan(
      0.65,
    );
  });

  it('el imán de arriba se queda flotando', async () => {
    const { game, run, named } = await setUp('levitar');
    game.setPhase('running');
    run(8);
    const [low, high] = ['Imán de abajo', 'Imán que flota'].map(
      (name) => game.poseOf(named(name).id)!.position[1],
    );
    expect(high! - low!).toBeGreaterThan(0.045);
    expect(high! - low!).toBeLessThan(0.3);
    expect(game.motionOf(named('Imán que flota').id).speed).toBeLessThan(0.05);
  });

  it('la aguja se desvía lo que dice la suma de los dos campos', async () => {
    const { game, world, run, named, read } = await setUp('oersted');
    run(1);
    expect(read('Brújula', 'heading')!).toBeLessThan(1);
    const [supply] = Object.values(world.entities).filter(({ type }) => type === 'electric.supply');
    game.sync({ ...world, controls: { [supply!.id]: 2 } });
    run(4);
    const amps = game.readingOf(named('Hilo').id)!.current;
    expect(Math.abs(amps)).toBeGreaterThan(5);
    // Del centro de la aguja al del hilo.
    const gap = named('Hilo').transform.position[1] - named('Brújula').transform.position[1];
    const field = (2e-7 * Math.abs(amps)) / gap;
    const expected = (Math.atan(field / 2.6e-5) * 180) / Math.PI;
    expect(Math.abs(read('Brújula', 'heading')! - expected)).toBeLessThan(3);
  });

  it('el electroimán levanta el acero, y lo suelta al apagarlo', async () => {
    const { game, world, run, named } = await setUp('electroiman');
    const [supply] = Object.values(world.entities).filter(({ type }) => type === 'electric.supply');
    const load = named('Acero');
    const rise = () => game.poseOf(load.id)!.position[1] - load.transform.position[1];
    game.setPhase('running');
    run(1);
    expect(Math.abs(rise())).toBeLessThan(0.002);
    game.sync({ ...world, controls: { [supply!.id]: 12 } });
    run(2);
    expect(rise()).toBeGreaterThan(0.007);
    game.sync({ ...world, controls: { [supply!.id]: 0 } });
    run(1);
    expect(rise()).toBeLessThan(0.003);
  });

  it('el motor gira con la tensión, y la dinamo da casi la misma', async () => {
    const { game, world, run, named, read } = await setUp('motor');
    run(4);
    const spin = game.outputSpin(named('Motor').id);
    expect(spin).toBeGreaterThan(30);
    expect(spin).toBeLessThan(400);
    const volts = Math.abs(read('Voltímetro', 'voltage')!);
    expect(volts).toBeGreaterThan(3);
    expect(volts).toBeLessThan(6);
    const [supply] = Object.values(world.entities).filter(({ type }) => type === 'electric.supply');
    game.sync({ ...world, controls: { [supply!.id]: 12 } });
    run(4);
    expect(game.outputSpin(named('Motor').id) / spin).toBeCloseTo(2, 0);
  });
});
