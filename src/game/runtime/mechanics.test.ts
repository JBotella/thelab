import { afterEach, describe, expect, it } from 'vitest';
import { pitchRadius } from '@/core/gear';
import { degToRad, quatFromEuler, rotate, type Quat, type Vec3 } from '@/core/math';
import {
  createConnection,
  type ConnectionKind,
  type ConnectionRecord,
} from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { onSupports } from './supports.testing';
import { GameRuntime } from './GameRuntime';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
const MODULE = 0.04;
let runtime: GameRuntime;
let world: WorldDocument;
afterEach(() => runtime?.dispose());

async function start(
  entities: EntityRecord[],
  connections: ConnectionRecord[],
  options: Partial<WorldDocument> = {},
) {
  world = onSupports({
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((e) => [e.id, e])),
    connections: Object.fromEntries(connections.map((c) => [c.id, c])),
    ...options,
  });
  runtime = await GameRuntime.create(createWorkshop(), world);
}
function run(seconds: number) {
  for (let i = 0; i < Math.round(seconds * 60); i++) runtime.advance(1 / 60, IDLE);
}
const part = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position, ...options.transform } });
const gear = (position: Vec3, teeth: number, options: EntityOptions = {}) =>
  part('mechanics.gear', position, { ...options, params: { teeth, module: MODULE } });
const motor = (position: Vec3, speed = 60, torque = 1000) =>
  part('motor.electric', position, { anchored: true, params: { speed, torque } });
const join = (
  kind: ConnectionKind,
  a: EntityRecord,
  b: EntityRecord | null,
  options?: Parameters<typeof createConnection>[3],
) => createConnection(kind, a.id, b?.id ?? null, options);

const radius = (teeth: number) => pitchRadius({ teeth, module: MODULE });
const rpm = (entity: EntityRecord) => (runtime.motionOf(entity.id).spin * 60) / (2 * Math.PI);

/** Acumula el giro con signo alrededor de Y, en radianes, mientras avanza. */
function turns(entities: EntityRecord[], seconds: number): number[] {
  const yaw = (e: EntityRecord) => {
    const [x, , z] = rotate(runtime.poseOf(e.id)!.rotation as Quat, [1, 0, 0]);
    return Math.atan2(-z, x);
  };
  const total = entities.map(() => 0);
  let last = entities.map(yaw);
  for (let i = 0; i < seconds * 60; i++) {
    run(1 / 60);
    const now = entities.map(yaw);
    now.forEach((value, k) => {
      const step = value - last[k]!;
      total[k]! += step - Math.round(step / (2 * Math.PI)) * 2 * Math.PI;
    });
    last = now;
  }
  return total;
}

/** Motor con un engranaje en su eje y otro que engrana, sujeto al escenario. */
function gearPair(teethA: number, teethB: number, speed = 60, torque = 1000) {
  const drive = motor([0, 1, 0], speed, torque);
  const a = gear([0, 1.3, 0], teethA);
  const b = gear([radius(teethA) + radius(teethB), 1.3, 0], teethB);
  return { drive, a, b, links: [join('hinge', a, drive), join('hinge', b, null)] };
}

