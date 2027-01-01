import { describe, expect, it } from 'vitest';
import { Cyclotron } from './Cyclotron';

const fire = (acts: readonly string[], seconds = 7.5) => {
  const rig = new Cyclotron();
  for (const command of [...acts, 'start']) rig.act(command);
  for (let i = 0; i < seconds * 60; i++) rig.step(1 / 60);
  return rig;
};

describe('ciclotrón del laboratorio', () => {
  it('los protones salen hacia el blanco, y el panel dice con qué energía', () => {
    const rig = fire([]);
    expect(rig.hasHit).toBe(true);
    expect(rig.read().verdict).toMatch(/Salen con 7,\d MeV.*PET/);
    // Salen por el lado del blanco.
    expect(rig.path.at(-1)![1]).toBeLessThan(0);
  });

  it('con 0,8 T se pierden, y bajando un poco la frecuencia salen', () => {
    expect(fire(['field']).read().verdict).toMatch(/perdido el paso/);
    expect(fire(['field', 'tune']).hasHit).toBe(true);
  });

  it('al rato se apaga, y cambiar algo borra el disparo', () => {
    expect(fire([], 13).age).toBeNull();
    const rig = fire([]);
    rig.act('kind');
    expect(rig.path).toEqual([]);
    expect(rig.read().verdict).toBeUndefined();
  });
});
