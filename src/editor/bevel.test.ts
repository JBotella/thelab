import { expect, it } from 'vitest';
import { quatFromEuler, type Quat, type Vec3 } from '@/core/math';
import { createEntity } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { bevelContact } from '@/systems/mechanics/transmission';
import { placePart } from './mounting';

const axle = (position: Vec3, rotation: Quat) =>
  createEntity('mechanics.axle', {
    anchored: true,
    params: { radius: 0.03, height: 1 },
    transform: { position, rotation },
  });
const put = (target: EntityRecord, point: Vec3, entities: EntityRecord[]) =>
  placePart(
    createEntity('mechanics.bevel'),
    { target, point, normal: [0, 1, 0] },
    { yaw: 0, grid: null },
    entities,
  ).entity;

it('un cónico se desliza por su eje hasta engranar con otro en ángulo recto', () => {
  const upright = axle([0, 0.5, 0], [0, 0, 0, 1]);
  const first = put(upright, [0, 0.6, 0], [upright]);
  const [y] = [first.transform.position[1]];
  // Radio donde tocan los dientes: 16 · 0,04 / 2 − 0,1 / 2.
  const radius = 0.27;
  // Eje horizontal a la altura justa, que apunta hacia el primero.
  const lying = axle([0.7, y + radius, 0], quatFromEuler(0, 0, Math.PI / 2));
  const entities = [upright, first, lying];
  const second = put(lying, [0.5, y + radius, 0], entities);
  expect(second.transform.position[0]).toBeCloseTo(radius, 1);
  expect(bevelContact(first, second)).not.toBeNull();
});
