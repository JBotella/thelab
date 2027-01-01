import { describe, expect, it } from 'vitest';
import { craterDepth, fire, PROPELLANTS, soundIn, strikeShield, whippleLimit } from './gasGun';

const [hydrogen, helium, powder] = PROPELLANTS;
const SHIELD = { bumper: 0.001, gap: 0.1, wall: 0.003 };

describe('cañón de gas ligero', () => {
  it('con hidrógeno llega a varios km/s; con pólvora se queda en la mitad', () => {
    const speed = (gas: typeof hydrogen) => fire(gas!, 700e6, 0.0032).speed / 1000;
    // Los de la NASA con este calibre dan de 2 a 8 km/s.
    expect(speed(hydrogen)).toBeGreaterThan(5.5);
    expect(speed(hydrogen)).toBeLessThan(8);
    expect(speed(helium)).toBeLessThan(speed(hydrogen));
    expect(speed(powder)).toBeLessThan(speed(hydrogen) * 0.55);
    expect(speed(powder)).toBeGreaterThan(2);
    expect(soundIn(hydrogen!)).toBeGreaterThan(3 * soundIn(powder!));
  });

  it('1 cm de aluminio a 7 km/s deja un cráter de unos 2 cm', () => {
    expect(craterDepth(0.01, 7000) * 100).toBeCloseTo(2.07, 1);
  });

  it('el escudo de dos chapas para mejor a 7 km/s que a 3, y mejor que una sola igual de pesada', () => {
    expect(whippleLimit(SHIELD, 3000) * 1000).toBeCloseTo(2.1, 1);
    expect(whippleLimit(SHIELD, 7000) * 1000).toBeCloseTo(5.5, 0);
    expect(strikeShield(SHIELD, 0.0032, 7000).damage).toBe('cratered');
    expect(strikeShield(SHIELD, 0.0032, 3000).damage).toBe('holed');
    expect(strikeShield({ wall: 0.004 }, 0.0032, 7000).damage).toBe('holed');
  });
});
