import { describe, expect, it } from 'vitest';
import type { PartParams } from '@/entities/types';
import { createConnection, type CableKind, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { Circuit } from './Circuit';

const part = (type: string, params: PartParams = {}) =>
  createEntity(`electric.${type}`, { params });
const cable = (
  a: EntityRecord,
  from: string,
  b: EntityRecord,
  to: string,
  kind: CableKind = 'wire',
): ConnectionRecord => {
  const link = createConnection(kind, a.id, b.id, { terminals: [from, to] });
  // Tan grueso que su resistencia no cuenta.
  return { ...link, params: { section: 500 } };
};
/** Batería casi ideal. */
const battery = (voltage = 12, capacity = 50) =>
  part('battery', { voltage, capacity, resistance: 0.0001 });

function solve(
  entities: EntityRecord[],
  cables: ConnectionRecord[],
  controls: Record<string, number> = {},
) {
  const circuit = new Circuit(entities, cables);
  circuit.configure({ controls, programs: {}, pressed: null });
  circuit.step(1 / 60);
  const read = (entity: EntityRecord) => circuit.readingOf(entity.id)!;
  return { circuit, read };
}

describe('circuitos', () => {
  it('cumple la ley de Ohm', () => {
    const [source, load] = [battery(), part('resistor', { resistance: 6 })];
    const { read } = solve(
      [source, load],
      [cable(source, '+', load, 'a'), cable(load, 'b', source, '-')],
    );
    expect(read(load).voltage).toBeCloseTo(12, 2);
    expect(read(load).current).toBeCloseTo(2, 2);
    expect(read(source).current).toBeCloseTo(-2, 2);
  });

  it('en serie se reparte la tensión y en paralelo la corriente', () => {
    const source = battery();
    const [r1, r2] = [part('resistor', { resistance: 2 }), part('resistor', { resistance: 4 })];
    const series = solve(
      [source, r1, r2],
      [cable(source, '+', r1, 'a'), cable(r1, 'b', r2, 'a'), cable(r2, 'b', source, '-')],
    );
    expect(series.read(r1).voltage).toBeCloseTo(4, 2);
    expect(series.read(r2).voltage).toBeCloseTo(8, 2);
    const parallel = solve(
      [source, r1, r2],
      [cable(source, '+', r1, 'a', 'cord'), cable(source, '+', r2, 'a', 'cord')],
    );
    expect(parallel.read(r1).current).toBeCloseTo(6, 1);
    expect(parallel.read(r2).current).toBeCloseTo(3, 1);
    expect(parallel.read(source).current).toBeCloseTo(-9, 1);
  });

  it('un interruptor abierto corta la corriente', () => {
    const [source, toggle, bulb] = [battery(), part('switch'), part('bulb')];
    const parts = [source, toggle, bulb];
    const cables = [
      cable(source, '+', toggle, 'a'),
      cable(toggle, 'b', bulb, 'a'),
      cable(bulb, 'b', source, '-'),
    ];
    expect(solve(parts, cables).read(bulb).current).toBeCloseTo(0, 4);
    const { current, voltage } = solve(parts, cables, { [toggle.id]: 1 }).read(bulb);
    expect(current * voltage).toBeCloseTo(20, 0);
  });

  it('el transformador baja la tensión y toma de la red la misma potencia que entrega', () => {
    const [outlet, transformer, load] = [
      part('outlet'),
      part('transformer', { power: 100_000 }),
      part('resistor', { resistance: 2 }),
    ];
    const cables = [
      cable(outlet, '+', transformer, 'in+', 'cord'),
      cable(transformer, 'out-', load, 'a', 'cord'),
    ];
    const { read } = solve([outlet, transformer, load], cables, { [transformer.id]: 24 });
    expect(read(load).voltage).toBeCloseTo(24, 1);
    const { input, voltage, current } = read(transformer);
    expect(input!.voltage).toBeCloseTo(230, 1);
    expect(input!.current).toBeCloseTo(1.25, 1);
    // Salvo lo que se pierde dentro.
    expect(input!.voltage * input!.current).toBeGreaterThanOrEqual(-voltage * current);

    const off = solve([outlet, transformer, load], cables, { [transformer.id]: 0 });
    expect(off.read(load).voltage).toBeCloseTo(0, 5);
  });

  it('una fuente no pasa de su corriente máxima, ni en cortocircuito', () => {
    const [supply, load] = [part('supply', { limit: 5 }), part('resistor', { resistance: 1 })];
    const cables = [cable(supply, '+', load, 'a', 'cord')];
    const limited = solve([supply, load], cables);
    expect(limited.read(load).current).toBeCloseTo(5, 2);
    expect(limited.read(load).voltage).toBeCloseTo(5, 2);
    // Al aflojar el mando vuelve a mandar la tensión.
    limited.circuit.configure({
      controls: { [supply.id]: 3 },
      programs: {},
      pressed: null,
    });
    limited.circuit.step(1 / 60);
    expect(limited.read(load).voltage).toBeCloseTo(3, 1);
  });

  it('la batería se gasta, y sin carga deja de dar tensión', () => {
    const [source, load] = [battery(12, 0.001), part('resistor', { resistance: 1 })];
    const { circuit, read } = solve([source, load], [cable(source, '+', load, 'a', 'cord')]);
    for (let i = 0; i < 12; i++) circuit.step(1 / 60);
    expect(read(source).charge).toBeGreaterThan(0.2);
    expect(read(source).charge).toBeLessThan(0.5);
    for (let i = 0; i < 600; i++) circuit.step(1 / 60);
    expect(read(source).charge).toBeLessThan(0.01);
    expect(read(load).voltage).toBeLessThan(0.5);
  });

  it('un cable fino y largo pierde tensión y se mide su corriente', () => {
    const source = battery();
    const load = createEntity('electric.resistor', {
      params: { resistance: 1 },
      transform: { position: [100, 0, 0] },
    });
    const cord = createConnection('cord', source.id, load.id, { terminals: ['+', 'a'] });
    const { circuit, read } = solve([source, load], [cord]);
    expect(read(load).voltage).toBeLessThan(8);
    expect(circuit.cableCurrent(cord.id)).toBeCloseTo(read(load).current, 3);
  });

  it('un motor frenado da su par nominal, y empujado genera corriente', () => {
    const source = battery();
    const motor = createEntity('motor.electric');
    const { circuit, read } = solve([source, motor], [cable(source, '+', motor, '+', 'cord')]);
    const nominal = 2 * Math.PI;
    const torqueAt = (spin: number) => {
      const { speed, gain } = circuit.motorCommand(motor.id);
      return gain * (speed - spin);
    };
    expect(torqueAt(0)).toBeGreaterThan(950);
    expect(torqueAt(nominal)).toBeCloseTo(0, 0);
    circuit.setSpin(motor.id, nominal * 1.5);
    circuit.step(1 / 60);
    expect(read(motor).current).toBeLessThan(-100);
    expect(read(source).current).toBeGreaterThan(100);
  });

  it('sin circuito cerrado, el motor gira libre', () => {
    const [source, motor] = [battery(), createEntity('motor.electric')];
    const { circuit } = solve([source, motor], [cable(source, '+', motor, '+')]);
    expect(circuit.motorCommand(motor.id).gain).toBeLessThan(0.001);
  });
});

describe('averías', () => {
  const run = (circuit: Circuit, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) circuit.step(1 / 60);
  };

  it('una bombilla de 12 V se funde al enchufarla a la red, y reparada vuelve a lucir', () => {
    const [outlet, bulb] = [part('outlet'), part('bulb')];
    const { circuit, read } = solve([outlet, bulb], [cable(outlet, '+', bulb, 'a', 'cord')]);
    run(circuit, 0.2);
    expect(circuit.takeFailures()).toEqual([{ entity: bulb.id }]);
    expect(circuit.takeFailures()).toEqual([]);
    expect(read(bulb)).toMatchObject({ broken: true });
    expect(read(bulb).current).toBeCloseTo(0, 5);
    circuit.repair(bulb.id);
    circuit.step(1 / 60);
    expect(read(bulb).current).toBeGreaterThan(10);
  });

  it('a su tensión nominal no se quema nada', () => {
    const [source, bulb, motor] = [battery(), part('bulb'), createEntity('motor.electric')];
    const { circuit } = solve(
      [source, bulb, motor],
      [cable(source, '+', bulb, 'a', 'cord'), cable(source, '+', motor, '+', 'cord')],
    );
    circuit.setSpin(motor.id, 2 * Math.PI);
    run(circuit, 60);
    expect(circuit.takeFailures()).toEqual([]);
  });

  it('el fusible salta antes de que se funda el cable', () => {
    const [source, fuse] = [part('battery'), part('fuse', { rating: 10 })];
    const thin = (link: ConnectionRecord) => ({ ...link, params: { section: 4 } });
    const { circuit } = solve(
      [source, fuse],
      [thin(cable(source, '+', fuse, 'a')), thin(cable(fuse, 'b', source, '-'))],
    );
    run(circuit, 10);
    expect(circuit.takeFailures()).toEqual([{ entity: fuse.id }]);
  });

  it('sin fusible, un cortocircuito funde el cable', () => {
    const [source, toggle] = [part('battery'), part('switch')];
    const short = { ...cable(source, '+', toggle, 'a', 'cord'), params: { section: 4 } };
    const { circuit, read } = solve([source, toggle], [short], { [toggle.id]: 1 });
    run(circuit, 10);
    expect(circuit.takeFailures()).toEqual([{ cable: short.id }]);
    expect(circuit.cableCurrent(short.id)).toBeNull();
    expect(read(toggle).broken).toBe(true);
    expect(circuit.isBroken(toggle.id)).toBe(false);
  });

  it('un enchufe en cortocircuito salta', () => {
    const [outlet, toggle] = [part('outlet'), part('switch')];
    const { circuit } = solve([outlet, toggle], [cable(outlet, '+', toggle, 'a', 'cord')], {
      [toggle.id]: 1,
    });
    run(circuit, 1);
    expect(circuit.takeFailures()).toEqual([]);
    run(circuit, 3);
    expect(circuit.takeFailures()).toEqual([{ entity: outlet.id }]);
  });
});
