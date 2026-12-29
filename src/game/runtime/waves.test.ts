import { afterEach, describe, expect, it } from 'vitest';
import { setUp, tearDown } from './testing/tableSetup';

afterEach(tearDown);

describe('la mesa de ondas', () => {
  it('un diapasón hace sonar al que tiene su misma nota, y al otro no', async () => {
    const { game, run, named, read } = await setUp('simpatia');
    run(0.5);
    expect(read('Micrófono', 'level')!).toBe(0);
    game.press(named('Diapasón A').id);
    run(0.2);
    game.press(null);
    expect(read('Diapasón A', 'swing')!).toBeGreaterThan(90);
    expect(read('Micrófono', 'level')!).toBeGreaterThan(50);
    run(3);
    expect(read('Diapasón igual', 'swing')!).toBeGreaterThan(15);
    expect(read('Diapasón distinto', 'swing')!).toBeLessThan(1);
    run(60);
    expect(read('Micrófono', 'level')!).toBeLessThan(35);
  });

  it('440 y 443 Hz juntos laten tres veces por segundo', async () => {
    const { game, run, named, read } = await setUp('batidos');
    for (const pitch of [440, 443]) {
      game.press(named(`Diapasón de ${pitch}`).id);
      run(0.1);
    }
    game.press(null);
    const levels: number[] = [];
    for (let i = 0; i < 180; i++) {
      run(1 / 60);
      levels.push(read('Micrófono', 'level')!);
    }
    const dips = levels.filter(
      (level, i) => i > 1 && i < 178 && level < levels[i - 1]! && level <= levels[i + 1]!,
    );
    expect(dips.length).toBeGreaterThanOrEqual(8);
    expect(dips.length).toBeLessThanOrEqual(10);
  });

  it('el tubo resuena con un cuarto de onda y con tres', async () => {
    const { game, world, run, named, read } = await setUp('tubo');
    const { id } = named('Tubo');
    const heard = (percent: number) => {
      game.sync({ ...world, controls: { ...world.controls, [id]: percent } });
      run(0.2);
      return read('Tubo', 'gain')!;
    };
    const all = Array.from({ length: 96 }, (_, i) => heard(i + 5));
    const peaks = all.flatMap((gain, i) =>
      gain > 8 && gain > (all[i - 1] ?? 0) && gain >= (all[i + 1] ?? 0) ? [(i + 5) * 0.008] : [],
    );
    expect(peaks).toHaveLength(2);
    // Dos veces la distancia entre los dos es la onda entera.
    expect(Math.abs((2 * (peaks[1]! - peaks[0]!) * 440) / 343.2 - 1)).toBeLessThan(0.05);
  });

  it('los altavoces se anulan donde uno llega a contrapié del otro', async () => {
    const { game, world, run, named, read } = await setUp('silencio');
    run(0.5);
    const both = read('Micrófono', 'level')!;
    game.sync({
      ...world,
      controls: { ...world.controls, [named('Altavoz izquierdo').id]: 0 },
    });
    run(0.5);
    // Con uno solo se oye más que con los dos.
    expect(read('Micrófono', 'level')!).toBeGreaterThan(both + 6);
  });

  it('al girar, el tono del altavoz sube y baja', async () => {
    const { run, read } = await setUp('doppler');
    run(4);
    const pitches: number[] = [];
    for (let i = 0; i < 90; i++) {
      run(1 / 60);
      pitches.push(read('Micrófono', 'frequency')!);
    }
    // 180 rpm a 38 cm del eje son 7,2 m/s: un 2 % arriba y abajo.
    expect(Math.max(...pitches)).toBeGreaterThan(507);
    expect(Math.max(...pitches)).toBeLessThan(515);
    expect(Math.min(...pitches)).toBeLessThan(493);
    expect(Math.min(...pitches)).toBeGreaterThan(485);
  });

  it('sin aire no se oye nada', async () => {
    const { game, world, run, read } = await setUp('silencio');
    game.sync({ ...world, simulation: { ...world.simulation, air: 0 } });
    run(0.5);
    expect(read('Micrófono', 'level')!).toBe(0);
  });
});
