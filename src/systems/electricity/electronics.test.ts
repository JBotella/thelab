import { describe, expect, it } from 'vitest';
import { createConnection, type CableKind, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, PartParams } from '@/entities/types';
import { Circuit } from './Circuit';

const part = (type: string, params: PartParams = {}) => createEntity(type, { params });
const battery = (voltage = 12) =>
  part('electric.battery', { voltage, capacity: 50, resistance: 0.0001 });
const cable = (
  a: EntityRecord,
  from: string,
  b: EntityRecord,
  to: string,
  kind: CableKind = 'wire',
): ConnectionRecord => ({
  ...createConnection(kind, a.id, b.id, { terminals: [from, to] }),
  params: { section: 500 },
});

function build(entities: EntityRecord[], cables: ConnectionRecord[]) {
  const circuit = new Circuit(entities, cables);
  const run = (seconds: number, controls: Record<string, number> = {}) => {
    circuit.configure({ controls, programs: {}, pressed: null });
    for (let i = 0; i < Math.max(1, seconds * 60); i++) circuit.step(1 / 60);
  };
  const read = (entity: EntityRecord) => circuit.readingOf(entity.id)!;
  return { circuit, run, read };
}

describe('electrónica', () => {
  it('un diodo conduce en un sentido y bloquea en el otro', () => {
    const [source, diode, load] = [
      battery(),
      part('electronic.diode'),
      part('electric.resistor', { resistance: 10 }),
    ];
    const current = (start: string, end: string) => {
      const { run, read } = build(
        [source, diode, load],
        [
          cable(source, '+', diode, start),
          cable(diode, end, load, 'a'),
          cable(load, 'b', source, '-'),
        ],
      );
      run(0);
      return read(load).current;
    };
    expect(current('+', '-')).toBeCloseTo(1.13, 2);
    expect(current('-', '+')).toBeCloseTo(0, 4);
  });

  it('un puente de diodos da siempre la misma polaridad', () => {
    const source = battery();
    const load = part('electric.resistor', { resistance: 10 });
    const d = [0, 1, 2, 3].map(() => part('electronic.diode'));
    for (const [p, n] of [
      ['+', '-'],
      ['-', '+'],
    ] as const) {
      const { run, read } = build(
        [source, load, ...d],
        [
          cable(source, p, d[0]!, '+'),
          cable(source, p, d[1]!, '-'),
          cable(source, n, d[2]!, '+'),
          cable(source, n, d[3]!, '-'),
          cable(d[0]!, '-', load, 'a'),
          cable(d[2]!, '-', load, 'a'),
          cable(d[1]!, '+', load, 'b'),
          cable(d[3]!, '+', load, 'b'),
        ],
      );
      run(0.1);
      expect(read(load).voltage).toBeCloseTo(10.6, 1);
    }
  });

  it('un LED luce con su resistencia y se quema sin ella', () => {
    const [source, led, resistor] = [
      battery(),
      part('electronic.led'),
      part('electric.resistor', { resistance: 10 }),
    ];
    const good = build(
      [source, led, resistor],
      [
        cable(source, '+', resistor, 'a'),
        cable(resistor, 'b', led, '+'),
        cable(led, '-', source, '-'),
      ],
    );
    good.run(20);
    expect(good.read(led).current).toBeCloseTo(0.89, 1);
    expect(good.circuit.takeFailures()).toEqual([]);
    const bad = build([source, led], [cable(source, '+', led, '+', 'cord')]);
    bad.run(0.2);
    expect(bad.circuit.takeFailures()).toEqual([{ entity: led.id }]);
  });

  it('un condensador se carga según R·C y mantiene la carga', () => {
    const [source, toggle, resistor, capacitor] = [
      battery(),
      part('electric.switch'),
      part('electric.resistor', { resistance: 10 }),
      part('electronic.capacitor', { capacitance: 100 }),
    ];
    const { run, read } = build(
      [source, toggle, resistor, capacitor],
      [
        cable(source, '+', toggle, 'a'),
        cable(toggle, 'b', resistor, 'a'),
        cable(resistor, 'b', capacitor, '+'),
        cable(capacitor, '-', source, '-'),
      ],
    );
    // Una constante de tiempo: el 63 %.
    run(1, { [toggle.id]: 1 });
    expect(read(capacitor).voltage / 12).toBeCloseTo(0.63, 1);
    run(9, { [toggle.id]: 1 });
    expect(read(capacitor).voltage).toBeCloseTo(12, 1);
    run(2, { [toggle.id]: 0 });
    expect(read(capacitor).voltage).toBeCloseTo(12, 1);
  });

  it('un transistor gobierna una bombilla con la tensión de su puerta', () => {
    const [source, pot, transistor, bulb] = [
      battery(),
      part('electronic.potentiometer', { resistance: 10_000 }),
      part('electronic.transistor'),
      part('electric.bulb'),
    ];
    const { run, read } = build(
      [source, pot, transistor, bulb],
      [
        cable(source, '+', pot, 'a'),
        cable(pot, 'b', source, '-'),
        cable(pot, 'w', transistor, 'g'),
        cable(source, '+', bulb, 'a'),
        cable(bulb, 'b', transistor, 'd'),
        cable(transistor, 's', source, '-'),
      ],
    );
    const power = (position: number) => {
      run(0.2, { [pot.id]: position });
      const { voltage, current } = read(bulb);
      return voltage * current;
    };
    expect(power(10)).toBeLessThan(0.01);
    expect(power(60)).toBeCloseTo(20, 0);
    const middle = power(29);
    expect(middle).toBeGreaterThan(1);
    expect(middle).toBeLessThan(19);
    expect(read(pot).current).toBeLessThan(0.01);
  });

  it('un relé de 12 V enciende y apaga algo a 230 V', () => {
    const [source, toggle, relay, outlet, bulb, other] = [
      battery(),
      part('electric.switch'),
      part('electronic.relay'),
      part('electric.outlet'),
      part('electric.bulb', { voltage: 230 }),
      part('electric.bulb', { voltage: 230 }),
    ];
    const { run, read } = build(
      [source, toggle, relay, outlet, bulb, other],
      [
        cable(source, '+', toggle, 'a'),
        cable(toggle, 'b', relay, 'ca'),
        cable(relay, 'cb', source, '-'),
        cable(outlet, '+', relay, 'com'),
        cable(relay, 'no', bulb, 'a'),
        cable(relay, 'nc', other, 'a'),
        cable(bulb, 'b', outlet, '-'),
        cable(other, 'b', outlet, '-'),
      ],
    );
    run(0.1);
    expect(read(bulb).voltage).toBeLessThan(1);
    expect(read(other).voltage).toBeCloseTo(230, 0);
    run(0.1, { [toggle.id]: 1 });
    expect(read(bulb).voltage).toBeCloseTo(230, 0);
    expect(read(other).voltage).toBeLessThan(1);
  });
});
