import { describe, expect, it } from 'vitest';
import {
  actionIds,
  assignKey,
  codeOf,
  KEY_ACTIONS,
  keyName,
  withKeys,
  type KeyChanges,
} from './keys';

/** Ninguna tecla hace dos cosas a la vez en el mismo sitio. */
function expectNoClash(changes: KeyChanges) {
  for (const place of ['explore', 'build', 'drive', 'pilot', 'plane']) {
    const codes = actionIds
      .filter((id) =>
        [place, 'both', ...(place === 'plane' ? ['drive'] : [])].includes(KEY_ACTIONS[id].place),
      )
      .map((id) => codeOf(id, changes));
    expect(new Set(codes).size).toBe(codes.length);
  }
}

describe('teclas', () => {
  it('de entrada no se repite ninguna', () => expectNoClash({}));

  it('una tecla libre se asigna sin tocar las demás', () => {
    expect(assignKey({}, 'use', 'Backslash')).toEqual({ use: 'Backslash' });
  });

  it('una tecla ocupada se intercambia', () => {
    expect(assignKey({}, 'play', 'KeyO')).toEqual({ play: 'KeyO', stop: 'KeyP' });
  });

  it('dos acciones de sitios distintos pueden compartir tecla', () => {
    expect(assignKey({}, 'use', 'KeyG')).toEqual({ use: 'KeyG' });
  });

  it('volver a la de entrada no deja ningún cambio', () => {
    expect(assignKey(assignKey({}, 'play', 'KeyO'), 'play', 'KeyP')).toEqual({});
  });

  it('cualquier cambio desde cualquier estado deja las teclas sin choques', () => {
    const codes = [...new Set(actionIds.map((id) => KEY_ACTIONS[id].code)), 'KeyZ', 'Backslash'];
    let changes: KeyChanges = {};
    for (let i = 0; i < 2000; i++) {
      const action = actionIds[(i * 7) % actionIds.length]!;
      const code = codes[(i * 11 + Math.floor(i / 13)) % codes.length]!;
      changes = assignKey(changes, action, code);
      expect(codeOf(action, changes)).toBe(code);
      expectNoClash(changes);
    }
  });

  it('no admite las teclas fijas', () => {
    for (const code of ['Escape', 'Digit1', 'ControlLeft', 'Delete', 'ArrowUp', '']) {
      expect(assignKey({}, 'use', code)).toEqual({});
    }
  });

  it('los textos nombran la tecla elegida', () => {
    const changes: KeyChanges = { cable: 'KeyZ', use: 'Space', mode: 'F4' };
    expect(withKeys('Selecciónalo y pulsa C. Después, con E a pie.', changes)).toBe(
      'Selecciónalo y pulsa Z. Después, con Espacio a pie.',
    );
    expect(withKeys('Si estás a pie, pulsa Tab.', changes)).toBe('Si estás a pie, pulsa F4.');
    expect(withKeys('Con X = 2 · π y pulsa Copiar', { snap: 'KeyZ' })).toBe(
      'Con X = 2 · π y pulsa Copiar',
    );
    expect(keyName('Numpad5')).toBe('Num 5');
  });
});
