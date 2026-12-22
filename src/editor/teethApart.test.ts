import { describe, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { alignGear, keepTeethApart, teethClash } from './gearing';

const gear = (x: number, turn = 0, params = {}) =>
  createEntity('mechanics.gear', {
    transform: { position: [x, 1, 0] as Vec3, rotation: quatFromEuler(0, turn, 0) },
    params: { teeth: 16, module: 0.02, height: 0.1, ...params },
  });
const worldOf = (...pieces: EntityRecord[]): WorldDocument => ({
  id: 'prueba',
  name: 'Prueba',
  schemaVersion: 8,
  simulation: { gravity: [0, -9.81, 0] },
  running: [],
  controls: {},
  programs: {},
  entities: Object.fromEntries(pieces.map((piece) => [piece.id, piece])),
  connections: {},
});
/** Distancia exacta entre dos de 16 dientes. */
const EXACT = 0.32;

describe('dientes que no se meten unos en otros', () => {
  const still = gear(0);

  it('distingue un diente en un hueco de un diente contra otro', () => {
    expect(teethClash(gear(EXACT, Math.PI / 16), still)).toBe(false);
    expect(teethClash(gear(EXACT), still)).toBe(true);
    expect(teethClash(gear(1), still)).toBe(false);
  });

  it('demasiado cerca, o con dientes de otro tamaño, también se meterían al girar', () => {
    expect(teethClash(gear(EXACT - 0.01, Math.PI / 16), still)).toBe(true);
    const other = alignGear(gear(0.38, 0, { module: 0.028 }), [still], 'turn');
    expect(teethClash(other, still)).toBe(true);
  });

  it('al girar uno que ya encaja, vuelve a poner sus dientes en los huecos', () => {
    const fitted = gear(EXACT, Math.PI / 16);
    const before = worldOf(still, fitted);
    const turned = { ...fitted, transform: gear(EXACT, 0.3).transform };
    const after = keepTeethApart(before, worldOf(still, turned))!;
    expect(teethClash(after.entities[fitted.id]!, still)).toBe(false);
  });

  it('no deja acercarlo hasta que se metan', () => {
    const fitted = gear(EXACT, Math.PI / 16);
    const closer = { ...fitted, transform: gear(EXACT - 0.02, Math.PI / 16).transform };
    expect(keepTeethApart(worldOf(still, fitted), worldOf(still, closer))).toBeNull();
  });
});
