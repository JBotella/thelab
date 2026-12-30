import { describe, expect, it } from 'vitest';
import type { Flown } from './FlightControls';
import { StickControls } from './StickControls';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const flown = (grounded: number, pitch = 0): Flown => ({
  isPlane: true,
  grounded,
  altitude: grounded ? 0 : 50,
  course: { yaw: 0, pitch },
});

describe('palanca de avión', () => {
  it('el ratón la mueve, y vuelve sola al centro', () => {
    const lever = new StickControls();
    lever.push(0.5, -0.4);
    const { stick } = lever.step(1 / 60, STILL, flown(0), 0);
    expect(stick!.roll).toBeCloseTo(0.5);
    expect(stick!.pitch).toBeCloseTo(-0.4);
    for (let i = 0; i < 120; i++) lever.step(1 / 60, STILL, flown(0), 0);
    expect(lever.step(1 / 60, STILL, flown(0), 0).stick).toMatchObject({ roll: 0, pitch: 0 });
    lever.push(9, 9);
    expect([lever.x, lever.y]).toEqual([1, 1]);
  });

  it('centrada mantiene la pendiente que llevaba al soltarla', () => {
    const lever = new StickControls();
    lever.push(0, 0.5);
    lever.step(1 / 60, STILL, flown(0, 0.1), 0);
    lever.y = 0;
    expect(lever.step(1 / 60, STILL, flown(0, 0.3), 0).stick!.held).toBe(0.3);
    expect(lever.step(1 / 60, STILL, flown(0, 0.2), 0).stick!.held).toBe(0.3);
  });

  it('el gas se queda puesto, el timón gira la rueda, y sin gas la tecla de atrás frena', () => {
    const lever = new StickControls();
    for (let i = 0; i < 60; i++) lever.step(1 / 60, { ...STILL, forward: 1 }, flown(3), 0);
    const asked = lever.step(1 / 60, STILL, flown(3), -1);
    expect(asked.forward).toBeCloseTo(0.7);
    expect(asked.strafe).toBe(-1);
    for (let i = 0; i < 60; i++) lever.step(1 / 60, { ...STILL, forward: -1 }, flown(3), 0);
    expect(lever.step(1 / 60, { ...STILL, forward: -1 }, flown(3), 0).forward).toBe(-1);
  });
});
