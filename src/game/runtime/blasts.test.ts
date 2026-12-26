import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import { PLACES } from '@/entities/simulation';
import { SUBSTANCES } from '@/entities/substances';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { ROOM } from '@/game/level/dimensions';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime, type Bang } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const EARTH = createStarterWorld().simulation;
const substance = (name: string) => SUBSTANCES.findIndex((item) => item.name.startsWith(name));

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(
  entities: EntityRecord[],
  links: ConnectionRecord[] = [],
  { simulation = EARTH as WorldDocument['simulation'], live = true } = {},
) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    simulation,
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: live ? entities.map(({ id }) => id) : [],
    controls: {},
    programs: {},
  };
  runtime?.dispose();
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const bangs: Bang[] = [];
  const run = (seconds: number, until = () => false) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.advance(1 / 60, STILL);
      bangs.push(...game.takeBangs());
      if (until()) return i / 60;
    }
    return Infinity;
  };
  return { game, world, run, bangs };
}
const put = (type: string, position: Vec3, params: PartParams = {}, options: EntityOptions = {}) =>
  createEntity(type, { params, ...options, transform: { position, ...options.transform } });
const fixed = { anchored: true };
const plank = (materialId: EntityRecord['materialId'], x: number) =>
  put('primitive.box', [x, 0.5, 0], { width: 0.05, height: 1, depth: 1 }, { materialId, ...fixed });
const laser = (power: number, params: PartParams = {}) =>
  put('optics.laser', [0, 0.2, 0], { power, ...params }, fixed);

describe('láser que quema', () => {
  it.each(['wood', 'cardboard', 'paper', 'foam'] as const)(
    'con 20 W prende %s, y se consume',
    async (id) => {
      const target = plank(id, 1);
      const { game, run, bangs } = await play([laser(20), target]);
      run(8, () => game.burnOf(target.id)?.burning === true);
      expect(game.burnOf(target.id)!.burning).toBe(true);
      run(30, () => game.isGone(target.id));
      expect(bangs.map(({ kind }) => kind)).toEqual(['burnt']);
      // Ya no tapa el rayo.
      run(0.1);
      expect(game.lightPaths[0]!.end).not.toBe(target.id);
    },
  );

  it('un puntero de 5 mW no quema nada, y el acero no arde ni con 100 W', async () => {
    const wood = plank('wood', 1);
    const weak = await play([laser(0.005), wood]);
    weak.run(20);
    expect(weak.game.burnOf(wood.id)!.marks).toHaveLength(0);
    const steel = plank('steel', 1);
    const strong = await play([laser(100), steel]);
    strong.run(5);
    expect(strong.game.burnOf(steel.id)).toBeNull();
  });

  it('cuenta la distancia: lo que de cerca prende, de lejos ni se marca', async () => {
    const [near, far] = [plank('wood', 0.6), plank('wood', 11)];
    const close = await play([laser(3), near]);
    const wait = close.run(20, () => close.game.burnOf(near.id)?.burning === true);
    expect(wait).toBeLessThan(5);
    const away = await play([laser(3), far]);
    away.run(20);
    expect(away.game.burnOf(far.id)!.burning).toBe(false);
    expect(away.game.lightPaths[0]!.spot).toBeGreaterThan(close.game.lightPaths[0]?.spot ?? 0);
  });

  it('una lente lo concentra: en su foco quema lo que sin ella no', async () => {
    const target = plank('wood', 3.825);
    const beam = () => laser(1.5, { axis: 0.2, divergence: 1.5 });
    const bare = await play([beam(), target]);
    bare.run(15);
    expect(bare.game.burnOf(target.id)!.burning).toBe(false);
    const lens = put('optics.converging', [3, 0.2, 0], { focal: 0.8 }, fixed);
    const focused = await play([beam(), lens, target]);
    focused.run(15, () => focused.game.burnOf(target.id)?.burning === true);
    expect(focused.game.burnOf(target.id)!.burning).toBe(true);
    expect(focused.game.lightPaths[0]!.spot).toBeLessThan(0.0014);
  });

  it('sin aire se marca, pero no arde', async () => {
    const target = plank('paper', 1);
    const { game, run } = await play([laser(20), target], [], {
      simulation: { ...EARTH, ...PLACES[1].rules },
    });
    run(5);
    expect(game.burnOf(target.id)!.marks.length).toBeGreaterThan(0);
    expect(game.burnOf(target.id)!.burning).toBe(false);
  });

  it('el fuego pasa a lo que toca, no a lo que está lejos', async () => {
    const [first, touching, apart] = [plank('paper', 1), plank('wood', 1.06), plank('paper', 2.5)];
    const { game, run } = await play([laser(20), first, touching, apart]);
    run(6);
    expect(game.burnOf(touching.id)!.burning).toBe(true);
    expect(game.burnOf(apart.id)).toBeNull();
  });

  it('parado, pide que se empiece a usar; construyendo, no', async () => {
    const target = plank('wood', 1);
    const { game, run } = await play([laser(20), target], [], { live: false });
    run(0.1);
    expect(game.takeStirred()).toEqual([target.id]);
    game.protect(true);
    run(0.1);
    game.takeStirred();
    run(0.1);
    expect(game.takeStirred()).toEqual([]);
  });
});

