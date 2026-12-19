import { describe, expect, it } from 'vitest';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, PartParams } from '@/entities/types';
import { Circuit } from './Circuit';
import { measureWave, voltsPerDivision } from './waveform';

const part = (type: string, params: PartParams = {}) => createEntity(type, { params });
const wire = (a: EntityRecord, from: string, b: EntityRecord, to: string): ConnectionRecord => ({
  ...createConnection('wire', a.id, b.id, { terminals: [from, to] }),
  params: { section: 500 },
});

/** Deja pasar unos segundos y mide los dos canales de un osciloscopio. */
function observe(
  entities: EntityRecord[],
  cables: ConnectionRecord[],
  scope: EntityRecord,
  controls: Record<string, number> = {},
) {
  const circuit = new Circuit([...entities, scope], cables);
  circuit.configure({ controls, programs: {}, pressed: null });
  for (let i = 0; i < 60 * 12; i++) circuit.step(1 / 60);
  const { channels } = circuit.readingOf(scope.id)!.waves!;
  return channels.map(measureWave);
}

describe('corriente alterna', () => {
  const source = part('electric.alternator');
  const bulb = part('electric.bulb');
  const scope = part('electronic.oscilloscope');

  it('el valor eficaz de una onda de 12 V de pico es de 8,5 V', () => {
    const [wave] = observe(
      [source],
      [wire(source, 'a', scope, '1+'), wire(source, 'b', scope, '1-')],
      scope,
    );
    expect(wave!.max).toBeCloseTo(12, 1);
    expect(wave!.min).toBeCloseTo(-12, 1);
    expect(wave!.mean).toBeCloseTo(0, 1);
    expect(wave!.rms).toBeCloseTo(12 / Math.SQRT2, 1);
  });

  it('un diodo quita media onda, y un condensador la alisa', () => {
    const diode = part('electronic.diode');
    const capacitor = part('electronic.capacitor', { capacitance: 500 });
    const cables = [
      wire(source, 'a', diode, '+'),
      wire(diode, '-', bulb, 'a'),
      wire(bulb, 'b', source, 'b'),
      wire(bulb, 'a', scope, '1+'),
      wire(bulb, 'b', scope, '1-'),
    ];
    const [half] = observe([source, diode, bulb], cables, scope);
    expect(half!.max).toBeGreaterThan(10.5);
    expect(half!.min).toBeGreaterThan(-0.01);
    expect(half!.min).toBeLessThan(0.01);

    const smooth = [wire(capacitor, '+', bulb, 'a'), wire(capacitor, '-', bulb, 'b')];
    const [flat] = observe([source, diode, bulb, capacitor], [...cables, ...smooth], scope);
    expect(flat!.min).toBeGreaterThan(8);
  });

  it('una bobina frena más cuanto mayor es la frecuencia; un condensador, menos', () => {
    const through = (type: string, frequency: number) => {
      const filter = part(type);
      const [wave] = observe(
        [source, filter, bulb],
        [
          wire(source, 'a', filter, type === 'electronic.capacitor' ? '+' : 'a'),
          wire(filter, type === 'electronic.capacitor' ? '-' : 'b', bulb, 'a'),
          wire(bulb, 'b', source, 'b'),
          wire(bulb, 'a', scope, '1+'),
          wire(bulb, 'b', scope, '1-'),
        ],
        scope,
        { [source.id]: frequency },
      );
      return wave!.rms;
    };
    expect(through('electronic.inductor', 0.25)).toBeGreaterThan(7.5);
    expect(through('electronic.inductor', 5)).toBeLessThan(2.2);
    expect(through('electronic.capacitor', 0.25)).toBeLessThan(6.5);
    expect(through('electronic.capacitor', 5)).toBeGreaterThan(8);
  });

  it('si se le pide demasiado, el generador se para', () => {
    const load = part('electric.resistor', { resistance: 0.1, power: 1e5 });
    const circuit = new Circuit(
      [source, load],
      [wire(source, 'a', load, 'a'), wire(source, 'b', load, 'b')],
    );
    circuit.configure({ controls: {}, programs: {}, pressed: null });
    for (let i = 0; i < 180; i++) circuit.step(1 / 60);
    expect(circuit.isBroken(source.id)).toBe(true);
  });

  it('la escala de la pantalla es redonda y cabe toda la onda', () => {
    expect(voltsPerDivision([[12, -12]], 4)).toBe(5);
    expect(voltsPerDivision([[3], [-7]], 4)).toBe(2);
    expect(voltsPerDivision([[]], 4)).toBeGreaterThan(0);
  });
});
