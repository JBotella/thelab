import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { globeDays } from '@/entities/astronomy/globe';
import { cityNamed, findCities, type Place } from '@/systems/astronomy/cities';
import { altitudeOf, horizonAt, planetAt, sunAt } from '@/systems/astronomy/ephemeris';
import { readPlaces, searchCity } from './citySearch';
import {
  changeSky,
  DAILY_PACE,
  goNow,
  highestMoment,
  momentOf,
  moveTo,
  passSky,
  NAMELESS,
  resume,
  screenLines,
  setMoment,
  sunHours,
  toggleNight,
  usePlanetarium,
} from './planetariumStore';

const GREENWICH: Place = { name: 'Greenwich', latitude: 40, longitude: 0, zone: null };
const moment = () => momentOf(usePlanetarium.getState().days, usePlanetarium.getState().place);

beforeEach(() => {
  changeSky({ pace: 0, place: GREENWICH });
  setMoment({ date: '2026-08-12', hour: 22 });
});

it('cambia el día sin cambiar la hora, y al revés', () => {
  expect(moment().date).toBe('2026-08-12');
  expect(moment().hour).toBeCloseTo(22);
  setMoment({ hour: 0 });
  expect(moment().date).toBe('2026-08-12');
  expect(moment().hour).toBeCloseTo(0);
  setMoment({ date: '2027-01-05' });
  expect(moment()).toEqual({ date: '2027-01-05', hour: expect.closeTo(0) as number });
  // Al borrar la fecha no se queda sin cielo.
  setMoment({ date: '' });
  expect(moment().date).toBe('2027-01-05');
});

it('parado no pasa el tiempo, y acelerado una noche dura menos de un minuto', () => {
  passSky(10);
  expect(moment().hour).toBeCloseTo(22);
  toggleNight();
  for (let i = 0; i < 48 * 60; i++) passSky(1 / 60);
  expect(moment()).toEqual({ date: '2026-08-13', hour: expect.closeTo(6, 1) as number });
});

it('a días, la hora no se mueve', () => {
  changeSky({ pace: DAILY_PACE });
  for (let i = 0; i < 300; i++) passSky(1 / 60);
  expect(moment()).toEqual({ date: '2026-09-06', hour: expect.closeTo(22) as number });
});

it('para enseñar algo busca la hora en que está más alto, sin cambiar de día', () => {
  const { days } = usePlanetarium.getState();
  const jupiter = planetAt('jupiter', days);
  const best = highestMoment(jupiter, days, GREENWICH);
  expect(momentOf(best, GREENWICH).date).toBe(momentOf(days, GREENWICH).date);
  for (let hour = -0.4; hour < 0.4; hour += 0.1) {
    const other = altitudeOf(jupiter, horizonAt(best + hour, 40));
    expect(altitudeOf(jupiter, horizonAt(best, 40))).toBeGreaterThanOrEqual(other - 0.1);
  }
});

it('la esfera celeste: el Sol del 21 de junio y el del 21 de diciembre, a mediodía', () => {
  const height = (day: number) => {
    const days = globeDays(day, 12);
    return altitudeOf(sunAt(days), horizonAt(days, 40));
  };
  expect(height(172)).toBeCloseTo(73.4, 0);
  expect(height(355)).toBeCloseTo(26.6, 0);
});

afterEach(() => vi.unstubAllGlobals());

it('en una ciudad, la hora es la de su reloj, también en verano', () => {
  moveTo(cityNamed('Madrid'));
  // Las 12:00 del tiempo universal.
  changeSky({ days: 9497 + 14 });
  expect(moment().hour).toBeCloseTo(13);
  setMoment({ date: '2026-07-15', hour: 12 });
  expect(moment()).toEqual({ date: '2026-07-15', hour: expect.closeTo(12) as number });
  // Al cambiar de ciudad se queda en la misma hora de allí.
  moveTo(cityNamed('Buenos Aires'));
  expect(moment()).toEqual({ date: '2026-07-15', hour: expect.closeTo(12) as number });
  // Los días en que cambia el reloj también salen bien.
  moveTo(cityNamed('Madrid'));
  for (const hour of [0, 1, 4, 23]) {
    setMoment({ date: '2027-03-28', hour });
    expect(moment()).toEqual({ date: '2027-03-28', hour: expect.closeTo(hour) as number });
  }
});