describe('globos', () => {
  it('el de helio sube, el de CO₂ cae', async () => {
    const [helium, carbonic] = [
      put('chemistry.balloon', [0, 1, 0]),
      put('chemistry.balloon', [1, 1, 0], { gas: 4 }),
    ];
    const { game, run } = await play([helium, carbonic]);
    run(1.5);
    const height = (piece: EntityRecord) => game.poseOf(piece.id)!.position[1];
    expect(height(helium)).toBeGreaterThan(2);
    expect(height(carbonic)).toBeLessThan(0.6);
  });

  it('levanta lo que pese menos que su empuje: unos 9 g con 14 cm de radio', async () => {
    const lifts = async (grams: number) => {
      const side = Math.cbrt(grams / 1000 / 650);
      const load = put(
        'primitive.box',
        [0, 0.6, 0],
        { width: side, height: side, depth: side },
        { materialId: 'wood' },
      );
      const balloon = put('chemistry.balloon', [0, 1.2, 0]);
      const rope = createConnection('rope', balloon.id, load.id, {
        anchorA: [0, -0.168, 0],
        anchorB: [0, side / 2, 0],
      });
      const { game, run } = await play([balloon, load], [rope]);
      run(3);
      return game.poseOf(load.id)!.position[1];
    };
    expect(await lifts(5)).toBeGreaterThan(1);
    expect(await lifts(15)).toBeLessThan(0.1);
  });

  it('un láser lo revienta de cerca, no de lejos; y uno rojo aguanta mejor el rojo', async () => {
    const time = async (x: number, power: number, color: number) => {
      const balloon = put('chemistry.balloon', [x, 0.2, 0], { gas: 3, color }, fixed);
      const { game, run } = await play([laser(power), balloon]);
      return run(4, () => game.isGone(balloon.id));
    };
    expect(await time(0.6, 0.15, 1)).toBeLessThan(1);
    expect(await time(9, 0.15, 1)).toBe(Infinity);
    expect(await time(0.6, 0.15, 0)).toBe(Infinity);
  });

  it('al reventar suelta lo que llevaba, desde donde está', async () => {
    const load = put(
      'primitive.box',
      [0, 0.6, 0],
      { width: 0.02, height: 0.02, depth: 0.02 },
      { materialId: 'wood' },
    );
    const balloon = put('chemistry.balloon', [0, 1.2, 0]);
    const cone = put(
      'primitive.cone',
      [0, 3, 0],
      { radius: 0.1, height: 0.4 },
      {
        ...fixed,
        transform: { rotation: quatFromEuler(Math.PI, 0, 0) },
      },
    );
    const rope = createConnection('rope', balloon.id, load.id, { anchorA: [0, -0.168, 0] });
    const { game, run, bangs } = await play([balloon, load, cone], [rope]);
    run(6, () => game.isGone(balloon.id));
    expect(bangs.map(({ kind }) => kind)).toEqual(['pop']);
    const height = game.poseOf(load.id)!.position[1];
    expect(height).toBeGreaterThan(1);
    run(3);
    expect(game.poseOf(load.id)!.position[1]).toBeLessThan(0.1);
  });

  const capped = (vessel: EntityRecord, radius: number) => {
    const { entity, connection } = placePart(
      put('chemistry.balloon', [0, 0, 0], { gas: 1, radius }),
      { target: vessel, point: vessel.transform.position, normal: [0, 1, 0] },
      { yaw: 0, grid: null },
      [vessel],
    );
    return { balloon: entity, link: connection! };
  };

  it('puesto en un tubo de ensayo, se hincha con el gas de la reacción; si no cabe, revienta', async () => {
    const inflate = async (radius: number) => {
      const tube = put(
        'chemistry.tube',
        [0, 0.2, 0],
        { substance: 3, concentration: 0.3, fill: 60 },
        fixed,
      );
      const { balloon, link } = capped(tube, radius);
      const { game, run, bangs } = await play([tube, balloon], [link]);
      expect(game.canHold(tube)).toBe(false);
      const limp = game.balloonOf(balloon.id)!.radius;
      expect(game.spoon(tube.id, 4, 20)).toBeCloseTo(20, 1);
      run(15);
      return { limp, reading: game.balloonOf(balloon.id), bangs };
    };
    const { limp, reading } = await inflate(0.14);
    expect(reading!.radius).toBeGreaterThan(limp * 1.8);
    // Casi todo el gas de 20 g de bicarbonato: 0,24 mol.
    expect(reading!.moles).toBeGreaterThan(0.17);
    expect(reading!.moles).toBeLessThan(0.24);
    expect((await inflate(0.08)).bangs.map(({ kind }) => kind)).toEqual(['pop']);
  });

  it('no se escapa por los lucernarios del tejado, y la luz los sigue atravesando', async () => {
    const balloon = put('chemistry.balloon', [1, 5.5, 2.4]);
    const { game, run } = await play([balloon]);
    run(6);
    expect(game.poseOf(balloon.id)!.position[1]).toBeLessThan(ROOM.height + 0.2);
    expect(game.poseOf(balloon.id)!.position[1]).toBeGreaterThan(ROOM.height - 1.5);
    expect(game.pick([3, 5, 2.4], [0, 1, 0])).toBeNull();
  });

  it('en la Luna revienta: no hay aire que lo apriete', async () => {
    const balloon = put('chemistry.balloon', [0, 1, 0]);
    const { game, run } = await play([balloon], [], {
      simulation: { ...EARTH, ...PLACES[1].rules },
    });
    run(0.1);
    expect(game.isGone(balloon.id)).toBe(true);
  });

  it('el de hidrógeno explota con el láser; el de helio solo hace pum', async () => {
    const kinds = async (gas: number) => {
      const balloon = put('chemistry.balloon', [1, 0.2, 0], { gas, color: 5 }, fixed);
      const { run, bangs } = await play([laser(1), balloon]);
      run(2);
      return bangs.map(({ kind }) => kind);
    };
    expect(await kinds(2)).toEqual(['hydrogen']);
    expect(await kinds(0)).toEqual(['pop']);
  });
});

