import { afterEach, describe, expect, it } from 'vitest';
import { setUp, tearDown } from './testing/tableSetup';

afterEach(tearDown);

describe('la mesa de pilas y cristales', () => {
  it('sale el doble de hidrógeno que de oxígeno, y lo que dice Faraday', async () => {
    const { game, run, named, read } = await setUp('agua');
    game.setPhase('running');
    run(20);
    const amps = game.readingOf(named('Cuba').id)!.current;
    expect(amps).toBeCloseTo((12 - 1.8) / 8, 1);
    const hydrogen = read('Cuba', 'hydrogen')!;
    expect(hydrogen / read('Cuba', 'oxygen')!).toBeCloseTo(2, 5);
    // A 20 °C, un mol de gas son 24,05 L: I·t/2F, veinte veces más deprisa.
    expect(hydrogen / ((amps * 20 * 20 * 24_055) / (2 * 96_485))).toBeGreaterThan(0.97);
    expect(hydrogen / ((amps * 20 * 20 * 24_055) / (2 * 96_485))).toBeLessThan(1.03);
  });

  it('por debajo de 1,8 V no pasa nada', async () => {
    const { game, world, run, named, read } = await setUp('agua');
    game.setPhase('running');
    game.sync({ ...world, controls: { [named('Fuente').id]: 1.5 } });
    run(3);
    expect(read('Cuba', 'hydrogen')!).toBe(0);
  });

  it('tres pilas de cinc y cobre encienden un LED', async () => {
    const { game, run, named, read } = await setUp('pilas');
    game.setPhase('running');
    run(1);
    expect(game.readingOf(named('LED').id)!.current).toBeGreaterThan(0.01);
    // Al dar corriente, cada una cae un poco de sus 1,1 V.
    expect(read('Pila 1', 'voltage')!).toBeGreaterThan(0.5);
    expect(read('Pila 1', 'voltage')!).toBeLessThan(1.05);
    expect(read('Pila 1', 'eaten')!).toBeGreaterThan(0);
  });

  it('del vino del 12 % sale primero alcohol fuerte, y luego cada vez menos', async () => {
    const { run, read } = await setUp('destilar');
    run(8);
    expect(read('Destilador', 'out')!).toBeLessThan(0.1);
    const strengths: number[] = [];
    for (let i = 0; i < 40 && read('Destilador', 'out')! < 100; i++) {
      run(1);
      const out = read('Destilador', 'out')!;
      if (out > 3) strengths.push(read('Destilador', 'strength')!);
    }
    expect(strengths[0]!).toBeGreaterThan(50);
    expect(strengths[0]!).toBeLessThan(75);
    expect(strengths.at(-1)!).toBeLessThan(strengths[0]! - 10);
    // No se pierde nada por el camino.
    const { out, strength } = {
      out: read('Destilador', 'out')!,
      strength: read('Destilador', 'strength')!,
    };
    const kept = (250 - out) * (read('Destilador', 'kept')! / 100);
    expect((out * strength) / 100 + kept).toBeCloseTo(30, 0);
  });

  it('despacio salen pocos cristales y grandes; deprisa, muchos y pequeños', async () => {
    const { run, read } = await setUp('cristales');
    run(20);
    expect(read('Cobre despacio', 'grams')!).toBeCloseTo(61.8 - 32, 0);
    expect(read('Cobre deprisa', 'grams')!).toBeCloseTo(61.8 - 32, 0);
    const [slow, fast] = [read('Cobre despacio', 'size')!, read('Cobre deprisa', 'size')!];
    expect(slow / fast).toBeCloseTo(Math.cbrt(70 / 4), 1);
    // La sal necesita que el agua se vaya.
    expect(read('Sal que se evapora', 'grams')!).toBeLessThan(10);
    run(80);
    expect(read('Sal que se evapora', 'grams')!).toBeGreaterThan(20);
  });

  it('el papel separa el negro en tres colores, y el permanente no se mueve', async () => {
    const { run, read } = await setUp('tintas');
    run(0.2);
    expect(read('Papel negro', 'colors')).toBe(1);
    run(40);
    expect(read('Papel negro', 'front')!).toBeCloseTo(11.7, 0);
    expect(read('Papel negro', 'colors')).toBe(3);
    expect(read('Papel verde', 'colors')).toBe(2);
    expect(read('Papel permanente', 'highest')).toBe(0);
  });
});
