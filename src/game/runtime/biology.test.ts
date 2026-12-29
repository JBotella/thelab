import { afterEach, describe, expect, it } from 'vitest';
import { setUp, tearDown } from './testing/tableSetup';

afterEach(tearDown);

describe('la mesa de biología', () => {
  it('cada objetivo enseña menos trozo, y más grande', async () => {
    const { game, world, run, named, read } = await setUp('celulas');
    const { id } = named('Cebolla');
    const seen = [0, 1, 2, 3].map((objective) => {
      game.sync({ ...world, controls: { [id]: objective } });
      run(0.1);
      return [read('Cebolla', 'power'), read('Cebolla', 'field')];
    });
    expect(seen).toEqual([
      [40, 4500],
      [100, 1800],
      [400, 450],
      [1000, 180],
    ]);
  });

  it('en la nevera no crecen, y en el cuerpo se llena la placa', async () => {
    const { run, read } = await setUp('nevera');
    run(9);
    // Cuatro horas y media a 37 °C: unas trece duplicaciones.
    const doubled = Math.log2(read('Cuerpo', 'count')! / 100);
    expect(doubled).toBeCloseTo((4.5 * 60) / read('Cuerpo', 'double')!, 0);
    expect(read('Nevera', 'count')).toBe(100);
    expect(read('Cocina', 'count')!).toBeGreaterThan(100);
    expect(read('Cocina', 'count')!).toBeLessThan(read('Cuerpo', 'count')! / 50);
    run(16);
    expect(read('Cuerpo', 'count')!).toBeGreaterThan(1.9e9);
  });

  it('la planta a oscuras se estira y muere; con luz crece', async () => {
    const { game, run, named, read } = await setUp('semillas');
    run(4.5);
    expect(read('A oscuras', 'height')!).toBeGreaterThan(read('Con luz', 'height')!);
    run(16);
    expect(game.gaugeOf(named('A oscuras').id)!.status).toContain('Ha muerto');
    expect(read('Con luz', 'height')!).toBeGreaterThan(30);
    expect(read('Girasol', 'height')!).toBeGreaterThan(read('Con luz', 'height')!);
  });

  it('sin CO₂ no hay burbujas, y con más luz salen más', async () => {
    const { game, world, run, named, read } = await setUp('elodea');
    run(10);
    const some = read('Elodea', 'rate')!;
    expect(some).toBeGreaterThan(10);
    expect(read('Sin CO₂', 'rate')!).toBeLessThan(0.1);
    game.sync({ ...world, controls: { [named('Elodea').id]: 100 } });
    run(10);
    expect(read('Elodea', 'rate')!).toBeGreaterThan(some);
  });
});
