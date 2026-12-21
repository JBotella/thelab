import { expect, it } from 'vitest';
import { add, quatFromEuler, type Quat, type Vec3 } from '@/core/math';
import { createEntity } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { bevelContact, bevelGap } from '@/systems/mechanics/transmission';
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

it('dos cónicos de distinto tamaño se tocan sin meterse el uno en el otro', () => {
  const bevel = (teeth: number, height: number) =>
    createEntity('mechanics.bevel', { params: { teeth, module: 0.04, height } });
  const upright = axle([0, 0.5, 0], [0, 0, 0, 1]);
  const first = placePart(
    bevel(13, 0.15),
    { target: upright, point: [0, 0.3, 0], normal: [0, 1, 0] },
    { yaw: 0, grid: null },
    [upright],
  ).entity;
  const y = first.transform.position[1];
  const lying = axle([0.55, y + 0.2, 0], quatFromEuler(0, 0, Math.PI / 2));
  const entities = [upright, first, lying];
  const second = placePart(
    bevel(11, 0.1),
    { target: lying, point: [0.5, y + 0.2, 0], normal: [0, 1, 0] },
    { yaw: 0, grid: null },
    entities,
  ).entity;
  const gap = bevelGap(first, second)!;
  expect(Math.abs(gap.gap)).toBeLessThan(0.01);
  expect(bevelContact(first, second)).not.toBeNull();
  // Metido 5 cm más hacia el otro: ya no engrana, se pisan.
  const inside = {
    ...second,
    transform: { ...second.transform, position: add(second.transform.position, [-0.05, 0, 0]) },
  };
  expect(bevelGap(first, inside)!.gap).toBeLessThan(-0.02);
  expect(bevelContact(first, inside)).toBeNull();
});

it('no deja un cónico metido dentro de otro', () => {
  const upright = axle([0, 0.5, 0], [0, 0, 0, 1]);
  const first = put(upright, [0, 0.6, 0], [upright]);
  const y = first.transform.position[1];
  // Tan corto que no puede retroceder hasta tocarlo sin pisarlo.
  const short = createEntity('mechanics.axle', {
    anchored: true,
    params: { radius: 0.03, height: 0.2 },
    transform: { position: [0.15, y + 0.15, 0], rotation: quatFromEuler(0, 0, Math.PI / 2) },
  });
  const placed = placePart(
    createEntity('mechanics.bevel'),
    { target: short, point: [0.15, y + 0.15, 0], normal: [0, 1, 0] },
    { yaw: 0, grid: null },
    [upright, first, short],
  );
  expect(bevelGap(first, placed.entity)!.gap).toBeLessThan(0);
  expect(placed.full).toBe(true);
});
