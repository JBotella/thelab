import { beforeEach, expect, it, vi } from 'vitest';
import { dot } from '@/core/math';
import { directionOf } from '@/systems/astronomy/ephemeris';
import plutoStars from '@/systems/astronomy/plutoStars.json';
import { cityNamed } from '@/systems/astronomy/cities';
import { photosOf } from '@/systems/astronomy/photos';
import { loadSky } from '@/systems/astronomy/skyCatalog';
import { fieldOf, GLOBE_NAMES, GLOBES, POWERS, sightOf } from '@/systems/astronomy/telescope';
import { changeSky, moveTo, setMoment, usePlanetarium } from './planetariumStore';
import { bodiesOf, findBodies, PLUTO } from './skySearch';
import { bestPower, noteOf, SHOWPIECES } from './telescopeNotes';
import {
  aimTelescope,
  choosePower,
  nextNight,
  nudgeTelescope,
  toggleClose,
  useTelescope,
} from './telescopeStore';

vi.mock('./sessionStore', async (original) => ({
  ...(await original<typeof import('./sessionStore')>()),
  travelTo: vi.fn(),
}));

const images = new Set(Object.keys(import.meta.glob('/public/{telescopio,planetas}/*.jpg')));
const data = await loadSky();
const bodies = [...bodiesOf(data), PLUTO].filter(({ kind }) => kind !== 'Constelación');
const named = (query: string) => findBodies(bodies, query)[0]!;

beforeEach(() => {
  changeSky({ pace: 0, air: true });
  moveTo(cityNamed('Madrid'));
  setMoment({ date: '2026-12-28', hour: 22 });
});

it('todo lo que se puede mirar tiene explicación, y su ocular', () => {
  for (const body of bodies) {
    expect(noteOf(body), body.name).toMatch(/^\p{Lu}.*\.$/u);
    expect(noteOf(body).length, body.name).toBeLessThan(290);
    expect(POWERS[bestPower(body)], body.name).toBeDefined();
  }
  for (const name of SHOWPIECES) expect(bodies.some((body) => body.name === name)).toBe(true);
});

it('están todas las fotos y todos los mapas', () => {
  for (const [name, , , , , long] of data.deep) {
    for (const { file } of photosOf(name, long))
      expect(images.has(file.replace('.', '/public')), file).toBe(true);
  }
  for (const name of GLOBE_NAMES) {
    expect(images.has(`/public/planetas/${GLOBES[name].map}.jpg`), name).toBe(true);
  }
});

it('con el ocular propuesto, cada planeta cabe en el campo', () => {
  const { days, place } = usePlanetarium.getState();
  for (const name of GLOBE_NAMES) {
    const field = fieldOf(POWERS[bestPower(named(name))]!);
    expect(sightOf(name, days, place).size, name).toBeLessThan(field);
  }
});

it('lo que no está en el cielo se busca a su hora, y lo que no sale nunca no se elige', () => {
  aimTelescope(named('saturno'));
  aimTelescope(named('jupiter'));
  expect(useTelescope.getState().target.name).toBe('Júpiter');
  expect(useTelescope.getState().notice).toContain('Son las');
  const [south] = data.deep.reduce((low, one) => (one[2] < low[2] ? one : low));
  aimTelescope(named(south));
  expect(useTelescope.getState().target.name).toBe('Júpiter');
  expect(useTelescope.getState().notice).toContain('no se ve nunca');
});

it('se mueve hasta el borde del astro, no más, y los aumentos tienen tope', () => {
  aimTelescope(named('luna'));
  const { days, place } = usePlanetarium.getState();
  const { size } = sightOf('Luna', days, place);
  choosePower(99);
  expect(useTelescope.getState().power).toBe(POWERS.length - 1);
  nudgeTelescope(1, 0);
  const [x] = useTelescope.getState().offset;
  expect(x).toBeGreaterThan(size);
  expect(x).toBeLessThan(size * 1.1);
});

it('de una noche a otra, Plutón se mueve entre las estrellas que tiene detrás', () => {
  setMoment({ date: '2027-07-20', hour: 23 });
  aimTelescope(PLUTO);
  const { place } = usePlanetarium.getState();
  const wayNow = () => sightOf('Plutón', usePlanetarium.getState().days, place).way;
  const before = wayNow();
  nextNight();
  const minutes = (Math.acos(dot(before, wayNow())) * 180 * 60) / Math.PI;
  expect(minutes).toBeGreaterThan(0.5);
  expect(minutes).toBeLessThan(3);
  const behind = plutoStars.filter((_, i) => {
    if (i % 4 !== 0) return false;
    const star = directionOf(plutoStars[i]!, plutoStars[i + 1]!);
    return dot(star, before) > Math.cos(fieldOf(POWERS[0]));
  });
  expect(behind.length).toBeGreaterThan(5);
});

it('verlo de cerca se quita al cambiar de astro o de aumento', () => {
  aimTelescope(PLUTO);
  toggleClose();
  expect(useTelescope.getState().close).toBe(true);
  choosePower(1);
  expect(useTelescope.getState().close).toBe(false);
  toggleClose();
  aimTelescope(named('luna'));
  expect(useTelescope.getState().close).toBe(false);
});
