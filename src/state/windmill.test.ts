import { expect, it } from 'vitest';
import { quatFromEuler, type Quat, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { facingWind, turbineFlaw, windFlaw } from './windmill';

const SIDEWAYS = quatFromEuler(0, 0, Math.PI / 2);
const FACING = quatFromEuler(Math.PI / 2, 0, 0);
const put = (type: string, position: Vec3, anchored: boolean, rotation: Quat = [0, 0, 0, 1]) =>
  createEntity(type, { anchored, transform: { position, rotation } });
const worldOf = (pieces: EntityRecord[], links: ConnectionRecord[] = [], wind = 7.5) => ({
  ...createStarterWorld(),
  entities: Object.fromEntries(pieces.map((piece) => [piece.id, piece])),
  connections: Object.fromEntries(links.map((link) => [link.id, link])),
  simulation: { gravity: [0, -9.81, 0] as Vec3, wind },
});

it('unas aspas soldadas a un eje fijo dicen a qué están sujetas', () => {
  const blades = put('mechanics.blades', [30, 5, 20], false, SIDEWAYS);
  const axle = put('mechanics.axle', [30.4, 5, 20], true, SIDEWAYS);
  const world = worldOf([blades, axle], [createConnection('weld', blades.id, axle.id)]);
  expect(windFlaw(blades, world, false)!.text).toContain('«Eje», que está fijo');
  expect(windFlaw(blades, worldOf([blades]), false)!.text).toContain('Nada las sujeta');
});

it('de lado al viento se arreglan girándolas, y luego piden cables', () => {
  const motor = put('motor.electric', [30, 5, 20], true, SIDEWAYS);
  const blades = put('mechanics.blades', [29.7, 5, 20], false, SIDEWAYS);
  const hinge = createConnection('hinge', blades.id, motor.id);
  const world = worldOf([motor, blades], [hinge]);
  expect(windFlaw(blades, world, false)).toMatchObject({ turns: true });
  const turned = facingWind(blades, world);
  const [, moved] = turned;
  expect(moved!.transform.position[2]).toBeCloseTo(20.3);
  expect(windFlaw(moved!, worldOf(turned, [hinge]), false)!.text).toContain('no tiene cables');
  const bulb = put('electric.bulb', [32, 0.3, 20], true);
  const wire = createConnection('wire', motor.id, bulb.id, { terminals: ['+', 'a'] });
  expect(windFlaw(moved!, worldOf([...turned, bulb], [hinge, wire]), false)).toBeNull();
});

it('un aerogenerador dice si le falta viento o cables', () => {
  const mill = put('electric.turbine', [30, 2, 20], true, FACING);
  const upright = { ...mill, transform: { ...mill.transform, rotation: [0, 0, 0, 1] as const } };
  const text = (wind: number, piece: EntityRecord = upright) =>
    turbineFlaw(piece, worldOf([piece], [], wind), false)?.text;
  expect(text(0)).toContain('No hay viento');
  expect(text(1)).toContain('no arranca');
  expect(text(6)).toContain('dos cables');
  const inside = {
    ...upright,
    transform: { ...upright.transform, position: [-9, 2, -1] as const },
  };
  expect(text(6, inside)).toContain('no llega el viento');
});