it('sin internet busca en su lista, sin que importen los acentos', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
  const { places, offline } = await searchCity('malag', new AbortController().signal);
  expect(offline).toBe(true);
  expect(places[0]!.name).toBe('Málaga, España');
  expect(findCities('a cor')[0]!.name).toBe('A Coruña, España');
  expect(findCities('   ')).toEqual([]);
});

it('con internet solo manda lo escrito, y no se fía de lo que vuelve', async () => {
  const asked: string[] = [];
  const sevilla = { name: 'Sevilla', latitude: 37.38, longitude: -5.97, admin1: 'Andalucía' };
  const results = [
    { ...sevilla, country: 'España', timezone: 'Europe/Madrid' },
    { ...sevilla, timezone: 'Marte/Olimpo' },
    { name: 'Sin sitio' },
    null,
  ];
  vi.stubGlobal('fetch', (url: string) => {
    asked.push(url);
    return Promise.resolve(new Response(JSON.stringify({ results })));
  });
  const { places, offline } = await searchCity(' sevilla ', new AbortController().signal);
  expect(offline).toBe(false);
  expect(places).toEqual([
    {
      name: 'Sevilla, Andalucía, España',
      latitude: 37.38,
      longitude: -5.97,
      zone: 'Europe/Madrid',
    },
    { name: 'Sevilla, Andalucía', latitude: 37.38, longitude: -5.97, zone: null },
  ]);
  expect([...new URL(asked[0]!).searchParams.keys()]).toEqual([
    'name',
    'count',
    'language',
    'format',
  ]);
  expect(readPlaces({})).toEqual([]);
});

it('la pantalla pone la ciudad, sus coordenadas y la hora de su reloj', () => {
  moveTo(cityNamed('Buenos Aires'));
  setMoment({ date: '2027-01-05', hour: 9.5 });
  const { days, place } = usePlanetarium.getState();
  const { title, lines } = screenLines(days, place);
  expect(title).toBe('Buenos Aires');
  expect(lines[0]).toMatch(/^34,\d\d° S · 58,\d\d° O$/);
  expect(lines[1]).toBe('05/01/2027 · 09:30');
});

it('sin ciudad, la pantalla pone solo las coordenadas y la hora solar', () => {
  const place: Place = { name: NAMELESS, latitude: 12, longitude: 0, zone: null };
  const { title, lines } = screenLines(usePlanetarium.getState().days, place);
  expect(title).toBeNull();
  expect(lines).toEqual(['12,00° N · 0,00° E', '12/08/2026 · 22:00 (hora solar)']);
});

it('al volver, empieza a las diez de la noche de la ciudad recordada', () => {
  const place = cityNamed('Buenos Aires');
  const back = resume({ place }, usePlanetarium.getState());
  expect(back.place).toBe(place);
  expect(momentOf(back.days, place).hour).toBeCloseTo(22);
});

it('con la hora de ahora sigue al reloj, y cambiar algo la suelta', () => {
  vi.useFakeTimers({ now: new Date('2026-12-28T19:47:00Z') });
  try {
    goNow();
    moveTo(cityNamed('Madrid'));
    expect(moment().hour).toBeCloseTo(20 + 47 / 60, 3);
    // En otra ciudad es el mismo instante, no la misma hora.
    moveTo(cityNamed('Buenos Aires'));
    expect(moment().hour).toBeCloseTo(16 + 47 / 60, 3);
    vi.setSystemTime(new Date('2026-12-28T20:17:00Z'));
    passSky(0.01);
    expect(moment().hour).toBeCloseTo(17 + 17 / 60, 3);
    setMoment({ hour: 3 });
    expect(usePlanetarium.getState().live).toBe(false);
    passSky(0.01);
    expect(moment().hour).toBeCloseTo(3, 1);
  } finally {
    vi.useRealTimers();
  }
});

it.each([
  ['Madrid', '2026-12-28', 8 + 37 / 60, 17 + 56 / 60],
  ['Madrid', '2026-06-21', 6 + 45 / 60, 21 + 48 / 60],
] as const)('%s, %s: el Sol sale y se pone a su hora oficial', (city, date, rise, set) => {
  moveTo(cityNamed(city));
  setMoment({ date, hour: 12 });
  const { days, place } = usePlanetarium.getState();
  const hours = sunHours(days, place);
  expect(Math.abs(hours.rise! - rise)).toBeLessThan(1.5 / 60);
  expect(Math.abs(hours.set! - set)).toBeLessThan(1.5 / 60);
});
