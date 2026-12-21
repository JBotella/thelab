import { afterEach, describe, expect, it } from 'vitest';
import { pitchRadius } from '@/core/gear';
import type { Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { jammedPieces } from '@/systems/mechanics/jams';
import { onSupports } from './supports.testing';
import { GameRuntime } from './GameRuntime';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
const MODULE = 0.04;
let runtime: GameRuntime;
afterEach(() => runtime?.dispose());

async function play(entities: EntityRecord[], connections: ConnectionRecord[], seconds = 3) {
  runtime = await GameRuntime.create(
    createWorkshop(),
    onSupports({
      ...createStarterWorld(),
      entities: Object.fromEntries(entities.map((e) => [e.id, e])),
      connections: Object.fromEntries(connections.map((c) => [c.id, c])),
    }),
  );
  runtime.setPhase('running');
  for (let i = 0; i < seconds * 60; i++) runtime.advance(1 / 60, IDLE);
}
const piece = (type: string, position: Vec3, params: Record<string, number> = {}) =>
  createEntity(type, { params, transform: { position } });
const motor = (torque = 1000): EntityRecord => ({
  ...piece('motor.electric', [0, 1, 0], { speed: 20, torque }),
  anchored: true,
});
const gear = (position: Vec3, teeth: number) =>
  piece('mechanics.gear', position, { teeth, module: MODULE });
const pulley = (position: Vec3, radius: number) => piece('mechanics.pulley', position, { radius });
const hinge = (a: EntityRecord, b: EntityRecord | null = null) =>
  createConnection('hinge', a.id, b?.id ?? null);
const weld = (a: EntityRecord, b: EntityRecord) => createConnection('weld', a.id, b.id);
const belt = (a: EntityRecord, b: EntityRecord) => createConnection('belt', a.id, b.id);

/** Dos ejes con dos poleas cada uno, las de arriba y las de abajo unidas por sus correas. */
function twoBelts(radii: readonly [number, number, number, number]) {
  const drive = motor();
  const [a, b] = [pulley([0, 1.3, 0], radii[0]), pulley([1.2, 1.3, 0], radii[1])];
  const [c, d] = [pulley([0, 1.6, 0], radii[2]), pulley([1.2, 1.6, 0], radii[3])];
  const [first, second] = [belt(a, b), belt(c, d)];
  const links = [hinge(a, drive), hinge(b), weld(c, a), weld(d, b), first, second];
  return { pieces: [drive, a, b, c, d], links, wheels: [a, b, c, d], belts: [first, second] };
}

describe('atascos', () => {
  it('dos correas que piden velocidades distintas se contradicen', async () => {
    const { pieces, links, wheels, belts } = twoBelts([0.2, 0.4, 0.3, 0.3]);
    await play(pieces, links);
    expect(runtime.jams).toHaveLength(1);
    const [jam] = runtime.jams;
    expect(jam).toMatchObject({ kind: 'clash', opposite: false, geared: false });
    expect(new Set(jammedPieces(jam!))).toEqual(new Set(wheels.map(({ id }) => id)));
    expect(jam!.kind === 'clash' && new Set(jam!.belts)).toEqual(new Set(belts.map((b) => b.id)));
  });

  it('dos correas con la misma relación se llevan bien', async () => {
    const { pieces, links, wheels } = twoBelts([0.2, 0.4, 0.15, 0.3]);
    await play(pieces, links);
    expect(runtime.jams).toEqual([]);
    expect(runtime.motionOf(wheels[1]!.id).spin).toBeGreaterThan(0.9);
  });

  it('tres engranajes en triángulo no pueden girar, y uno que cuelga de ellos no tiene culpa', async () => {
    const side = 2 * pitchRadius({ teeth: 16, module: MODULE });
    const drive = motor();
    const a = gear([0, 1.3, 0], 16);
    const b = gear([side, 1.3, 0], 16);
    const c = gear([side / 2, 1.3, (side * Math.sqrt(3)) / 2], 16);
    const outside = gear([side * 2, 1.3, 0], 16);
    const links = [hinge(a, drive), hinge(b), hinge(c), hinge(outside)];
    await play([drive, a, b, c, outside], links);
    expect(runtime.jams).toHaveLength(1);
    expect(runtime.jams[0]).toMatchObject({ kind: 'clash', opposite: true, geared: true });
    expect(new Set(jammedPieces(runtime.jams[0]!))).toEqual(new Set([a.id, b.id, c.id]));
  });

  it('señala las dos piezas que se rozan y dónde', async () => {
    const drive = motor();
    const wheel = pulley([0, 1.3, 0], 0.4);
    const wall: EntityRecord = { ...piece('primitive.box', [0.85, 1.3, 0]), anchored: true };
    await play([drive, wheel, wall], [hinge(wheel, drive)]);
    expect(runtime.jams).toHaveLength(1);
    const [jam] = runtime.jams;
    expect(new Set(jammedPieces(jam!))).toEqual(new Set([wheel.id, wall.id]));
    expect(jam!.kind === 'rub' && jam!.point[0]).toBeGreaterThan(0.3);
  });

  it('no culpa a la carga de una plataforma que arranca despacio', async () => {
    const drive = motor(5);
    const plate = pulley([0, 1.3, 0], 0.5);
    const load = piece('primitive.box', [0, 1.62, 0], { width: 0.5, height: 0.5, depth: 0.5 });
    await play([drive, plate, load], [hinge(plate, drive)]);
    // Sigue arrancando: es lento, pero nada lo frena.
    expect(runtime.motionOf(plate.id).spin).toBeLessThan(1);
    expect(runtime.jams).toEqual([]);
  });
});
