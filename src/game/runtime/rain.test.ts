import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { loadOn } from '@/lessons/car';
import type { MaterialId } from '@/materials/catalog';
import type { Fire } from './Fire';
import type { Heat } from './Heat';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
/** En el patio, y dentro de la nave. */
const YARD: Vec3 = [5, 0, 25];
const HALL: Vec3 = [0, 0, 0];
let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(entities: EntityRecord[], links: ConnectionRecord[] = [], rain = 40) {
  const starter = createStarterWorld();
  const world: WorldDocument = {
    ...starter,
    simulation: { ...starter.simulation, rain },
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: entities.map(({ id }) => id),
    controls: {},
    programs: {},
  };
  runtime?.dispose();
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number, until = () => false) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.advance(1 / 60, STILL);
      if (until()) return i / 60;
    }
    return Infinity;
  };
  const { heat, fire } = game as unknown as { heat: Heat; fire: Fire };
  return { game, run, heat, fire };
}
const put = (
  type: string,
  base: Vec3,
  [x, y, z]: Vec3,
  params: PartParams = {},
  materialId?: MaterialId,
) =>
  createEntity(type, {
    params,
    ...(materialId && { materialId }),
    anchored: true,
    transform: { position: [base[0] + x, base[1] + y, base[2] + z] },
  });
/** Un motor de 230 V con su enchufe. */
const plugged = (base: Vec3) => {
  const outlet = put('electric.outlet', base, [2, 1, 0]);
  const motor = put('motor.electric', base, [0, 1, 0], { voltage: 230 });
  const cord = createConnection('cord', outlet.id, motor.id, { terminals: ['+', '+'] });
  return { outlet, motor, cord };
};
const roof = (base: Vec3) =>
  put('primitive.box', base, [0, 3, 0], { width: 3, height: 0.1, depth: 3 }, 'steel');
const log = (base: Vec3) =>
  put('primitive.box', base, [0, 0.5, 0], { width: 0.4, height: 0.4, depth: 0.4 }, 'wood');

describe('lluvia', () => {
  it('cortocircuita lo enchufado en el patio, pero no bajo techo', async () => {
    const wet = async (base: Vec3, ...more: EntityRecord[]) => {
      const { outlet, motor, cord } = plugged(base);
      const { game, run } = await play([outlet, motor, ...more], [cord]);
      run(4);
      return [game.isBroken(motor.id), game.isBroken(outlet.id)];
    };
    expect(await wet(YARD)).toEqual([true, true]);
    expect(await wet(HALL)).toEqual([false, false]);
    // Un tejado hecho por el jugador también vale.
    expect(await wet(YARD, roof(YARD))).toEqual([false, false]);
  });

  it('sin lluvia no se moja nada', async () => {
    const { outlet, motor, cord } = plugged(YARD);
    const { game, run } = await play([outlet, motor], [cord], 0);
    run(3);
    expect(game.wetnessOf(motor.id)).toBe(0);
    expect(game.isBroken(motor.id)).toBe(false);
  });

  it('apaga la madera, antes cuanto más llueve, y no la que está a cubierto', async () => {
    const lasts = async (rain: number, ...more: EntityRecord[]) => {
      const wood = log(YARD);
      const { game, run, fire } = await play([wood, ...more], [], rain);
      run(0.1);
      fire.ignite(wood.id);
      return run(30, () => !game.burnOf(wood.id)?.burning);
    };
    const [storm, shower] = [await lasts(40), await lasts(8)];
    expect(storm).toBeGreaterThan(2);
    expect(storm).toBeLessThan(8);
    expect(shower).toBeGreaterThan(storm * 2);
    expect(shower).toBeLessThan(30);
    expect(await lasts(40, roof(YARD))).toBe(Infinity);
  });

  it('enfría el metal caliente más deprisa', async () => {
    const after = async (rain: number) => {
      const steel = put(
        'primitive.box',
        YARD,
        [0, 0.5, 0],
        { width: 0.2, height: 0.05, depth: 0.2 },
        'steel',
      );
      const { game, run, heat } = await play([steel], [], rain);
      heat.recast(steel, 300, 0);
      run(60);
      return game.glowOf(steel.id);
    };
    const [dry, wet] = [300 - (await after(0)), 300 - (await after(40))];
    expect(dry).toBeGreaterThan(1);
    expect(wet).toBeGreaterThan(dry * 2);
  });

  it('un coche eléctrico aguanta la lluvia', async () => {
    const car = createEntity('vehicle.kart', {
      transform: { position: [YARD[0], 0.6, YARD[2]] },
    });
    const motor = loadOn(car, 'motor.traction', {}, [-0.2, 0, 0]);
    const pack = loadOn(car, 'electric.pack', {}, [0.17, 0, 0]);
    const wires = ['+', '-'].map((end) =>
      createConnection('wire', pack.piece.id, motor.piece.id, { terminals: [end, end] }),
    );
    const entities = [car, motor.piece, pack.piece];
    const { game, run } = await play(entities, [motor.link, pack.link, ...wires]);
    run(4);
    for (const { id } of entities) {
      expect(game.wetnessOf(id)).toBe(0);
      expect(game.isBroken(id)).toBe(false);
    }
  });
});

