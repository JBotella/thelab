import { describe, expect, it } from 'vitest';
import { COLUMNS, ROWS, RippleTank, WAVE_SPEED } from './RippleTank';
import { stringPitch, tubeGain, tubePitch } from './resonance';
import { decibels, hear, mix, soundSpeed, together, type Tone } from './sound';

const tone = (over: Partial<Tone> = {}): Tone => ({
  id: 'a',
  position: [0, 0, 0],
  velocity: [0, 0, 0],
  frequency: 440,
  strength: 0.2,
  phase: 0,
  ...over,
});
const STILL = [0, 0, 0] as const;

describe('el sonido', () => {
  it('va a 343 m/s a 20 °C, y pierde 6 dB cada vez que se dobla la distancia', () => {
    expect(soundSpeed(20)).toBeCloseTo(343.2, 0);
    const at = (x: number) => decibels(together(hear([tone()], [x, 0, 0], STILL, 343)));
    expect(at(1) - at(2)).toBeCloseTo(6.02, 1);
  });

  it('sube de tono al acercarse y baja al alejarse', () => {
    const heard = (vx: number) =>
      hear([tone({ velocity: [vx, 0, 0] })], [100, 0, 0], STILL, 343)[0]!.frequency;
    // Una sirena de 440 Hz a 100 km/h.
    expect(heard(27.8)).toBeCloseTo((440 * 343) / (343 - 27.8), 1);
    expect(heard(-27.8)).toBeCloseTo((440 * 343) / (343 + 27.8), 1);
  });

  it('dos altavoces iguales se anulan donde llegan a contrapié', () => {
    const half = 343 / 440 / 2;
    const pair = [tone(), tone({ id: 'b', position: [-half, 0, 0] })];
    const far = mix(hear(pair, [40, 0, 0], STILL, 343));
    expect(far).toHaveLength(1);
    expect(far[0]!.peak).toBeLessThan(0.0002);
    const same = mix(hear([tone(), tone({ id: 'b' })], [40, 0, 0], STILL, 343));
    expect(same[0]!.peak).toBeCloseTo(0.01, 4);
  });
});

describe('las resonancias', () => {
  it('una cuerda de guitarra da su nota', () => {
    // Primera cuerda: 0,4 g/m, 0,65 m y unos 73 N dan un mi de 330 Hz.
    expect(stringPitch(0.65, 73.4, 0.4)).toBeCloseTo(330, -1);
  });

  it('en un tubo tapado caben un cuarto de onda y tres, no dos', () => {
    const at = (nth: number) => tubeGain(tubePitch(0.4, 0.02, 343, nth), 0.4, 0.02, 343);
    expect(at(1)).toBeGreaterThan(15);
    expect(at(2)).toBeGreaterThan(15);
    expect(tubeGain(tubePitch(0.4, 0.02, 343) * 2, 0.4, 0.02, 343)).toBeLessThan(1.1);
  });
});

describe('la cubeta de ondas', () => {
  /** Celdas entre crestas a lo largo de la fila del medio. */
  const wave = (tank: RippleTank, from: number, to: number) => {
    const row = (ROWS / 2) * COLUMNS;
    const zeros: number[] = [];
    for (let x = from; x < to; x++) {
      const [a, b] = [tank.height[row + x]!, tank.height[row + x + 1]!];
      if (a < 0 && b >= 0) zeros.push(x - a / (b - a));
    }
    return (zeros.at(-1)! - zeros[0]!) / (zeros.length - 1);
  };
  const run = (tank: RippleTank, seconds: number, frequency: number) => {
    for (let i = 0; i < seconds * 60; i++) tank.step(1 / 60, frequency);
  };

  it('las crestas están a v/f, y más juntas donde hay menos agua', () => {
    const tank = new RippleTank('plane', 0.004);
    run(tank, 4, 6);
    expect((wave(tank, 25, 120) * 0.004) / (WAVE_SPEED / 6)).toBeCloseTo(1, 1);
    const shelf = new RippleTank('shelf', 0.004);
    run(shelf, 5, 5);
    expect(wave(shelf, 90, 130)).toBeLessThan(wave(shelf, 20, 78) * 0.8);
  });

  it('no se dispara, y al parar la fuente el agua se calma', () => {
    const tank = new RippleTank('slits', 0.004);
    run(tank, 6, 8);
    expect(Math.max(...tank.height)).toBeLessThan(4);
    run(tank, 12, 0);
    expect(Math.max(...tank.height.map(Math.abs))).toBeLessThan(0.1);
  });

  it('detrás de dos rendijas hay sitios en calma y sitios con olas', () => {
    const tank = new RippleTank('slits', 0.004);
    run(tank, 4, 6);
    const most = new Float32Array(ROWS);
    for (let i = 0; i < 30; i++) {
      tank.step(1 / 60, 6);
      for (let y = 0; y < ROWS; y++)
        most[y] = Math.max(most[y]!, Math.abs(tank.height[y * COLUMNS + 100]!));
    }
    const inside = [...most.slice(22, 78)];
    expect(Math.max(...inside) / Math.min(...inside)).toBeGreaterThan(3);
    // En el centro, siempre refuerzo.
    expect(most[50]! / Math.max(...inside)).toBeGreaterThan(0.7);
  });
});
