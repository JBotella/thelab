import { beforeEach, expect, it } from 'vitest';
import { createHistory, undo } from '@/editor/history';
import { createStarterWorld } from '@/game/level/starterWorld';
import { settleIn } from './dayActions';
import { passDay, rulesNow, setDay, useDaylight, withMoment } from './daylight';
import { setRules } from './editorActions';
import { FAMILIAR_PLACES } from './planetariumStore';
import { useWorldStore } from './worldStore';

const world = () => useWorldStore.getState().world;

beforeEach(() => {
  useWorldStore.setState(createHistory(createStarterWorld()));
  useDaylight.setState({ live: null });
  setDay({ hour: 22, pace: 3600, date: '2026-12-31' });
});

it('el día pasa sin tocar el laboratorio, y a medianoche cambia la fecha', () => {
  const before = world();
  for (let i = 0; i < 60; i++) passDay(1 / 60);
  expect(Math.abs(rulesNow().hour - 23)).toBeLessThan(0.2);
  for (let i = 0; i < 120; i++) passDay(1 / 60);
  expect(rulesNow()).toMatchObject({ date: '2027-01-01' });
  expect(Math.abs(rulesNow().hour - 1)).toBeLessThan(0.2);
  expect(world()).toBe(before);
  // Al guardar va la hora que es.
  expect(withMoment(world()).simulation.hour).toBe(rulesNow().hour);
});

it('cambiar otra cosa, o deshacerla, no mueve el reloj; cambiar la hora, sí', () => {
  for (let i = 0; i < 240; i++) passDay(1 / 60);
  const { hour } = rulesNow();
  setRules({ wind: 5 });
  expect(rulesNow()).toMatchObject({ hour, wind: 5 });
  useWorldStore.setState(undo(useWorldStore.getState()));
  expect(rulesNow().hour).toBe(hour);
  settleIn(FAMILIAR_PLACES[1]!);
  expect(rulesNow().hour).toBe(hour);
  setDay({ pace: 0 });
  passDay(5);
  expect(rulesNow().hour).toBe(hour);
  setDay({ hour: 12, pace: 3600 });
  expect(rulesNow().hour).toBe(12);
  for (let i = 0; i < 240; i++) passDay(1 / 60);
  expect(rulesNow().hour).toBeGreaterThan(15);
  // La que ya estaba puesta, elegida otra vez, también manda.
  setDay({ hour: 12, wind: 0 });
  expect(rulesNow().hour).toBe(12);
});
