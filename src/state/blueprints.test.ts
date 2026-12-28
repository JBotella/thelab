import { describe, expect, it, vi } from 'vitest';
import { boundsOf } from '@/core/geometry';
import { IDENTITY_TRANSFORM, quatFromEuler, rotate, type Vec3 } from '@/core/math';
import { createConnection } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity, listParts, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createSampleChemistry } from '@/game/level/sampleChemistry';
import { createSampleMachine } from '@/game/level/sampleMachine';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from '@/game/runtime/GameRuntime';
import {
  deleteBlueprint,
  renameBlueprint,
  saveSelection,
  startBlueprints,
  useBlueprintStore,
} from './blueprintStore';
import { addCopyOf } from './editorActions';
import { useEditorStore } from './editorStore';
import { useWorldStore } from './worldStore';
import {
  cloneFragment,
  normalize,
  scaleFragment,
  shapesOf,
  withFragment,
  type Fragment,
} from '@/editor/fragment';
import { createHistory } from '@/editor/history';
import { parseLab, serializeLab } from '@/persistence/format';
import { placeFragment } from '@/editor/placeFragment';
import type { SurfaceHit } from '@/editor/placement';

const make = (type: string, position: Vec3 = [0, 0, 0], options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position, ...options.transform } });
const alone = (...entities: EntityRecord[]): Fragment => ({
  entities,
  connections: [],
  controls: {},
  programs: {},
});
const floor = (point: Vec3): SurfaceHit => ({ target: null, point, normal: [0, 1, 0] });
const box = ({ entities }: Fragment) => boundsOf(shapesOf(entities), IDENTITY_TRANSFORM);
const expectVec = (actual: Vec3, expected: Vec3, digits = 5) =>
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, digits));
const PLAIN = { yaw: 0, grid: null, scale: 1 };

const machine: Fragment = { ...createSampleMachine([-1.2, 0, 3.6]), controls: {}, programs: {} };

describe('construcciones guardadas', () => {
  it('quedan apoyadas en el origen, con identidades nuevas', () => {
    const saved = normalize(machine, 1);
    const { min, max } = box(saved);
    expectVec([min[0] + max[0], min[1], min[2] + max[2]], [0, 0, 0]);
    const ids = new Set([...machine.entities, ...saved.entities].map(({ id }) => id));
    expect(ids.size).toBe(machine.entities.length * 2);
    for (const { a, b } of saved.connections) {
      expect(saved.entities.some(({ id }) => id === a)).toBe(true);
      expect(b === null || saved.entities.some(({ id }) => id === b)).toBe(true);
    }
  });

  it('al colocarlas conservan la forma, también giradas', () => {
    const saved = normalize(machine, 1);
    const yaw = Math.PI / 2;
    const { fragment, frame } = placeFragment(saved, floor([3, 0, 2]), { ...PLAIN, yaw }, []);
    expectVec(frame.position, [3, 0, 2]);
    const turn = quatFromEuler(0, yaw, 0);
    fragment.entities.forEach((entity, i) => {
      const [x, y, z] = rotate(turn, saved.entities[i]!.transform.position);
      expectVec(entity.transform.position, [x + 3, y, z + 2]);
    });
    expect(fragment.connections).toHaveLength(machine.connections.length);
  });

  it('lo construido en una mesa vuelve a ella del mismo tamaño, y fuera es cinco veces mayor', () => {
    const { entities, connections } = createSampleChemistry();
    const onBench: Fragment = { entities, connections, controls: {}, programs: {} };
    const size = (fragment: Fragment) => {
      const { min, max } = box(fragment);
      return max[1] - min[1];
    };
    const scaled = scaleFragment(onBench, 0.2);
    expect(size(scaled.fragment)).toBeCloseTo(size(onBench) * scaled.factor, 5);
    const saved = normalize(scaled.fragment, scaled.factor);
    expect(size(saved)).toBeCloseTo(size(onBench), 5);
    const back = placeFragment(saved, floor([0, 0.92, 0]), { ...PLAIN, scale: scaled.factor }, []);
    expect(size(back.fragment)).toBeCloseTo(size(scaled.fragment), 5);
    expect(box(back.fragment).min[1]).toBeCloseTo(0.92, 5);
  });

  it('cada componente, reducido, conserva sus proporciones', () => {
    for (const { type } of listParts()) {
      const original = alone(make(type));
      const { fragment, factor } = scaleFragment(original, 0.2);
      const [before, after] = [box(original), box(fragment)];
      for (const axis of [0, 1, 2] as const) {
        const [wide, small] = [before, after].map(({ min, max }) => max[axis] - min[axis]);
        // Los relieves de las caras tienen un grosor máximo: de ahí la holgura.
        expect(Math.abs(small! / wide! - factor), type).toBeLessThan(0.015);
      }
      expect(factor, type).toBeLessThan(0.5);
    }
  });

  it('las uniones cambian de escala con las piezas', () => {
    const [low, high] = [make('primitive.box'), make('primitive.box', [0, 2, 0])];
    const slider = createConnection('slider', high.id, low.id, { anchorA: [0, -0.5, 0] });
    const spring = createConnection('spring', high.id, null, { anchorB: [0, 4, 0] });
    const { fragment } = scaleFragment({ ...alone(low, high), connections: [slider, spring] }, 0.5);
    expect(fragment.connections[0]).toMatchObject({ anchorA: [0, -0.25, 0] });
    expect(fragment.connections[0]!.params.travel).toBeCloseTo(0.25);
    expectVec(fragment.connections[1]!.anchorB, [0, 2, 0]);
    expectVec(fragment.entities[1]!.transform.position, [0, 1, 0]);
    expect(getEntityMass(fragment.entities[0]!)).toBeCloseTo(getEntityMass(low) / 8);
  });
});

