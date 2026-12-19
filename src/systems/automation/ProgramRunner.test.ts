import { describe, expect, it } from 'vitest';
import { IDLE_RULE, type Rule } from '@/entities/program';
import { ProgramRunner } from './ProgramRunner';

const DT = 0.1;
const E1 = { signal: 'E1', on: true } as const;

/** Salida S1 a lo largo del tiempo, con E1 encendida en los pasos marcados con #. */
function trace(rule: Partial<Rule>, input: string): string {
  const runner = new ProgramRunner();
  return [...input]
    .map((mark) => {
      const full = { ...IDLE_RULE, conditions: [E1], ...rule };
      runner.step([full], [mark === '#'], DT);
      return runner.outputs[0] ? '#' : '.';
    })
    .join('');
}

describe('programa de un microcontrolador', () => {
  it('cada modo hace lo que dice', () => {
    const input = '..####....##..';
    expect(trace({ mode: 'off' }, input)).toBe('..............');
    expect(trace({ mode: 'follow' }, input)).toBe(input);
    expect(trace({ mode: 'toggle' }, input)).toBe('..########....');
    expect(trace({ mode: 'delay', seconds: 0.15 }, input)).toBe('....##........');
    expect(trace({ mode: 'hold', seconds: 0.15 }, input)).toBe('..######..####');
    expect(trace({ mode: 'blink', seconds: 0.19 }, '########')).toBe('##..##..');
  });

  it('sin condiciones se cumple siempre, y combina varias con y / o', () => {
    expect(trace({ mode: 'follow', conditions: [] }, '..')).toBe('##');
    const both = [E1, { signal: 'E2', on: false } as const];
    expect(trace({ mode: 'follow', conditions: both }, '.#')).toBe('.#');
    expect(trace({ mode: 'follow', conditions: both, match: 'any' }, '.#')).toBe('##');
  });

  it('una salida puede depender de otra', () => {
    const runner = new ProgramRunner();
    const program: Rule[] = [
      { ...IDLE_RULE, mode: 'follow', conditions: [E1] },
      { ...IDLE_RULE, mode: 'follow', conditions: [{ signal: 'S1', on: false }] },
    ];
    for (let i = 0; i < 3; i++) runner.step(program, [true], DT);
    expect(runner.outputs.slice(0, 2)).toEqual([true, false]);
    runner.reset();
    expect(runner.outputs[0]).toBe(false);
  });
});
