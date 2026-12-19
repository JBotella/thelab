import { expect, it } from 'vitest';
import { stepNumber } from './stepNumber';

const step = (text: string, caret: number, direction: 1 | -1 = 1) =>
  stepNumber(text, caret, direction)!;

it('cambia la cifra a la izquierda del cursor', () => {
  expect(step('2.35', 1)).toEqual({ text: '3.35', digit: 0 });
  expect(step('2.35', 3)).toEqual({ text: '2.45', digit: 2 });
  expect(step('2.35', 4, -1)).toEqual({ text: '2.34', digit: 3 });
  expect(step('120', 2)).toEqual({ text: '130', digit: 1 });
});

it('al principio, o tras el signo o la coma, cuenta la siguiente', () => {
  expect(step('2.35', 0).text).toBe('3.35');
  expect(step('2,35', 2).text).toBe('2.45');
  expect(step('-2.5', 1).text).toBe('-1.5');
});

it('sigue en la misma cifra aunque el número crezca, mengüe o cambie de signo', () => {
  expect(step('2.9', 3)).toEqual({ text: '3.0', digit: 2 });
  expect(step('9.5', 1)).toEqual({ text: '10.5', digit: 1 });
  expect(step('10.5', 1, -1)).toEqual({ text: '0.5', digit: 0 });
  expect(step('0.2', 1, -1)).toEqual({ text: '-0.8', digit: 1 });
});

it('respeta los límites e ignora lo que no es un número', () => {
  expect(stepNumber('19.5', 2, 1, { min: 0, max: 20 })?.text).toBe('20.0');
  expect(stepNumber('', 0, 1)).toBeNull();
  expect(stepNumber('abc', 1, 1)).toBeNull();
});
