import { describe, expect, it } from 'vitest';
import { FlightControls, type Flown } from './FlightControls';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const plane = (changes: Partial<Flown> = {}): Flown => ({
  isPlane: true,
  grounded: 0,
  altitude: 50,
  course: { yaw: 0, pitch: 0 },
  ...changes,
});
const run = (
  controls: FlightControls,
  seconds: number,
  intent: Partial<typeof STILL>,
  { flown = plane(), view = { yaw: 0, pitch: 0 }, look = false } = {},
) => {
  let asked = controls.step(1 / 60, { ...STILL, ...intent }, flown, view, look);
  for (let i = 1; i < seconds * 60; i++)
    asked = controls.step(1 / 60, { ...STILL, ...intent }, flown, view, look);
  return asked;
};

describe('mandos de vuelo con el ratón', () => {
  it('el gas se queda donde se deja, y en el suelo, a cero, la tecla de atrás frena', () => {
    const controls = new FlightControls();
    controls.start(plane({ grounded: 3 }), 0);
    run(controls, 1, { forward: 1 });
    const left = controls.gas;
    expect(left).toBeGreaterThan(0.5);
    expect(run(controls, 3, {}).forward).toBe(left);
    const ground = { flown: plane({ grounded: 3 }) };
    expect(run(controls, 2, { forward: -1 }, ground).forward).toBe(-1);
    expect(run(controls, 1, { forward: -1 }).forward).toBe(0);
  });

  it('un coche con alas solo se lleva así mientras vuela', () => {
    const controls = new FlightControls();
    const car = (changes: Partial<Flown>) => plane({ isPlane: false, ...changes });
    expect(controls.wants(null)).toBe(false);
    expect(controls.wants(car({ grounded: 4, altitude: 0 }))).toBe(false);
    expect(controls.wants(car({ altitude: 0.5 }))).toBe(false);
    expect(controls.wants(car({ altitude: 3 }))).toBe(true);
    controls.start(car({}), 1);
    expect(controls.gas).toBe(1);
    expect(controls.wants(car({ altitude: 0.5 }))).toBe(true);
    expect(controls.wants(car({ grounded: 2 }))).toBe(false);
  });

  it('mirar alrededor no cambia adónde va, y al soltar la vista vuelve', () => {
    const controls = new FlightControls();
    controls.start(plane(), 1);
    const view = { yaw: 0.2, pitch: 0.1 };
    run(controls, 0.1, {}, { view, look: true });
    view.yaw = 2;
    expect(run(controls, 0.1, {}, { view, look: true }).aim).toEqual({ yaw: 0.2, pitch: 0.1 });
    run(controls, 0.1, {}, { view });
    expect(view).toEqual({ yaw: 0.2, pitch: 0.1 });
  });

  it('no deja apuntar tan de lado que el ala tape la vista', () => {
    const controls = new FlightControls();
    controls.start(plane(), 1);
    const view = { yaw: 2.5, pitch: 1.4 };
    run(controls, 0.1, {}, { view });
    expect(view.yaw).toBeCloseTo(0.8);
    expect(view.pitch).toBeCloseTo(0.45);
  });

  it('con las teclas, la vista acompaña al avión por el lado más corto', () => {
    const controls = new FlightControls();
    controls.start(plane(), 1);
    const view = { yaw: 3, pitch: 0 };
    run(controls, 2, { strafe: 1 }, { view, flown: plane({ course: { yaw: -3, pitch: 0 } }) });
    expect(view.yaw).toBeCloseTo(2 * Math.PI - 3, 2);
  });
});