describe('recoger lluvia', () => {
  /** cm que sube el agua en un minuto. */
  const risesIn = async (piece: EntityRecord, rain: number, ...more: EntityRecord[]) => {
    const { game, run } = await play([piece, ...more], [], rain);
    const height = piece.params.height!;
    run(0.5);
    const before = game.levelOf(piece);
    run(60);
    return (game.levelOf(piece) - before) * height * 100;
  };
  const tank = (base: Vec3, radius = 0.3) =>
    put('fluid.tank', base, [0, 0.46, 0], { fill: 10, radius });

  it('en un minuto deja lo de una hora, sea ancho o estrecho, y no bajo techo', async () => {
    const wide = await risesIn(tank(YARD), 40);
    expect(wide).toBeGreaterThan(3.6);
    expect(wide).toBeLessThan(4.4);
    expect(await risesIn(tank(YARD, 0.15), 40)).toBeCloseTo(wide, 0);
    expect(await risesIn(tank(YARD), 10)).toBeCloseTo(wide / 4, 0);
    expect(await risesIn(tank(HALL), 40)).toBeCloseTo(0, 5);
    expect(await risesIn(tank(YARD), 40, roof(YARD))).toBeCloseTo(0, 5);
  });

  it('un vaso también, y diluye lo que tenga; por una boca estrecha entra menos', async () => {
    const cup = (type: string) =>
      put(type, YARD, [0, 0.5, 0], { substance: 1, concentration: 0.1, fill: 30 });
    const gained = async (type: string) => {
      const piece = cup(type);
      const { game, run } = await play([piece]);
      run(0.5);
      const { volume, reading } = game.mixtureOf(piece)!;
      const { ph } = reading;
      run(60);
      const after = game.mixtureOf(piece)!;
      expect(after.reading.ph).toBeGreaterThan(ph);
      return after.volume - volume;
    };
    expect(await gained('chemistry.beaker')).toBeGreaterThan(
      (await gained('chemistry.erlenmeyer')) * 3,
    );
  });

  it('lleno no pasa del borde', async () => {
    const full = put('fluid.tank', YARD, [0, 0.46, 0], { fill: 99.9 });
    const { game, run } = await play([full], [], 50);
    run(20);
    expect(game.levelOf(full)).toBeCloseTo(1, 6);
  });
});

describe('agua derramada', () => {
  const beaker = () =>
    createEntity('chemistry.beaker', {
      params: { fill: 90 },
      anchored: true,
      transform: { position: [1.5, 0.3, 0] },
    });
  /** Con el vaso en la mano, lo echa encima de un punto. */
  const spillOn = (game: GameRuntime, cup: EntityRecord, spot: Vec3) => {
    expect(game.hold(cup.id)).toBe(true);
    game.moveHand({ position: [0.4, 1.5, 0.6], rotation: [0, 0, 0, 1] }, [-1, 0, 0]);
    game.spill(spot);
  };

  it('un vaso de agua apaga un cubo de madera, y se gasta', async () => {
    const [wood, cup] = [log(HALL), beaker()];
    const { game, run, fire } = await play([wood, cup], [], 0);
    const before = game.mixtureOf(cup)!.volume;
    run(0.1);
    fire.ignite(wood.id);
    spillOn(game, cup, [0, 0.7, 0]);
    expect(run(10, () => !game.burnOf(wood.id)?.burning)).toBeLessThan(10);
    expect(game.mixtureOf(cup)!.volume).toBeLessThan(before * 0.9);
  });

  it('sobre un aparato enchufado lo cortocircuita', async () => {
    const { outlet, motor, cord } = plugged(HALL);
    const cup = beaker();
    const { game, run } = await play([outlet, motor, cup], [cord], 0);
    run(0.5);
    spillOn(game, cup, [0.1, 1.15, 0]);
    run(5);
    expect(game.isBroken(motor.id)).toBe(true);
    expect(game.isBroken(outlet.id)).toBe(true);
  });
});