describe('colocar una sola pieza', () => {
  it('una mecánica se monta en el motor y olvida dónde estaba sujeta', () => {
    const motor = make('motor.electric', [2, 0.5, 0]);
    const gear = make('mechanics.gear');
    const held = createConnection('hinge', gear.id, null, { anchorA: [0, -0.1, 0] });
    const saved = normalize({ ...alone(gear), connections: [held] }, 1);
    const top: SurfaceHit = { target: motor, point: [2, 1, 0], normal: [0, 1, 0] };
    const { fragment, mounted } = placeFragment(saved, top, PLAIN, [motor]);
    expect(mounted).toBe(true);
    expect(fragment.connections).toHaveLength(1);
    expect(fragment.connections[0]).toMatchObject({ b: motor.id });
  });

  it('una tumbada sigue tumbada, y la vista previa coincide con ella', () => {
    const lying = make('primitive.bar', [4, 1, 4], {
      transform: { rotation: quatFromEuler(0, 0, Math.PI / 2) },
    });
    const saved = normalize(alone(lying), 1);
    const { fragment, frame } = placeFragment(saved, floor([1, 0, 1]), PLAIN, []);
    const { min, max } = box(fragment);
    expect(max[0] - min[0]).toBeGreaterThan(max[1] - min[1]);
    expect(min[1]).toBeCloseTo(0);
    const ghost = boundsOf(shapesOf(saved.entities), frame);
    expectVec(ghost.min, min);
    expectVec(ghost.max, max);
  });

  it('clonar dos veces la misma plantilla no repite identidades', () => {
    const ids = [cloneFragment(machine), cloneFragment(machine)].flatMap(({ entities }) =>
      entities.map(({ id }) => id),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});

it('reducida en una mesa, la máquina sigue funcionando', async () => {
  const world = createStarterWorld();
  const { fragment, factor } = placeFragment(
    normalize(machine, 1),
    floor([20, 0, 20]),
    { ...PLAIN, scale: 0.2 },
    [],
  );
  expect(factor).toBeCloseTo(0.2);
  const spins = async (placed: Fragment) => {
    const game = await GameRuntime.create(
      createWorkshop(),
      withFragment({ ...world, entities: {}, connections: {}, programs: {} }, placed),
    );
    game.setPhase('running');
    const idle = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
    for (let i = 0; i < 120; i++) game.advance(1 / 60, idle);
    const result = placed.entities.map(({ id }) => game.motionOf(id).spin);
    game.dispose();
    return result;
  };
  const [normal, small] = [await spins(machine), await spins(fragment)];
  expect(Math.max(...normal)).toBeGreaterThan(1);
  small.forEach((spin, i) => expect(spin).toBeCloseTo(normal[i]!, 0));
});

it('se guardan, se vuelven a leer, cambian de nombre y se borran', async () => {
  const files = new Map<string, string>();
  vi.stubGlobal(
    'localStorage',
    new Proxy(
      {
        getItem: (key: string) => files.get(key) ?? null,
        setItem: (key: string, value: string) => void files.set(key, value),
        removeItem: (key: string) => void files.delete(key),
      },
      {
        ownKeys: () => [...files.keys()],
        getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
      },
    ),
  );
  const saved = () => useBlueprintStore.getState().blueprints;
  await startBlueprints(false);
  expect(saved()).toEqual([]);

  const world = createStarterWorld();
  useWorldStore.setState({ world });
  useEditorStore.setState({ selection: [Object.keys(world.entities)[0]!] });
  saveSelection();
  saveSelection();
  expect(files.size).toBe(2);
  const [second, first] = saved();
  expect(second!.name).toBe(`${first!.name} 2`);
  renameBlueprint(second!, 'Puente');
  await startBlueprints(false);
  expect(
    saved()
      .map(({ name }) => name)
      .sort(),
  ).toEqual([first!.name, 'Puente'].sort());

  saved().forEach(deleteBlueprint);
  expect(saved()).toEqual([]);
  expect(files.size).toBe(0);
  vi.unstubAllGlobals();
});

describe('piezas montadas desde la biblioteca', () => {
  /** Como un clic del jugador: coloca la pieza y la añade al laboratorio. */
  const click = (type: string, hit: SurfaceHit, params = {}): EntityRecord => {
    const { entities } = useWorldStore.getState().world;
    const part = createEntity(type, { params });
    addCopyOf(placeFragment(alone(part), hit, PLAIN, Object.values(entities)).fragment);
    return useWorldStore.getState().world.entities[useEditorStore.getState().selection[0]!]!;
  };
  const build = () => {
    useWorldStore.setState(
      createHistory({
        ...createStarterWorld(),
        entities: {},
        connections: {},
        controls: {},
        programs: {},
        running: [],
      }),
    );
    const motor = click('motor.electric', floor([0, 0, 0]));
    const gear = click('mechanics.gear', { target: motor, point: [0, 0.4, 0], normal: [0, 1, 0] });
    const axle = click('mechanics.axle', floor([0.64, 0, 0]));
    const side = (y: number): SurfaceHit => ({
      target: axle,
      point: [0.69, y, 0],
      normal: [1, 0, 0],
    });
    const driven = click('mechanics.gear', side(gear.transform.position[1]));
    const pulley = click('mechanics.pulley', side(0.8));
    const box = click('primitive.box', floor([3, 0, 0]));
    const button = click('automation.button', { target: box, point: [3, 1, 0], normal: [0, 1, 0] });
    return {
      mounted: [
        [gear, motor],
        [driven, axle],
        [pulley, axle],
        [button, box],
      ] as const,
      pulley,
      axle,
    };
  };
  const holderOf = (world: WorldDocument, { id }: EntityRecord) =>
    Object.values(world.connections).find(({ a }) => a === id)?.b;

  it('quedan unidas a la pieza en la que se montan', () => {
    const { mounted } = build();
    const { world } = useWorldStore.getState();
    for (const [piece, holder] of mounted) expect(holderOf(world, piece)).toBe(holder.id);
  });

  it('una polea no se sale de su eje al girar', async () => {
    const { pulley } = build();
    const game = await GameRuntime.create(createWorkshop(), useWorldStore.getState().world);
    game.setPhase('running');
    const still = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
    for (let i = 0; i < 600; i++) game.advance(1 / 60, still);
    expect(Math.abs(game.motionOf(pulley.id).spin)).toBeGreaterThan(1);
    expectVec(game.poseOf(pulley.id)!.position, pulley.transform.position, 2);
    game.dispose();
  }, 180_000);

  it('un laboratorio que perdió a qué se unían se repara al abrirlo', () => {
    const { mounted } = build();
    const { world } = useWorldStore.getState();
    const file = JSON.parse(serializeLab(world, 1));
    for (const link of Object.values<{ b?: string | null }>(file.world.connections)) {
      if (link.b !== null) delete link.b;
    }
    const repaired = parseLab(JSON.stringify(file)).world;
    for (const [piece, holder] of mounted) expect(holderOf(repaired, piece)).toBe(holder.id);
    expect(repaired.connections).toEqual(world.connections);
  });
});