it('abrir otro laboratorio antes del primer instante no tira la física', async () => {
  const cubes = (count: number) =>
    Array.from({ length: count }, (_, i) => put('primitive.box', [i * 1.5, 1, 0]));
  const { game, world, run } = await play(cubes(4));
  const next = cubes(3);
  game.sync({
    ...world,
    entities: Object.fromEntries(next.map((entity) => [entity.id, entity])),
    running: next.map(({ id }) => id),
  });
  expect(() => run(0.5)).not.toThrow();
});

describe('metales alcalinos en agua', () => {
  const water = (type: string, y: number) => put(type, [0, y, 0], { fill: 50 }, fixed);
  const drop = async (
    type: string,
    y: number,
    metal: string,
    grams: number,
    more: EntityRecord[] = [],
  ) => {
    const vessel = water(type, y);
    const played = await play([vessel, ...more]);
    played.game.spoon(vessel.id, substance(metal), grams);
    played.run(3);
    return { ...played, vessel };
  };

  it('con poco sodio burbujea; con mucho, explota y rompe el vaso', async () => {
    const little = await drop('chemistry.beaker', 0.18, 'Sodio', 1);
    expect(little.bangs).toEqual([]);
    const lot = await drop('chemistry.beaker', 0.18, 'Sodio', 60);
    expect(lot.bangs.map(({ kind }) => kind)).toEqual(['metal', 'shatter']);
    expect(lot.game.mixtureOf(lot.vessel)!.volume).toBe(0);
  });

  it('una cuba grande aguanta lo que rompe un vaso, pero salpica', async () => {
    const { bangs, game, vessel } = await drop('chemistry.tub', 0.175, 'Sodio', 12);
    expect(bangs.map(({ kind }) => kind)).toEqual(['metal']);
    expect(game.mixtureOf(vessel)!.level).toBeLessThan(0.5);
    const beaker = await drop('chemistry.beaker', 0.18, 'Sodio', 12);
    expect(beaker.bangs.map(({ kind }) => kind)).toContain('shatter');
  });

  it('con los mismos gramos, cuanto más abajo en la columna, más violento', async () => {
    const explodes = async (metal: string) =>
      (await drop('chemistry.tub', 0.175, metal, 2)).bangs.length > 0;
    expect(await explodes('Litio')).toBe(false);
    expect(await explodes('Sodio')).toBe(false);
    expect(await explodes('Potasio')).toBe(true);
    expect(await explodes('Cesio')).toBe(true);
  });

  it('empuja más lo que está cerca que lo que está lejos', async () => {
    const cube = (x: number) =>
      put(
        'primitive.box',
        [x, 0.1, 0],
        { width: 0.2, height: 0.2, depth: 0.2 },
        { materialId: 'wood' },
      );
    const [near, far] = [cube(0.8), cube(4)];
    const { game } = await drop('chemistry.beaker', 0.18, 'Sodio', 100, [near, far]);
    const moved = (piece: EntityRecord) =>
      Math.abs(game.poseOf(piece.id)!.position[0] - piece.transform.position[0]);
    expect(moved(near)).toBeGreaterThan(0.05);
    expect(moved(far)).toBeLessThan(moved(near) / 4);
  });

  it('lo roto vuelve entero al restaurarlo', async () => {
    const { game, vessel } = await drop('chemistry.beaker', 0.18, 'Potasio', 60);
    expect(game.lost).toEqual([vessel.id]);
    game.restoreLost();
    expect(game.lost).toEqual([]);
    expect(game.mixtureOf(vessel)!.level).toBeCloseTo(0.5, 5);
  });
});
