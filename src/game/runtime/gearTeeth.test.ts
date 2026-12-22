import { afterEach, describe, expect, it } from 'vitest';
import { pitchRadius, toothOverlap, type GearSize } from '@/core/gear';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createConnection } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
const MODULE = 0.02;
/** Módulos: menos de lo que se ve, y muy por debajo de la holgura entre dientes. */
const INVISIBLE = 0.02;

const yaw = ([, y, , w]: readonly number[]) => 2 * Math.atan2(y!, w!);

let runtime: GameRuntime;
afterEach(() => runtime.dispose());
const put = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position } });

/** Módulos que llegan a meterse los dientes de dos engranajes, mirando también entre paso y paso. */
async function worstOverlap(teeth: readonly [number, number], speed: number, loaded: boolean) {
  const [a, b] = teeth.map((count) => ({ teeth: count, module: MODULE })) as [GearSize, GearSize];
  const away = pitchRadius(a) + pitchRadius(b);
  const motor = put('motor.electric', [0, 0.2, 0], {
    anchored: true,
    params: { speed, torque: 1000 },
  });
  const driver = put('mechanics.gear', [0, 0.5, 0], { params: { ...a, height: 0.1 } });
  const driven = createEntity('mechanics.gear', {
    transform: {
      position: [away, 0.5, 0],
      rotation: quatFromEuler(0, Math.PI + Math.PI / b.teeth, 0),
    },
    params: { ...b, height: 0.1 },
  });
  const axle = put('mechanics.axle', [away, 0.5, 0], {
    anchored: true,
    params: { height: 1, radius: 0.02 },
  });
  const pieces = [motor, driver, driven, axle];
  const links = [
    createConnection('hinge', driver.id, motor.id),
    createConnection('hinge', driven.id, axle.id),
  ];
  if (loaded) {
    const bar = put('primitive.box', [away + 0.5, 0.62, 0], {
      materialId: 'steel',
      params: { width: 1, height: 0.1, depth: 0.2 },
    });
    pieces.push(bar);
    links.push(createConnection('weld', bar.id, driven.id));
  }
  runtime = await GameRuntime.create(createWorkshop(), {
    ...createStarterWorld(),
    entities: Object.fromEntries(pieces.map((piece) => [piece.id, piece])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [],
    controls: {},
    programs: {},
  });
  runtime.setPhase('running');
  const turnOf = ({ id }: EntityRecord) => yaw(runtime.poseOf(id)!.rotation);
  let worst = 0;
  // Fotogramas que no coinciden con los pasos de la física, como los de una pantalla.
  for (let i = 0; i < 420; i++) {
    runtime.advance(1 / 144, IDLE);
    const overlap = toothOverlap(a, turnOf(driver), b, turnOf(driven), away);
    worst = Math.max(worst, overlap);
  }
  return { overlap: worst / MODULE, spin: runtime.motionOf(driver.id).spin };
}

describe('los dientes de un engranaje nunca se meten en los del otro', () => {
  it.each([
    [16, 32, 60, false],
    [12, 30, -45, false],
    [16, 16, 1000, false],
    [16, 16, 5000, false],
    [12, 40, 60, true],
    [12, 40, 600, true],
    [6, 8, 60, false],
  ])('%i y %i dientes a %i rpm (con carga: %s)', async (a, b, speed, loaded) => {
    const { overlap, spin } = await worstOverlap([a, b], speed, loaded);
    expect(spin).toBeGreaterThan(2);
    expect(overlap).toBeLessThan(INVISIBLE);
  });
});