describe('motor y engranajes', () => {
  it('el motor alcanza su velocidad y cambia de sentido con el signo', async () => {
    for (const speed of [60, -30]) {
      const drive = motor([0, 1, 0], speed);
      const a = gear([0, 1.3, 0], 20);
      await start([drive, a], [join('hinge', a, drive)]);
      runtime.setPhase('running');
      run(2);
      const [turned] = turns([a], 1);
      expect(turned! / (2 * Math.PI)).toBeCloseTo(speed / 60, 1);
      runtime.dispose();
    }
    await start([], []);
  });

  it('transmite con la relación de dientes, en sentido contrario y sin desfase', async () => {
    const { drive, a, b, links } = gearPair(12, 36);
    await start([drive, a, b], links);
    runtime.setPhase('running');
    const [ta, tb] = turns([a, b], 20);
    expect(Math.abs(ta!)).toBeGreaterThan(100);
    // Menos de un diez por ciento de un diente tras unas 20 vueltas.
    const tooth = (2 * Math.PI) / 12;
    expect(Math.abs(ta! + tb! * 3)).toBeLessThan(tooth * 0.1);
  });

  it('también si el eje de uno apunta al revés', async () => {
    const { drive, a, b, links } = gearPair(16, 16);
    // Dado la vuelta: su eje apunta hacia abajo, como un engranaje montado desde el otro lado.
    const flipped = { ...b, transform: { ...b.transform, rotation: quatFromEuler(Math.PI, 0, 0) } };
    const hinge = join('hinge', flipped, null, { anchorA: [0, 0.05, 0] });
    await start([drive, a, flipped], [links[0]!, hinge]);
    runtime.setPhase('running');
    const [ta, tb] = turns([a, flipped], 3);
    expect(Math.abs(ta!)).toBeGreaterThan(10);
    // Vistos desde arriba, giran en sentidos contrarios y lo mismo.
    expect(Math.abs(ta! + tb!)).toBeLessThan(0.2);
  });

  it('un tren largo también mantiene la relación', async () => {
    const drive = motor([-3, 1, 0], 90);
    const teeth = [12, 20, 12, 30, 12, 24];
    let x = -3;
    const gears = teeth.map((n, i) => {
      if (i > 0) x += radius(teeth[i - 1]!) + radius(n);
      return gear([x, 1.3, 0], n);
    });
    const links = gears.map((g, i) => join('hinge', g, i === 0 ? drive : null));
    await start([drive, ...gears], links);
    runtime.setPhase('running');
    run(4);
    expect(rpm(gears[0]!)).toBeGreaterThan(80);
    expect(rpm(gears[5]!) / rpm(gears[0]!)).toBeCloseTo(12 / 24, 2);
  });

  it('un engranaje compuesto multiplica la reducción', async () => {
    const drive = motor([0, 1, 0], 120);
    const a = gear([0, 1.3, 0], 10);
    const big = gear([radius(10) + radius(40), 1.3, 0], 40);
    const small = gear([radius(10) + radius(40), 1.45, 0], 10);
    const out = gear([radius(10) + radius(40) + radius(10) + radius(40), 1.45, 0], 40);
    await start(
      [drive, a, big, small, out],
      [
        join('hinge', a, drive),
        join('hinge', big, null),
        join('weld', small, big),
        join('hinge', out, null),
      ],
    );
    runtime.setPhase('running');
    const [input, output] = turns([a, out], 15);
    expect(output!).toBeGreaterThan(8);
    expect(input! / output!).toBeCloseTo(16, 1);
  });

  it('la reducción multiplica el par: levanta lo que el motor solo no puede', async () => {
    // Brazo horizontal de 2 m con un peso en la punta: hacen falta unos 1.500 N·m.
    const build = (teethB: number) => {
      const turned = quatFromEuler(Math.PI / 2, 0, 0);
      const place = (entity: EntityRecord): EntityRecord => ({
        ...entity,
        transform: { position: entity.transform.position, rotation: turned },
      });
      const drive = place(motor([0, 3, 0], -20, 400));
      const a = place(gear([0, 3, 0.3], 12));
      const b = place(gear([radius(12) + radius(teethB), 3, 0.3], teethB));
      const arm = part('primitive.box', [b.transform.position[0] + 1, 3, 0.5], {
        params: { width: 2, height: 0.1, depth: 0.1 },
        materialId: 'wood',
      });
      const weight = part('primitive.box', [b.transform.position[0] + 2, 3, 0.5], {
        params: { width: 0.2, height: 0.2, depth: 0.2 },
        materialId: 'steel',
      });
      const links = [
        join('hinge', a, drive),
        join('hinge', b, null),
        join('weld', arm, b),
        join('weld', weight, arm),
      ];
      return { entities: [drive, a, b, arm, weight], links, weight };
    };
    const highest = async (teeth: number) => {
      const { entities, links, weight } = build(teeth);
      await start(entities, links);
      runtime.setPhase('running');
      let top = -Infinity;
      for (let i = 0; i < 60; i++) {
        run(0.1);
        top = Math.max(top, runtime.poseOf(weight.id)!.position[1]);
      }
      runtime.dispose();
      return top;
    };
    expect(await highest(12)).toBeLessThan(3.1);
    expect(await highest(72)).toBeGreaterThan(4);
    await start([], []);
  });

  it('una correa mantiene el sentido y la relación de radios', async () => {
    const drive = motor([0, 1, 0]);
    const small = part('mechanics.pulley', [0, 1.3, 0], { params: { radius: 0.2 } });
    const large = part('mechanics.pulley', [1.5, 1.3, 0], { params: { radius: 0.4 } });
    await start(
      [drive, small, large],
      [join('hinge', small, drive), join('hinge', large, null), join('belt', small, large)],
    );
    runtime.setPhase('running');
    const [a, b] = turns([small, large], 10);
    expect(a!).toBeGreaterThan(50);
    expect(a! / b!).toBeCloseTo(2, 2);
  });

  it('un tren planetario: el brazo gira según la relación con el sol fijo', async () => {
    const sun = gear([0, 1, 0], 20, { anchored: true });
    const arm = part('primitive.box', [0.4, 1.2, 0], {
      params: { width: 1, height: 0.1, depth: 0.1 },
    });
    const planet = gear([radius(20) + radius(20), 1, 0], 20);
    const drive = part('motor.electric', [0, 2, 0], {
      anchored: true,
      transform: { rotation: quatFromEuler(Math.PI, 0, 0) },
    });
    await start(
      [sun, arm, planet, drive],
      [
        join('hinge', arm, sun, { anchorA: [-0.4, 0, 0] }),
        join('hinge', arm, drive, { anchorA: [-0.4, 0, 0] }),
        join('hinge', planet, arm),
      ],
    );
    runtime.setPhase('running');
    const [armTurn, planetTurn] = turns([arm, planet], 8);
    expect(Math.abs(armTurn!)).toBeGreaterThan(30);
    // Con sol fijo e igual número de dientes, el planeta da dos vueltas por cada una del brazo.
    expect(planetTurn! / armTurn!).toBeCloseTo(2, 1);
  });
});

