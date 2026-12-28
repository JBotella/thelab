import { beforeEach, expect, it, vi } from 'vitest';
import { cityNamed } from '@/systems/astronomy/cities';
import { altitudeOf, horizonAt, sunAt } from '@/systems/astronomy/ephemeris';
import { MAX_ZOOM } from '@/game/input/zoom';
import { loadSky, zoomFor } from '@/systems/astronomy/skyCatalog';
import { changeSky, momentOf, moveTo, setMoment, usePlanetarium } from './planetariumStore';
import { useSessionStore } from './sessionStore';
import { bodiesOf, findBodies, goToBody, whereIs } from './skySearch';

// El viaje a la cúpula suelta el cursor de la página, que aquí no hay.
vi.mock('./sessionStore', async (original) => ({
  ...(await original<typeof import('./sessionStore')>()),
  travelTo: vi.fn(),
}));

const bodies = bodiesOf(await loadSky());
const named = (query: string) => findBodies(bodies, query)[0]!;
const sky = () => usePlanetarium.getState();
const heightOf = (query: string) => {
  const { days, place } = sky();
  return altitudeOf(
    named(query).way(days, place),
    horizonAt(days, place.latitude, place.longitude),
  );
};

beforeEach(() => {
  changeSky({ pace: 0, air: true, target: null });
  moveTo(cityNamed('Madrid'));
  setMoment({ date: '2026-12-28', hour: 22 });
  useSessionStore.setState({ notice: null });
});

it('encuentra sin acentos, y por el nombre del zodiaco', () => {
  expect(named('jupiter').name).toBe('Júpiter');
  expect(named('orion').name).toBe('Orión');
  expect(named('cancer').name).toBe('Cangrejo');
  expect(named('estrella polar').name).toBe('Polar');
  expect(findBodies(bodies, 'osa').map(({ name }) => name.replace(/\s/g, ' '))).toEqual([
    'Osa Mayor',
    'Osa Menor',
  ]);
  expect(findBodies(bodies, '  ')).toEqual([]);
});

it('dice dónde está: la Polar, al norte y tan alta como la latitud', () => {
  const { days, place } = sky();
  expect(whereIs(named('polar'), days, place)).toMatch(/^4[01]° de altura, al norte$/);
  expect(whereIs(named('sol'), days, place)).toBe('Bajo el horizonte');
});

it('lo que ya se ve no cambia la hora', () => {
  const before = sky().days;
  goToBody(named('orion'));
  expect(sky().days).toBe(before);
  expect(sky().target?.name).toBe('Orión');
});

it('lo que no está, a la hora en que se ve mejor y de noche', () => {
  goToBody(named('vega'));
  const { days, place } = sky();
  expect(heightOf('vega')).toBeGreaterThan(5);
  const horizon = horizonAt(days, place.latitude, place.longitude);
  expect(altitudeOf(sunAt(days), horizon)).toBeLessThan(-7);
  goToBody(named('sol'));
  // El mediodía de Madrid, en invierno, es a la una y cuarto.
  expect(Math.abs(momentOf(sky().days, place).hour - 13.27)).toBeLessThan(0.2);
});

it('lo que solo está de día se ve sin atmósfera', () => {
  // El Escorpión, a finales de noviembre, sale y se pone con el Sol.
  setMoment({ date: '2026-12-01', hour: 22 });
  goToBody(named('antares'));
  expect(sky().air).toBe(false);
  expect(heightOf('antares')).toBeGreaterThan(5);
});

it('lo que no sale nunca lo dice, y no toca nada', () => {
  const before = sky().days;
  goToBody(named('cruz del sur'));
  expect(sky().days).toBe(before);
  expect(sky().target).toBeNull();
  expect(useSessionStore.getState().notice).toContain('no se ve nunca');
});

it('encuentra lo lejano, con su distancia y el aumento con que se ve', () => {
  const andromeda = findBodies(bodies, 'galaxia de andromeda')[0]!;
  expect(andromeda.far).toBe('2,5 millones de años luz');
  goToBody(andromeda);
  expect(useSessionStore.getState().zoom).toBeGreaterThan(1.5);
  expect(named('pleyades').kind).toBe('Cúmulo');
  expect(named('omega centauri').far).toBe('17.000 años luz');
  expect(named('neptuno').kind).toBe('Planeta');
});

it('cuanto más débil, más aumento hace falta para leer su nombre', () => {
  expect(zoomFor(1)).toBe(1.5);
  expect(zoomFor(3.5)).toBeGreaterThan(zoomFor(2.5));
  expect(zoomFor(12)).toBeLessThan(MAX_ZOOM);
});
