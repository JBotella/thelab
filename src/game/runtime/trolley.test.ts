import { afterEach, describe, expect, it } from 'vitest';
import { rotate, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { placePart } from '@/editor/mounting';
import { createSampleHoist } from '@/game/level/sampleHoist';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
let runtime: GameRuntime;
let world: WorldDocument;
afterEach(() => runtime?.dispose());

/** Cordón inferior de la cercha que pasa por x = -4: va de pared a pared a lo largo de Z. */
const CHORD: Vec3 = [-4, 5.15, 0];

async function start(entities: EntityRecord[], connections: ConnectionRecord[], march: number) {
  const [trolley] = entities;
  world = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((e) => [e.id, e])),
    connections: Object.fromEntries(connections.map((c) => [c.id, c])),
    controls: { [trolley!.id]: march },
  };
  runtime = await GameRuntime.create(createWorkshop(), world);
  runtime.setPhase('running');
}
const run = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) runtime.advance(1 / 60, IDLE);
};
const at = (entity: EntityRecord) => runtime.poseOf(entity.id)!.position;

/** Carro bajo el cordón, orientado a lo largo de él, con una caja de madera colgada. */
function rig() {
  const placed = placePart(
    createEntity('mechanics.trolley'),
    { target: null, point: CHORD, normal: [0, -1, 0] },
    { yaw: Math.PI / 2, grid: null },
    [],
  );
  const trolley = placed.entity;
  const box = createEntity('primitive.box', {
    materialId: 'wood',
    params: { width: 0.4, height: 0.4, depth: 0.4 },
    transform: { position: [CHORD[0], 2, CHORD[2]] },
  });
  const rope = createConnection('rope', trolley.id, box.id, {
    anchorA: [0, 0.5 * 0.5, 0],
    anchorB: [0, 0.2, 0],
  });
  return { trolley, box, mount: placed.connection!, rope };
}

describe('carro de viga', () => {
  it('corre a lo largo de la viga, colgado de ella, y lleva la carga', async () => {
    const { trolley, box, mount, rope } = rig();
    // Corre a lo largo del cordón.
    const along = rotate(trolley.transform.rotation, [1, 0, 0]);
    expect(Math.abs(along[2])).toBeCloseTo(1, 3);
    await start([trolley, box], [mount, rope], 1);
    run(3);
    const moved = at(trolley)[2] - CHORD[2];
    // 0,5 m/s durante 3 s, en un sentido o en el otro según cómo se colocó.
    expect(Math.abs(moved)).toBeGreaterThan(1.2);
    expect(Math.abs(moved)).toBeLessThan(1.6);
    expect(at(trolley)[1]).toBeGreaterThan(4.8);
    expect(at(box)[1]).toBeGreaterThan(1.8);
    expect(Math.abs(at(box)[2] - at(trolley)[2])).toBeLessThan(0.5);
  });

  it('parado no se mueve, y en marcha se detiene al final de la viga', async () => {
    const { trolley, box, mount, rope } = rig();
    await start([trolley, box], [mount, rope], 0);
    run(1);
    expect(at(trolley)[2]).toBeCloseTo(CHORD[2], 2);
    runtime.dispose();
    await start([trolley, box], [mount, rope], -1);
    run(20);
    // La nave mide 16 m: el cordón acaba en z = ±8.
    expect(Math.abs(at(trolley)[2])).toBeGreaterThan(7);
    expect(Math.abs(at(trolley)[2])).toBeLessThan(8);
    expect(at(trolley)[1]).toBeGreaterThan(4.8);
  });
});

describe('polipasto de techo', () => {
  it('sube la caja y la lleva a lo largo del cordón', async () => {
    const { entities, connections } = createSampleHoist([8, 5.15, -2]);
    const [trolley] = entities;
    const crate = entities.find(({ name }) => name === 'Caja')!;
    await start(entities, connections, 0);
    run(8);
    // 10 rpm con un tambor de 0,1 m: algo más de 0,1 m por segundo.
    expect(at(crate)[1] - 0.2).toBeGreaterThan(0.6);
    expect(at(trolley!)[1]).toBeGreaterThan(4.8);
    expect(runtime.jams).toEqual([]);
    const lifted = at(crate)[1];
    runtime.sync({ ...world, controls: { [trolley!.id]: 1 } });
    run(3);
    expect(Math.abs(at(trolley!)[2] + 2)).toBeGreaterThan(1.2);
    expect(Math.abs(at(crate)[2] - at(trolley!)[2])).toBeLessThan(0.6);
    expect(at(crate)[1]).toBeGreaterThan(lifted - 0.1);
  });
});
