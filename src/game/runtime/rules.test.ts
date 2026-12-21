import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createEntity, type EntityOptions } from '@/entities/registry';
import { NORMAL_CONDITIONS, PLACES, type SimulationRules } from '@/entities/simulation';
import type { EntityRecord } from '@/entities/types';
import type { MaterialId } from '@/materials/catalog';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
const G = 9.81;
let runtime: GameRuntime | undefined;
const stop = () => {
  runtime?.dispose();
  runtime = undefined;
};
afterEach(stop);

async function start(entities: EntityRecord[], rules: Partial<SimulationRules> = {}) {
  runtime = await GameRuntime.create(createWorkshop(), {
    ...createStarterWorld(),
    simulation: { ...NORMAL_CONDITIONS, ...rules },
    entities: Object.fromEntries(entities.map((e) => [e.id, e])),
    connections: {},
    controls: {},
    programs: {},
  });
  runtime.setPhase('running');
}
const run = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) runtime!.advance(1 / 60, IDLE);
};
const part = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position, ...options.transform } });
const at = (entity: EntityRecord) => runtime!.poseOf(entity.id)!.position;

/** Plancha de 50 × 50 cm y 2 cm de grueso, de plano y a 5 m del suelo. */
const plate = (materialId: MaterialId) =>
  part('primitive.box', [0, 5, 0], {
    materialId,
    params: { width: 0.5, height: 0.02, depth: 0.5 },
  });

/** Metros que cae en 0,8 s. Sin aire, casi ½ · g · t² = 3,14 m. */
async function fall(materialId: MaterialId, air: number): Promise<number> {
  const piece = plate(materialId);
  await start([piece], { air });
  run(0.8);
  const fallen = 5 - at(piece)[1];
  stop();
  return fallen;
}

describe('reglas del laboratorio', () => {
  it('el aire frena la espuma, pero apenas el acero; sin aire caen igual', async () => {
    const free = await fall('steel', 0);
    expect(free).toBeGreaterThan(0.5 * G * 0.8 ** 2 * 0.95);
    expect(await fall('foam', 0)).toBeCloseTo(free, 2);
    expect(await fall('foam', 1.2)).toBeLessThan(free * 0.75);
    expect(await fall('steel', 1.2)).toBeGreaterThan(free * 0.97);
  });

  it('sin rozamiento, una caja resbala por una rampa en la que se quedaría quieta', async () => {
    // Rampa de 15°: con el rozamiento de la madera, tan 15° = 0,27 no basta para que resbale.
    const tilt = quatFromEuler(0, 0, 0.26);
    const slope = (rules: Partial<SimulationRules>) => {
      const ramp = part('primitive.box', [0, 1, 0], {
        anchored: true,
        materialId: 'wood',
        params: { width: 3, height: 0.1, depth: 1 },
        transform: { rotation: tilt },
      });
      const box = part('primitive.box', [0, 1.16, 0], {
        materialId: 'wood',
        params: { width: 0.2, height: 0.2, depth: 0.2 },
        transform: { rotation: tilt },
      });
      return { pieces: [ramp, box], box, rules };
    };
    const slid = async (rules: Partial<SimulationRules>) => {
      const { pieces, box } = slope(rules);
      await start(pieces, rules);
      run(0.2);
      const [x] = at(box);
      run(1);
      const moved = Math.abs(at(box)[0] - x);
      stop();
      return moved;
    };
    expect(await slid({ friction: 1 })).toBeLessThan(0.02);
    expect(await slid({ friction: 0 })).toBeGreaterThan(0.5);
  });

  it('los líquidos están a la temperatura del laboratorio', async () => {
    const flask = part('chemistry.beaker', [0, 0.21, 0]);
    await start([flask], { temperature: 35 });
    run(0.5);
    expect(runtime!.mixtureOf(flask)!.temperature).toBeCloseTo(35, 1);
  });

  it('cada lugar tiene sus reglas', () => {
    const moon = PLACES.find(({ name }) => name === 'Luna')!.rules;
    expect(moon.gravity[1]).toBeCloseTo(-1.62);
    expect(moon.air).toBe(0);
  });
});