describe('uniones', () => {
  it('lo soldado cae como una sola pieza rígida', async () => {
    const a = part('primitive.box', [0, 3, 0]);
    const b = part('primitive.box', [1.5, 3.5, 0], {
      transform: { rotation: quatFromEuler(0.2, 0.4, 0) },
    });
    await start([a, b], [join('weld', b, a)]);
    expect(runtime.poseOf(b.id)).toEqual(b.transform);
    runtime.setPhase('running');
    run(3);
    const [pa, pb] = [runtime.poseOf(a.id)!, runtime.poseOf(b.id)!];
    expect(pa.position[1]).toBeLessThan(2);
    const gap = Math.hypot(...pb.position.map((v, i) => v - pa.position[i]!));
    expect(gap).toBeCloseTo(Math.hypot(1.5, 0.5), 4);
  });

  it('soldar a una pieza fija sujeta a las dos', async () => {
    const wall = part('primitive.box', [0, 3, 0], { anchored: true });
    const shelf = part('primitive.box', [1, 3, 0]);
    await start([wall, shelf], [join('weld', shelf, wall)]);
    runtime.setPhase('running');
    run(2);
    expect(runtime.poseOf(shelf.id)).toEqual(shelf.transform);
  });

  it('un péndulo con bisagra conserva su largo y oscila en un plano', async () => {
    const bar = part('primitive.box', [0.75, 3, 0], {
      params: { width: 1.5, height: 0.1, depth: 0.1 },
    });
    await start([bar], [join('hinge', bar, null, { anchorA: [-0.75, 0, 0], axis: [0, 0, 1] })]);
    runtime.setPhase('running');
    let [low, high] = [Infinity, -Infinity];
    for (let i = 0; i < 40; i++) {
      run(0.1);
      const [x, y, z] = runtime.poseOf(bar.id)!.position;
      expect(Math.hypot(x, y - 3)).toBeCloseTo(0.75, 1);
      expect(z).toBeCloseTo(0, 2);
      [low, high] = [Math.min(low, x), Math.max(high, x)];
    }
    expect(low).toBeLessThan(-0.5);
    expect(high).toBeGreaterThan(0.5);
  });

  it('una corredera solo se mueve en su dirección y hasta su recorrido', async () => {
    const block = part('primitive.box', [0, 3, 0]);
    await start([block], [join('slider', block, null)]);
    runtime.setPhase('running');
    run(3);
    const [x, y, z] = runtime.poseOf(block.id)!.position;
    expect([x, z].every((v) => Math.abs(v) < 0.01)).toBe(true);
    expect(y).toBeCloseTo(2.5, 1);
  });

  it('un muelle se estira según la ley de Hooke', async () => {
    const block = part('primitive.box', [0, 2, 0], {
      params: { width: 0.4, height: 0.4, depth: 0.4 },
    });
    const spring = join('spring', block, null, { anchorA: [0, 0.2, 0], anchorB: [0, 4, 0] });
    await start([block], [{ ...spring, params: { stiffness: 2000, damping: 300 } }]);
    runtime.setPhase('running');
    run(8);
    const weight = 0.4 ** 3 * 650 * 9.81;
    expect(2 - runtime.poseOf(block.id)!.position[1]).toBeCloseTo(weight / 2000, 1);
  });

  it('biela y manivela: el giro del motor mueve un pistón de ida y vuelta', async () => {
    const drive = motor([0, 1, 0], 60);
    const crank = gear([0, 1.3, 0], 20);
    const rod = part('primitive.box', [0.8, 1.45, 0], {
      params: { width: 1, height: 0.06, depth: 0.06 },
    });
    const piston = part('primitive.box', [1.3, 1.6, 0], {
      params: { width: 0.2, height: 0.2, depth: 0.2 },
    });
    const slider = join('slider', piston, null, { axis: [1, 0, 0] });
    await start(
      [drive, crank, rod, piston],
      [
        join('hinge', crank, drive),
        join('hinge', rod, crank, { anchorA: [-0.5, 0, 0] }),
        join('hinge', piston, rod),
        { ...slider, params: { travel: 2 } },
      ],
    );
    runtime.setPhase('running');
    run(1);
    const positions = Array.from({ length: 120 }, () => {
      run(1 / 60);
      const [x, y, z] = runtime.poseOf(piston.id)!.position;
      expect(Math.hypot(y - 1.6, z)).toBeLessThan(0.02);
      return x;
    });
    // Carrera: dos veces la distancia del pasador al centro (0,3 m).
    expect(Math.max(...positions) - Math.min(...positions)).toBeCloseTo(0.6, 1);
  });

  it('un coche con motores avanza recto', async () => {
    const chassis = part('primitive.box', [-3, 0.6, 2], {
      params: { width: 2, height: 0.2, depth: 1 },
    });
    const side = degToRad(90);
    const pieces: EntityRecord[] = [chassis];
    const links: ConnectionRecord[] = [];
    for (const x of [-3.7, -2.3]) {
      for (const sign of [1, -1]) {
        const rotation = quatFromEuler(sign * side, 0, 0);
        const drive = part('motor.electric', [x, 0.45, 2 + sign * 0.3], {
          params: { radius: 0.1, height: 0.2, speed: sign * -60, torque: 300 },
          transform: { rotation },
        });
        const wheel = part('mechanics.wheel', [x, 0.45, 2 + sign * 0.65], {
          transform: { rotation },
        });
        pieces.push(drive, wheel);
        links.push(join('weld', drive, chassis), join('hinge', wheel, drive));
      }
    }
    await start(pieces, links);
    runtime.setPhase('running');
    run(3);
    const [x, y, z] = runtime.poseOf(chassis.id)!.position;
    expect(x + 3).toBeGreaterThan(3);
    expect(Math.abs(z - 2)).toBeLessThan(0.15);
    expect(y).toBeGreaterThan(0.4);
  });
});

