import { describe, expect, it } from 'vitest';
import { ramShare, Turbojet } from './Turbojet';

const model = { thrust: 3000, propellant: 20, length: 1, nozzle: -0.5, radius: 0.1 };
/** Tantos s a todo gas; lo que empuja al final. */
function run(jet: Turbojet, seconds: number, { asked = 1, air = 1.2, mach = 0 } = {}) {
  let thrust = 0;
  for (let i = 0; i < seconds * 60; i++) thrust = jet.step(1 / 60, asked, air, mach);
  return thrust;
}

describe('motor a reacción', () => {
  it('tarda en coger vueltas, y al cortarlo deja de empujar', () => {
    const jet = new Turbojet(model);
    expect(run(jet, 0.5)).toBeLessThan(800);
    expect(run(jet, 10)).toBeCloseTo(3000, -2);
    expect(run(jet, 0.1, { asked: 0 })).toBe(0);
    expect(jet.reading.pace).toBeGreaterThan(0.5);
    run(jet, 8, { asked: 0 });
    expect(jet.reading.pace).toBe(0);
  });

  it('gasta doce veces menos que un cohete, y se para al acabarse', () => {
    const jet = new Turbojet(model);
    run(jet, 5);
    const before = jet.propellant;
    run(jet, 10);
    const rocket = (3000 * 10) / 2000;
    expect(rocket / (before - jet.propellant)).toBeCloseTo(12.5, 0);
    jet.propellant = 0;
    expect(run(jet, 1)).toBe(0);
  });

  it('sin aire no funciona, y con menos empuja menos', () => {
    expect(run(new Turbojet(model), 10, { air: 0 })).toBe(0);
    expect(run(new Turbojet(model), 10, { air: 0.6 })).toBeCloseTo(1500, -2);
  });

  it('con la velocidad pierde un poco, luego gana, y pasado Mach 2 se ahoga', () => {
    expect(ramShare(0.4)).toBeLessThan(1);
    expect(ramShare(1.3)).toBeGreaterThan(1.2);
    expect(ramShare(2.2)).toBeLessThan(0.7);
    expect(ramShare(2.4)).toBe(0);
  });
});
