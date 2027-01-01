import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { enterBuild, useSessionStore } from './sessionStore';

const gun = { ammo: 3, grams: 8 };
beforeAll(() => vi.stubGlobal('document', { pointerLockElement: null }));
afterAll(() => vi.unstubAllGlobals());
beforeEach(() =>
  useSessionStore.setState({ mode: 'explore', gun, gunFrom: 'el-del-suelo', taken: null }),
);

it('ir a construir no quita el cañón de la mano', () => {
  enterBuild();
  const { mode, gun: held, gunFrom, torch } = useSessionStore.getState();
  expect(mode).toBe('build');
  expect(held).toBe(gun);
  expect(gunFrom).toBe('el-del-suelo');
  expect(torch).toBeNull();
});
