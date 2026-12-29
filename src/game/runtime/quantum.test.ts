import { afterEach, describe, expect, it } from 'vitest';
import { withEntities } from '@/editor/history';
import { setUp, tearDown } from './testing/tableSetup';

afterEach(tearDown);

describe('la mesa de física moderna', () => {
  it('el papel para los alfa, el aluminio los beta y el plomo, a medias, los gamma', async () => {
    const { game, world, run, named, read } = await setUp('rayos');
    const rates = (params: Record<string, number>) => {
      const shields = ['alfa', 'beta', 'gamma'].map((ray) => {
        const shield = named(`Pantalla ${ray}`);
        return { ...shield, params: { ...shield.params, ...params } };
      });
      game.sync(withEntities(world, shields));
      run(0.5);
      const before = ['alfa', 'beta', 'gamma'].map((ray) => read(`Geiger ${ray}`, 'total')!);
      run(12);
      return ['alfa', 'beta', 'gamma'].map(
        (ray, i) => (read(`Geiger ${ray}`, 'total')! - before[i]!) / 12,
      );
    };
    const paper = rates({ material: 0, millimetres: 0.1 });
    // Algo le llega de la fuente beta de al lado.
    expect(paper[0]!).toBeLessThan(5);
    expect(paper[1]!).toBeGreaterThan(50);
    expect(paper[2]!).toBeGreaterThan(3);
    const aluminium = rates({ material: 1, millimetres: 6 });
    expect(aluminium[1]!).toBeLessThan(1.5);
    expect(aluminium[2]!).toBeGreaterThan(paper[2]! * 0.6);
    const paperless = named('Pantalla alfa');
    const [px, , pz] = paperless.transform.position;
    const away = { ...paperless.transform, position: [px, 7, pz] as const };
    game.sync(withEntities(world, [{ ...paperless, transform: away }]));
    run(0.5);
    const before = read('Geiger alfa', 'total')!;
    run(2);
    expect((read('Geiger alfa', 'total')! - before) / 2).toBeGreaterThan(300);
    const lead = rates({ material: 2, millimetres: 40 });
    expect(lead[2]!).toBeLessThan(paper[2]! * 0.4);
  });

  it('el protactinio marca la mitad cada 70 segundos, y se puede preparar otro', async () => {
    const { game, run, named, read } = await setUp('mitad');
    const count = () => {
      const before = read('Geiger', 'total')!;
      run(6);
      return (read('Geiger', 'total')! - before) / 6;
    };
    run(0.1);
    const start = count();
    run(64);
    const later = count();
    expect(later / start).toBeGreaterThan(0.43);
    expect(later / start).toBeLessThan(0.57);
    game.press(named('Fuente').id);
    run(0.1);
    game.press(null);
    expect(read('Fuente', 'age')!).toBeLessThan(0.2);
    expect(count() / start).toBeGreaterThan(0.9);
  });

  it('la cámara con americio enseña muchos más rastros que la vacía', async () => {
    const { run, read } = await setUp('niebla');
    run(15);
    expect(read('Cámara vacía', 'rate')!).toBeGreaterThan(50);
    expect(read('Cámara', 'rate')!).toBeGreaterThan(read('Cámara vacía', 'rate')! * 3);
  });

  it('los fotones forman franjas, salvo si se mira por dónde pasan', async () => {
    const { game, run, named } = await setUp('rendijas');
    run(25);
    /** Cuánto cambia la cuenta entre el centro de una franja y su hueco. */
    const contrast = (name: string) => {
      const { points } = game.gaugeOf(named(name).id)!.curve!;
      const near = (mm: number) =>
        points
          .filter(([x]) => Math.abs(Math.abs(x) - mm) < 0.8)
          .reduce((sum, [, n]) => sum + n, 0) /
        points.filter(([x]) => Math.abs(Math.abs(x) - mm) < 0.8).length;
      return near(3.25) / near(0);
    };
    expect(contrast('Sin mirar')).toBeLessThan(0.25);
    expect(contrast('Mirando')).toBeGreaterThan(0.75);
  });

  it('el cesio suelta electrones con luz de menos de 590 nm, haya la luz que haya', async () => {
    const { game, world, run, named, read } = await setUp('fotoelectrico');
    const cell = named('Célula');
    const current = (nanometres: number, light: number) => {
      const lit = withEntities(world, [{ ...cell, params: { ...cell.params, light } }]);
      game.sync({ ...lit, controls: { [cell.id]: nanometres } });
      run(0.1);
      return read('Célula', 'current')!;
    };
    expect(current(600, 100)).toBe(0);
    expect(current(580, 5)).toBeGreaterThan(0);
    expect(read('Célula', 'spare')!).toBeCloseTo(1239.84 / 580 - 2.1, 3);
  });
});
