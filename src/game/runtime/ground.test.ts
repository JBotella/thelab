import { afterEach, describe, expect, it } from 'vitest';
import { setUp, tearDown } from './testing/tableSetup';

afterEach(tearDown);

describe('la prensa', () => {
  it('rompe el hormigón con 3 MPa si lo estira, y con 35 si lo aplasta', async () => {
    const { game, run, named, read } = await setUp('hormigon');
    run(8);
    expect(game.gaugeOf(named('Estirado').id)!.status).toContain('Rota');
    expect(read('Estirado', 'most')!).toBeCloseTo(3, 1);
    expect(read('Aplastado', 'most')!).toBeCloseTo(35, 0);
  });

  it('el acero se estira mucho antes de partirse, y el metacrilato salta', async () => {
    const { game, run, named, read } = await setUp('estirar');
    run(30);
    expect(read('Acero', 'most')!).toBeCloseTo(410, -1);
    expect(read('Acero', 'strain')!).toBeCloseTo(25, 0);
    expect(read('Metacrilato', 'strain')!).toBeLessThan(3);
    // De 410 MPa en 78,5 mm²: 32 kN.
    expect(game.gaugeOf(named('Acero').id)!.curve!.points.length).toBeGreaterThan(50);
  });
});

describe('la mesa vibratoria', () => {
  it('se mueve lo que se le pide, y arrastra lo que lleva sujeto', async () => {
    const { game, world, run, named, read } = await setUp('pisos');
    const table = named('Mesa vibratoria');
    game.sync({ ...world, running: [table.id], controls: { [table.id]: 0.5 } });
    let [most, apart] = [0, 0];
    for (let i = 0; i < 300; i++) {
      run(1 / 60);
      const at = (name: string) =>
        game.poseOf(named(name).id)!.position[0] - named(name).transform.position[0];
      most = Math.max(most, Math.abs(at('Mesa vibratoria')));
      apart = Math.max(apart, Math.abs(at('Diez pisos') - at('Mesa vibratoria')));
    }
    expect(most).toBeGreaterThan(0.042);
    expect(most).toBeLessThan(0.047);
    expect(apart).toBeLessThan(1e-3);
    expect(read('Mesa vibratoria', 'peak')!).toBeCloseTo((0.045 * Math.PI ** 2) / 9.81, 2);
    // Al pararla vuelve a su sitio con el resto.
    expect(game.poseOf(table.id)!.position[1]).toBeCloseTo(table.transform.position[1], 3);
  });

  it('a 1 Hz cae el edificio alto, y a 3,3 el bajo', async () => {
    for (const [frequency, falls, stands] of [
      [1, 'Diez pisos', 'Tres pisos'],
      [3.3, 'Tres pisos', 'Diez pisos'],
    ] as const) {
      const { game, world, run, named } = await setUp('pisos');
      const { id } = named('Mesa vibratoria');
      game.sync({ ...world, running: [id], controls: { [id]: frequency } });
      run(18);
      expect(game.gaugeOf(named(falls).id)!.status).toBe('Se ha caído');
      expect(game.gaugeOf(named(stands).id)!.status).toBeUndefined();
      tearDown();
    }
  });

  it('el contrapeso salva al edificio', async () => {
    const { game, run, named } = await setUp('contrapeso');
    run(25);
    expect(game.gaugeOf(named('Sin contrapeso').id)!.status).toBe('Se ha caído');
    expect(game.gaugeOf(named('Con contrapeso').id)!.status).toBeUndefined();
  });

  it('sacude lo que lleva encima aunque solo se encienda ella', async () => {
    const { game, world, run, named } = await setUp('temblor');
    const { id } = named('Mesa vibratoria');
    game.sync({ ...world, running: [id], controls: { [id]: 2.4 } });
    expect(game.isActive(named('Bloque 5').id)).toBe(false);
    run(0.1);
    // Lo que ha despertado lo apunta en el laboratorio quien dibuja.
    const running = [id, ...game.takeStirred()];
    game.sync({ ...world, running, controls: { [id]: 2.4 } });
    for (const name of ['Bloque 1', 'Bloque 5', 'Escalón 3'])
      expect(game.isActive(named(name).id)).toBe(true);
    run(9);
    const { position } = named('Bloque 5').transform;
    expect(position[1] - game.poseOf(named('Bloque 5').id)!.position[1]).toBeGreaterThan(0.1);
  });

  it('un terremoto tira la torre de bloques, la pirámide aguanta y el sismógrafo lo dibuja', async () => {
    const { game, run, named, read } = await setUp('temblor');
    game.setPhase('running');
    run(9);
    const fallen = (name: string) =>
      named(name).transform.position[1] - game.poseOf(named(name).id)!.position[1];
    expect(fallen('Bloque 5')).toBeGreaterThan(0.1);
    expect(fallen('Escalón 3')).toBeLessThan(0.05);
    expect(read('Sismógrafo', 'most')!).toBeGreaterThan(10);
  });
});