describe('mecanismos siempre en marcha', () => {
  it('funcionan sin simular, y el resto sigue quieto', async () => {
    const { drive, a, b, links } = gearPair(16, 16);
    const cube = part('primitive.box', [-2, 3, 0]);
    // Basta nombrar una pieza: el otro engranaje pertenece al mecanismo por engranar con él.
    await start([drive, a, b, cube], links, { running: [drive.id] });
    run(3);
    expect(rpm(b)).toBeCloseTo(60, -1);
    expect(runtime.poseOf(cube.id)).toEqual(cube.transform);
    expect(runtime.elapsed).toBe(0);
  });

  it('iniciar, reiniciar, detener y editar otra cosa no los interrumpe', async () => {
    const { drive, a, b, links } = gearPair(16, 16);
    const cube = part('primitive.box', [-2, 3, 0]);
    await start([drive, a, b, cube], links, { running: [drive.id] });
    run(2);
    const steps = [
      () => runtime.setPhase('running'),
      () => runtime.restart(),
      () => runtime.setPhase('paused'),
      () => runtime.setPhase('stopped'),
      () => {
        const moved = { ...cube, transform: { ...cube.transform, position: [-3, 1, 0] as Vec3 } };
        runtime.sync({ ...world, entities: { ...world.entities, [cube.id]: moved } });
      },
    ];
    for (const step of steps) {
      const before = runtime.poseOf(b.id)!;
      step();
      expect(runtime.poseOf(b.id)).toEqual(before);
      run(0.5);
      expect(rpm(b)).toBeCloseTo(60, -1);
    }
  });

  it('se encienden y apagan sin tocar lo demás', async () => {
    const { drive, a, b, links } = gearPair(16, 16);
    await start([drive, a, b], links);
    run(1);
    expect(runtime.poseOf(a.id)).toEqual(a.transform);
    runtime.sync({ ...world, running: [b.id] });
    run(2);
    expect(rpm(a)).toBeCloseTo(60, -1);
    runtime.sync(world);
    // Se paran por su inercia, y entonces vuelven a donde se construyeron.
    run(0.1);
    expect(runtime.isActive(a.id)).toBe(true);
    run(5);
    expect(runtime.poseOf(a.id)).toEqual(a.transform);
    expect(runtime.isActive(a.id)).toBe(false);
  });
});

