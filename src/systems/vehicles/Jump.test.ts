import { expect, it } from 'vitest';
import { Jump } from './Jump';

const TRACK = { x: 0, halfWidth: 6, lip: 100, ramp: 20 };
const DT = 1 / 60;
const FLOOR = 0.45;

/** Lanza una bola desde el borde, a `ahead` y `up` m/s; `bounces`: rebota sin apoyar ruedas. */
function launch(ahead: number, up: number, { bounces = false, upright = 1, x = 0 } = {}) {
  const jump = new Jump(TRACK);
  jump.step(DT, { position: [x, FLOOR, 60], airborne: false, speed: ahead, upright: 1 });
  let [y, z, rising, touched] = [FLOOR + 4, TRACK.lip, up, false];
  for (let i = 0; i < 60 * 12; i++) {
    const speed = Math.hypot(ahead, rising);
    const airborne = !touched || (bounces && y > FLOOR + 0.3);
    jump.step(DT, { position: [x, y, z], airborne, speed, upright: touched ? upright : 1 });
    z += ahead * DT;
    y += rising * DT;
    rising -= 9.81 * DT;
    if (y > FLOOR + (bounces ? 0.3 : 0)) continue;
    touched = true;
    y = FLOOR + (bounces ? 0.31 : 0);
    rising = bounces ? -rising * 0.5 : 0;
  }
  return jump.reading!;
}

it('mide lo que dice la parábola', () => {
  const { state, distance, time, height, clean } = launch(30, 10);
  // 4 + 10t − g·t²/2 = 0.
  const flight = (10 + Math.sqrt(100 + 2 * 9.81 * 4)) / 9.81;
  expect(state).toBe('done');
  expect(time).toBeCloseTo(flight, 1);
  expect(Math.abs(distance - 30 * flight)).toBeLessThan(1.5);
  expect(height).toBeCloseTo(4 + 100 / (2 * 9.81), 0);
  expect(clean).toBe(true);
});

it('acaba al primer golpe, aunque rebote sin tocar con las ruedas', () => {
  const plain = launch(30, 10);
  const bounced = launch(30, 10, { bounces: true });
  expect(Math.abs(bounced.distance - plain.distance)).toBeLessThan(2);
});

it('rozar la rampa con la cola al salir no es caer', () => {
  const jump = new Jump(TRACK);
  let [y, rising] = [FLOOR + 4, 14];
  for (let i = 0; i < 60 * 5; i++) {
    const z = TRACK.lip + 0.5 + i * 50 * DT;
    // En el tercer paso vuelve a tocar, y le da un empujón.
    const airborne = y > FLOOR && i !== 3;
    jump.step(DT, { position: [0, y, z], airborne, speed: 52, upright: 1 });
    if (i === 3) rising += 3;
    y = Math.max(FLOOR, y + rising * DT);
    rising -= 9.81 * DT;
  }
  expect(jump.reading!.distance).toBeGreaterThan(150);
});

it('si acaba volcado no es limpio', () => {
  expect(launch(30, 10, { upright: -0.9 }).clean).toBe(false);
});

it('caerse por el borde o pasar por fuera no es un salto', () => {
  expect(launch(1, 0).state).toBe('ready');
  expect(launch(30, 10, { x: 9 }).state).toBe('ready');
});
