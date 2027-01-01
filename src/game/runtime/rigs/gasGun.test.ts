import { describe, expect, it } from 'vitest';
import { soundIn, PROPELLANTS } from '@/systems/ballistics/gasGun';
import { GasGun } from './GasGun';

const shoot = (...acts: readonly string[]) => {
  const rig = new GasGun();
  for (const command of [...acts, 'fire']) rig.act(command);
  for (let i = 0; i < 60; i++) rig.step(1 / 60);
  return rig.read().verdict;
};

describe('hipervelocidad', () => {
  it('el escudo para la bolita con hidrógeno, y no con pólvora, que la manda más despacio', () => {
    expect(shoot()).toMatch(/Parada: la primera chapa/);
    expect(shoot('gas', 'gas')).toMatch(/demasiado despacio/);
  });

  it('una sola chapa igual de pesada no la para, y el bloque sí', () => {
    expect(shoot('target')).toMatch(/de lado a lado/);
    expect(shoot('target', 'target')).toMatch(/cráter de \d/);
  });

  it('la nota dice la verdad: el sonido va más de 3 veces más rápido en el hidrógeno', () => {
    expect(soundIn(PROPELLANTS[0]!) / soundIn(PROPELLANTS[2]!)).toBeGreaterThan(3);
  });
});