it('la máquina de muestra funciona al encenderla', async () => {
  const sample = createStarterWorld();
  const motorPiece = Object.values(sample.entities).find((e) => e.type === 'motor.electric')!;
  const pulleys = Object.values(sample.entities).filter((e) => e.type === 'mechanics.pulley');
  const pinion = Object.values(sample.entities).find((e) => e.name === 'Piñón')!;
  runtime = await GameRuntime.create(createWorkshop(), { ...sample, running: [motorPiece.id] });
  run(3);
  expect(rpm(pinion)).toBeCloseTo(45, -1);
  // 12:30 en los dientes y 0,3:0,2 en la correa.
  expect(rpm(pulleys[0]!) / rpm(pinion)).toBeCloseTo(12 / 30, 1);
  expect(rpm(pulleys[1]!) / rpm(pinion)).toBeCloseTo((12 / 30) * 1.5, 1);
});

describe('engranajes cónicos', () => {
  /** Motor vertical con un cónico encima, y otro en un eje horizontal que engrana con él. */
  async function corner(teethB: number) {
    const drive = motor([0, 1, 0]);
    const a = part('mechanics.bevel', [0, 1.3, 0], { params: { teeth: 16, module: MODULE } });
    const [ra, rb] = [16, teethB].map((n) => (n * MODULE) / 2 - 0.05);
    // Su eje apunta hacia el del primero, que es hacia donde se estrechan sus dientes.
    const b = part('mechanics.bevel', [ra!, 1.3 + rb!, 0], {
      params: { teeth: teethB, module: MODULE },
      transform: { rotation: quatFromEuler(0, 0, Math.PI / 2) },
    });
    await start([drive, a, b], [join('hinge', a, drive), join('hinge', b, null)]);
    runtime.setPhase('running');
    run(1.5);
    return { a, b, ratio: ra! / rb! };
  }

  it('llevan el giro de un eje vertical a uno horizontal', async () => {
    const { a, b } = await corner(16);
    expect(rpm(a)).toBeCloseTo(60, -1);
    expect(rpm(b)).toBeCloseTo(60, -1);
    // Gira alrededor de su propio eje, que es horizontal.
    const spin = runtime.poseOf(b.id)!;
    expect(Math.abs(rotate(spin.rotation, [0, 1, 0])[1])).toBeLessThan(0.05);
  });

  it('con distinto tamaño, cambian también la velocidad', async () => {
    const { a, b, ratio } = await corner(24);
    expect(rpm(b) / rpm(a)).toBeCloseTo(ratio, 1);
  });
});

describe('bisagra con topes y servo', () => {
  it('con topes, el motor solo la lleva hasta el ángulo del tope', async () => {
    const drive = motor([0, 1, 0], 20);
    const a = gear([0, 1.3, 0], 20);
    const hinge = { ...join('hinge', a, drive), params: { from: -30, to: 30 } };
    await start([drive, a], [hinge]);
    runtime.setPhase('running');
    const [turned] = turns([a], 3);
    // Sin tope daría una vuelta entera; con él, se para a 30°.
    expect(Math.abs(turned!)).toBeCloseTo(degToRad(30), 1);
  });

  it('el servo lleva lo que tiene en su eje al ángulo de su mando y lo sostiene', async () => {
    const servo = part('motor.servo', [0, 1, 0], { anchored: true, params: { size: 0.2 } });
    const a = gear([0, 1.15, 0], 20);
    for (const angle of [45, -60]) {
      await start([servo, a], [join('hinge', a, servo)], { controls: { [servo.id]: angle } });
      runtime.setPhase('running');
      const [turned] = turns([a], 2);
      expect(
        Math.abs(turned! - degToRad(angle)) < 0.05 || Math.abs(turned! + degToRad(angle)) < 0.05,
      ).toBe(true);
      // Ángulos opuestos, giros opuestos.
      if (angle < 0) expect(Math.sign(turned!)).not.toBe(Math.sign(previous));
      previous = turned!;
      runtime.dispose();
    }
    await start([], []);
  });
});

let previous = 0;
