import { describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createEntity } from '@/entities/registry';
import { linkPoints, type LinkPoint } from './linking';
import { aimAtTerminal, toTerminalPoint } from './wiring';

const battery = createEntity('electric.battery', { transform: { position: [0, 0.175, 0] } });
const bulb = createEntity('electric.bulb', { transform: { position: [1, 0.2, 0] } });
const UP: Vec3 = [0, 1, 0];
const world = {
  entities: { [battery.id]: battery, [bulb.id]: bulb },
  connections: {},
};

describe('cables', () => {
  const aim = (x: number, onBattery: boolean) =>
    aimAtTerminal(
      { point: [x, 0.35, 0], normal: UP, target: onBattery ? battery : null },
      { origin: [x, 2, 0], direction: [0, -1, 0] },
      [battery, bulb],
      'wire',
    )?.terminal.id;

  it('señalar cerca de un borne, o en cualquier parte de la pieza, lo elige', () => {
    expect(aim(0.16, false)).toBe('+');
    expect(aim(0.02, true)).toBe('+');
    expect(aim(-0.02, true)).toBe('-');
    expect(aim(0.5, false)).toBeUndefined();
  });

  const point = (entity: typeof battery, terminal: string): LinkPoint =>
    toTerminalPoint(entity, { id: terminal, name: '', position: [0, 0, 0], size: 0.01 }, UP);

  it('une dos bornes una sola vez', () => {
    const result = linkPoints('wire', point(battery, '+'), point(bulb, 'a'), world);
    if (!('connection' in result)) throw new Error('debería unirlos');
    expect(result.connection).toMatchObject({ kind: 'wire', terminals: ['+', 'a'] });
    const wired = { ...world, connections: { x: result.connection } };
    expect(linkPoints('wire', point(bulb, 'a'), point(battery, '+'), wired)).toHaveProperty(
      'error',
    );
    expect(linkPoints('wire', point(bulb, 'b'), point(battery, '+'), wired)).toHaveProperty(
      'connection',
    );
  });

  it('un cable suelto puede cortocircuitar una pieza, pero no unir un borne consigo mismo', () => {
    expect(linkPoints('wire', point(battery, '+'), point(battery, '-'), world)).toHaveProperty(
      'connection',
    );
    expect(linkPoints('wire', point(battery, '+'), point(battery, '+'), world)).toHaveProperty(
      'error',
    );
  });

  it('un cable de enchufe no une una pieza consigo misma ni con el suelo', () => {
    const floor: LinkPoint = { entity: null, point: [0, 0, 0], normal: UP };
    expect(linkPoints('cord', point(battery, '+'), point(battery, '-'), world)).toHaveProperty(
      'error',
    );
    expect(linkPoints('cord', point(battery, '+'), floor, world)).toHaveProperty('error');
  });
});
