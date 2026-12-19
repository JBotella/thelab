import { describe, expect, it } from 'vitest';
import { depthAt, profileSurface, profileVolume, radiusAt, type Profile } from './shell';

const CYLINDER: Profile = [
  [0.5, 0],
  [0.5, 2],
];
const FLASK: Profile = [
  [1, 0],
  [0.2, 1],
  [0.2, 1.5],
];

describe('recipientes redondos', () => {
  it('un cilindro mide lo que debe', () => {
    expect(profileVolume(CYLINDER)).toBeCloseTo(Math.PI / 2, 9);
    expect(depthAt(CYLINDER, 0.25)).toBeCloseTo(0.5, 9);
    expect(profileSurface(CYLINDER, 1)).toBeCloseTo(Math.PI * (0.5 + 1), 9);
  });

  it.each([0, 0.1, 0.5, 0.9, 0.99, 1])('lleno al %d, el nivel encierra ese volumen', (fraction) => {
    const depth = depthAt(FLASK, fraction);
    expect(profileVolume(FLASK, depth) / profileVolume(FLASK)).toBeCloseTo(fraction, 9);
  });

  it('la mitad del líquido de un matraz queda abajo, donde es ancho', () => {
    expect(depthAt(FLASK, 0.5)).toBeLessThan(0.3);
    expect(radiusAt(FLASK, 0.5)).toBeCloseTo(0.6, 9);
    expect(radiusAt(FLASK, 5)).toBe(0.2);
  });
});
