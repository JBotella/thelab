import { expect, it } from 'vitest';
import { combineSelection, isBoxed, selectionMode, type ScreenBox } from './selection';

it('Mayús alterna, Ctrl añade y las dos quitan', () => {
  const mode = (ctrlKey: boolean, shiftKey: boolean) => selectionMode({ ctrlKey, shiftKey });
  expect([mode(false, false), mode(false, true), mode(true, false), mode(true, true)]).toEqual([
    'replace',
    'toggle',
    'add',
    'remove',
  ]);
  expect(combineSelection(['a', 'b'], ['b', 'c'], 'replace')).toEqual(['b', 'c']);
  expect(combineSelection(['a', 'b'], ['b', 'c'], 'toggle')).toEqual(['a', 'c']);
  expect(combineSelection(['a', 'b'], ['b', 'c'], 'add')).toEqual(['a', 'b', 'c']);
  expect(combineSelection(['a', 'b'], ['b', 'c'], 'remove')).toEqual(['a']);
});

it('el recuadro elige lo que contiene o lo que toca', () => {
  const box: ScreenBox = { min: [0, 0], max: [10, 10] };
  const inside: ScreenBox = { min: [2, 2], max: [4, 4] };
  const across: ScreenBox = { min: [8, 2], max: [14, 4] };
  const outside: ScreenBox = { min: [11, 2], max: [14, 4] };
  expect([inside, across, outside].map((piece) => isBoxed(piece, box, false))).toEqual([
    true,
    false,
    false,
  ]);
  expect([inside, across, outside].map((piece) => isBoxed(piece, box, true))).toEqual([
    true,
    true,
    false,
  ]);
});
