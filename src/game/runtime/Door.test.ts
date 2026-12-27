import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { rescaleEntity } from '@/editor/transform';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { CHEMISTRY_BENCH, PHYSICS_BENCH, scaleAt } from '@/game/level/benches';
import { atDoor, DOORWAY, ELECTRONICS, roomCenter, SIDE_ROOMS } from '@/game/level/dimensions';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { GameRuntime } from './GameRuntime';

const IDLE: PlayerIntent = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
/** De cara al patio. */
const OUT = { forward: 1, sprint: true, yaw: Math.PI };
const INSIDE: Vec3 = [DOORWAY.x, 0.05, 6];
const level = createWorkshop();

let runtime: GameRuntime;

async function start(position: Vec3, changes: Partial<WorldDocument> = {}) {
  runtime = await GameRuntime.create(
    { ...level, spawn: { ...level.spawn, position } },
    { ...createStarterWorld(), entities: {}, connections: {}, ...changes },
  );
}

function run(seconds: number, intent: Partial<PlayerIntent> = {}) {
  for (let i = 0; i < seconds * 60; i++) runtime.advance(1 / 60, { ...IDLE, ...intent });
}

const box = (position: Vec3): EntityRecord =>
  createEntity('primitive.box', { transform: { position } });

describe('persiana', () => {
  afterEach(() => runtime.dispose());

  it('cerrada no deja salir; abierta, sí', async () => {
    await start(INSIDE);
    run(1.5, OUT);
    expect(runtime.player.position[2]).toBeLessThan(8);
    runtime.door.setOpen(true);
    run(4);
    expect(runtime.door.liftAt(1)).toBeCloseTo(DOORWAY.height);
    expect(runtime.door.moving).toBe(false);
    run(2, OUT);
    expect(runtime.player.position[2]).toBeGreaterThan(12);
    expect(runtime.player.position[1]).toBeCloseTo(0, 1);
  });

  it('no se cierra sobre una pieza: vuelve a abrirse', async () => {
    const piece = box([DOORWAY.x, 0.5, 7.88]);
    await start(INSIDE, { entities: { [piece.id]: piece } });
    runtime.door.setOpen(true);
    run(4);
    runtime.door.setOpen(false);
    run(1);
    expect(runtime.door.liftAt(1)).toBeLessThan(3);
    run(4);
    expect(runtime.door.open).toBe(true);
    expect(runtime.door.liftAt(1)).toBeCloseTo(DOORWAY.height);
  });

  it('no se cierra sobre el jugador, y sin él baja del todo', async () => {
    await start([DOORWAY.x, 0.05, 5]);
    runtime.door.setOpen(true);
    run(4);
    while (runtime.player.position[2] < 7.8) run(1 / 60, { forward: 1, yaw: Math.PI });
    runtime.door.setOpen(false);
    run(4);
    expect(runtime.door.open).toBe(true);
    run(1, OUT);
    runtime.door.setOpen(false);
    run(4);
    expect(runtime.door.liftAt(1)).toBe(0);
  });

  it('lo que estaba apoyado en ella cae al abrirla', async () => {
    // Inclinado contra la persiana: sin ella, cae hacia el patio.
    const tilt: [number, number, number, number] = [Math.sin(0.1), 0, 0, Math.cos(0.1)];
    const bar = createEntity('primitive.box', {
      params: { width: 0.4, height: 2, depth: 0.1 },
      transform: { position: [DOORWAY.x, 1.02, 7.56], rotation: tilt },
    });
    await start([0, 0.05, 0], { entities: { [bar.id]: bar } });
    runtime.setPhase('running');
    run(4);
    const leaning = runtime.poseOf(bar.id)!.position[1];
    expect(leaning).toBeGreaterThan(0.8);
    runtime.door.setOpen(true);
    run(5);
    expect(runtime.poseOf(bar.id)!.position[1]).toBeLessThan(0.3);
  });

  it('se reconoce al mirarla, y no es una superficie donde construir', async () => {
    await start(INSIDE);
    run(0.1);
    const hit = runtime.pick([DOORWAY.x, 1.5, 6], [0, 0, 1]);
    expect(hit).toMatchObject({ onDoor: true, target: null });
    const [control] = level.door.controls;
    const [x, y] = control!.position;
    expect(runtime.pick([x, y, 6], [0, 0, 1])?.onDoor).toBe(true);
  });
});

describe('mesas de trabajo', () => {
  it('lo que se coloca encima es pequeño; en el suelo, no', () => {
    expect(scaleAt(level, [11, 0.92, 4.4])).toBe(0.2);
    // Una por sala, y el paso de sus puertas.
    for (const room of SIDE_ROOMS) {
      expect(scaleAt(level, atDoor(room, 0.1, 0.92))).toBe(1);
    }
    expect(scaleAt(level, [CHEMISTRY_BENCH.x, 0.92, CHEMISTRY_BENCH.z])).toBe(0.2);
    expect(scaleAt(level, [PHYSICS_BENCH.x, 0.92, PHYSICS_BENCH.z])).toBe(0.2);
    expect(scaleAt(level, [roomCenter(ELECTRONICS)[0], 0.92, ELECTRONICS.z[0] + 1])).toBe(0.2);
    expect(scaleAt(level, [0, 0, 0])).toBe(1);
    const on = (...types: string[]) =>
      scaleAt(
        level,
        [11, 0.92, 4.4],
        types.map((type) => ({ type })),
      );
    expect(on('mechanics.gear')).toBe(0.2);
    // Un soplete ya mide lo que uno de verdad. Lo que va junto, a la misma escala.
    expect(on('chemistry.torch')).toBe(1);
    expect(on('chemistry.burette')).toBe(on('chemistry.beaker'));
    expect(on('chemistry.torch', 'mechanics.gear')).toBe(0.2);
  });

  it('una máquina en miniatura gira a la velocidad de su motor', async () => {
    const options = { yaw: 0, grid: 0.01 };
    const small = (type: string) => rescaleEntity(createEntity(type), 0.2);
    await start([0, 0.05, 0]);
    run(0.1);
    const hit = runtime.pick([10.7, 2, 4.4], [0, -1, 0])!;
    expect(hit.point[1]).toBeCloseTo(0.92, 2);

    const motor = placePart(small('motor.electric'), hit, options, []).entity;
    const top = { point: motor.transform.position, normal: [0, 1, 0] as Vec3, target: motor };
    const gear = placePart(small('mechanics.gear'), top, options, [motor]);
    runtime.sync({
      ...createStarterWorld(),
      entities: { [motor.id]: motor, [gear.entity.id]: gear.entity },
      connections: { [gear.connection!.id]: gear.connection! },
    });
    runtime.setPhase('running');
    run(3);
    expect(Math.abs(runtime.motionOf(gear.entity.id).spin)).toBeCloseTo(2 * Math.PI, 1);
    const drift = runtime.poseOf(gear.entity.id)!.position[1] - gear.entity.transform.position[1];
    expect(Math.abs(drift)).toBeLessThan(0.003);
    runtime.dispose();
  });
});
