import { expect, it } from 'vitest';
import { createHistory } from '@/editor/history';
import { createEntity } from '@/entities/registry';
import { createStarterWorld } from '@/game/level/starterWorld';
import { setControl } from './editorActions';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

it('a pie, abrir la llave de una bombona la pone en marcha; construyendo, no', () => {
  const bottle = createEntity('gas.bottle');
  const world = { ...createStarterWorld(), entities: { [bottle.id]: bottle }, running: [] };
  for (const mode of ['build', 'explore'] as const) {
    useWorldStore.setState(createHistory(world));
    useSessionStore.setState({ mode });
    setControl(bottle.id, 30);
    setControl(bottle.id, 35);
    const { controls, running } = useWorldStore.getState().world;
    expect(controls[bottle.id]).toBe(35);
    expect(running).toEqual(mode === 'explore' ? [bottle.id] : []);
  }
});
