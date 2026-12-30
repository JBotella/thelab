import { describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import {
  airRoar,
  buffetAt,
  leftBehind,
  machAngle,
  machDrag,
  SonicBooms,
  soundSpeed,
  vaporAt,
} from './sonic';

const SOUND = 343;
const DT = 1 / 60;

/** Algo que pasa a lo largo de Z a esa velocidad: s en los que se oye, y z donde estaba. */
function listen(speedAt: (time: number) => number, ear: Vec3, from = -1000) {
  const booms = new SonicBooms();
  const found: { time: number; z: number }[] = [];
  let z = from;
  for (let time = 0; time < 12; time += DT) {
    const speed = speedAt(time);
    z += speed * DT;
    const mover = { id: 'a', position: [0, 0, z] as const, velocity: [0, 0, speed] as const };
    const heard = booms.step(DT, [{ ...mover, reach: 1.5 }], ear, SOUND);
    for (let i = 0; i < heard.booms.length; i++) found.push({ time, z });
  }
  return found;
}

describe('barrera del sonido', () => {
  it('el sonido va a 343 m/s a 20 °C, y más despacio con frío', () => {
    expect(soundSpeed(20)).toBeCloseTo(343.2, 0);
    expect(soundSpeed(-50)).toBeLessThan(300);
  });

  it('el aire frena más cerca de Mach 1 que antes y que mucho después', () => {
    expect(machDrag(0.5)).toBe(1);
    expect(machDrag(1.05)).toBeCloseTo(2.2);
    expect(machDrag(1.0499)).toBeCloseTo(machDrag(1.0501), 2);
    expect(machDrag(3)).toBeLessThan(1.5);
  });

  it('la niebla sale solo al cruzarla, y la onda se cierra al correr más', () => {
    expect([vaporAt(0.9), vaporAt(1), vaporAt(1.2)]).toEqual([0, 1, 0]);
    expect(machAngle(2)).toBeCloseTo(Math.PI / 6);
  });

  it('se oye una vez, cuando ya ha pasado, y más tarde cuanto más lejos', () => {
    const [near, ...rest] = listen(() => 2 * SOUND, [50, 0, 0]);
    expect(rest).toEqual([]);
    // El cono de Mach 2 llega a 50 m cuando va 50·√3 m por delante.
    expect(near!.z).toBeGreaterThan(50 * Math.sqrt(3) - 1);
    expect(near!.z).toBeLessThan(50 * Math.sqrt(3) + 13);
    expect(listen(() => 2 * SOUND, [200, 0, 0])[0]!.time).toBeGreaterThan(near!.time);
  });

  it('a quien se queda detrás le llega lo que tarda el sonido en volver', () => {
    const ear: Vec3 = [0, 0, -1010];
    const [boom, ...rest] = listen((time) => time * 100, ear);
    expect(rest).toEqual([]);
    // Pasa de Mach 1 a los 3,43 s, a unos 598 m de él.
    expect(boom!.time).toBeCloseTo(3.43 + 598 / SOUND, 1);
  });

  it('por debajo de Mach 1 no hay estampido, y rondándolo no se repite', () => {
    const around = listen((time) => SOUND * (1 + 0.02 * Math.sin(time * 5)), [0, 0, -1010]);
    expect(around).toHaveLength(1);
    expect(listen(() => 0.95 * SOUND, [20, 0, 0])).toEqual([]);
  });

  it('si frena antes de llegar, la onda sigue y llega igual', () => {
    const [boom, ...rest] = listen((time) => (time < 1 ? 1.5 * SOUND : 0), [0, 0, 500]);
    expect(rest).toEqual([]);
    expect(boom!.time).toBeCloseTo(1 + (1500 - 1.5 * SOUND) / SOUND, 1);
  });

  it('quien va dentro no lo oye: la onda viaja con él', () => {
    const booms = new SonicBooms();
    let count = 0;
    for (let i = 0; i < 300; i++) {
      const at = [0, 0, i * 8] as const;
      const mover = { id: 'a', position: at, velocity: [0, 0, 200 + i * 2] as const, reach: 1.5 };
      count += booms.step(DT, [mover], [0, 1, i * 8 + 0.3], SOUND).booms.length;
    }
    expect(count).toBe(0);
  });

  it('dentro tiembla al llegar a Mach 1 y luego se calma, y lo de detrás deja de oírse', () => {
    expect(buffetAt(0.8)).toBe(0);
    expect(buffetAt(1)).toBeCloseTo(1);
    expect(buffetAt(1.2)).toBeLessThan(0.1);
    expect(airRoar(1)).toBeGreaterThan(airRoar(1.2));
    expect(airRoar(0.1)).toBeLessThan(0.01);
    expect([leftBehind(0.98), leftBehind(1.05)]).toEqual([0, 1]);
  });
});
