import { describe, expect, it } from 'vitest';
import { createEntity } from '@/entities/registry';
import { AU, DAY, YEAR } from './Orbits';
import { Orrery, tablesOf } from './Orrery';
import { astrosOf, SYSTEMS, tableParamsFor } from './systems';

/** Cada sistema, en la mesa de la sala. */
function load(name: string) {
  const system = SYSTEMS.find((one) => one.name === name)!;
  const table = createEntity('astronomy.table', {
    params: { radius: 1.6, ...tableParamsFor(system) },
    transform: { position: [15, 5, 0] },
  });
  const astros = astrosOf(system, table.transform, table.params);
  const idOf = (astro: string) => astros.find((one) => one.name === astro)!.id;
  return { table, astros, idOf, orrery: new Orrery(table, astros) };
}

describe.each(SYSTEMS)('$name', ({ name }) => {
  it('cabe en su mesa, y tras diez segundos sigue entero y al ritmo pedido', () => {
    const { table, astros, orrery } = load(name);
    expect(tablesOf([table, ...astros]).size).toBe(astros.length);
    for (let i = 0; i < 600; i++) orrery.step(1 / 60, 1);
    for (const { id } of astros) expect(orrery.readingOf(id)!.state).toBe('orbit');
    expect(orrery.reading.pace).toBeCloseTo(1, 5);
  });
});

// Días de verdad de cada vuelta.
it.each([
  ['Planetas interiores', 'Mercurio', 87.97],
  ['Planetas interiores', 'Venus', 224.7],
  ['Planetas interiores', 'Tierra', 365.26],
  ['Planetas interiores', 'Marte', 686.98],
  ['Sistema solar completo', 'Júpiter', 4332.6],
  ['Sistema solar completo', 'Saturno', 10759],
  ['Sistema solar completo', 'Urano', 30687],
  ['Sistema solar completo', 'Neptuno', 60190],
  ['Sistema solar completo', 'Halley', 75.3 * 365.25],
  ['La Tierra y la Luna', 'Luna', 27.32],
  ['Júpiter y sus lunas', 'Ío', 1.769],
  ['Júpiter y sus lunas', 'Europa', 3.551],
  ['Júpiter y sus lunas', 'Ganimedes', 7.155],
  ['Júpiter y sus lunas', 'Calisto', 16.69],
])('%s: %s tarda lo que de verdad', (system, astro, days) => {
  const { orrery, idOf } = load(system);
  const { period } = orrery.readingOf(idOf(astro))!.orbit!;
  expect(Math.abs(period! / DAY / days - 1)).toBeLessThan(0.02);
});

it('el Halley pasa entre Mercurio y Venus, y vuelve más allá de Neptuno', () => {
  const { orrery, idOf } = load('Sistema solar completo');
  const orbit = orrery.readingOf(idOf('Halley'))!.orbit!;
  expect(orbit.nearest / AU).toBeCloseTo(0.587, 1);
  expect(orbit.farthest! / AU).toBeCloseTo(35, 0);
  expect(orbit.period! / YEAR).toBeGreaterThan(74);
});

it('en la estrella doble, el planeta gira alrededor de las dos', () => {
  const { orrery, idOf } = load('Estrella doble');
  // 1,2 UA con 1,6 soles en medio.
  const days = 365.25 * Math.sqrt(1.2 ** 3 / 1.6);
  expect(orrery.readingOf(idOf('Planeta'))!.orbit!.period! / DAY / days).toBeCloseTo(1, 1);
});

it('un cometa corre mucho más cerca que lejos: la segunda ley de Kepler', () => {
  const table = createEntity('astronomy.table', { transform: { position: [0, 0.375, 0] } });
  const at = (type: string, x: number) => {
    const astro = createEntity(`astronomy.${type}`);
    const y = 0.75 + astro.params.radius!;
    return { ...astro, transform: { ...astro.transform, position: [x, y, 0] as const } };
  };
  const [star, comet] = [at('star', 0), at('comet', 1)];
  const { nearest, farthest } = new Orrery(table, [star, comet]).readingOf(comet.id)!.orbit!;
  // Lo que cita su ficha: las velocidades van al revés que las distancias.
  expect(farthest! / nearest).toBeGreaterThan(14);
  expect(farthest! / nearest).toBeLessThan(16.5);
});

describe('la Luna', () => {
  const [months, step] = [6, 1 / 60];
  /** Seis meses, a 3 días por segundo. */
  const run = (tilt: number) => {
    const { table, astros, idOf } = load('La Tierra y la Luna');
    const moon = idOf('Luna');
    const tilted = astros.map((one) =>
      one.id === moon ? { ...one, params: { ...one.params, tilt } } : one,
    );
    const orrery = new Orrery(table, tilted);
    const lit: number[] = [];
    for (let i = 0; i < (months * 27.32) / 3 / step; i++) {
      orrery.step(step, 1);
      lit.push(orrery.readingOf(moon)!.phase!.lit);
    }
    return { lit, eclipses: orrery.readingOf(moon)!.eclipses };
  };

  it('pasa por todas las fases, y con su inclinación no hay eclipses', () => {
    const { lit, eclipses } = run(5.1);
    expect(Math.min(...lit)).toBeLessThan(0.01);
    expect(Math.max(...lit)).toBeGreaterThan(0.99);
    // Empieza en cuarto creciente.
    expect(lit[0]).toBeCloseTo(0.5, 1);
    expect(lit[60]!).toBeGreaterThan(lit[0]!);
    expect(eclipses).toEqual({ lunar: 0, solar: 0 });
  });

  it('sin inclinar, dos eclipses en cada vuelta', () => {
    const { eclipses } = run(0);
    expect(eclipses.lunar).toBe(months);
    expect(eclipses.solar).toBe(months);
  });
});

describe('el cielo desde un astro', () => {
  const skyFrom = (system: string, host: string) => {
    const { table, astros, idOf } = load(system);
    const orrery = new Orrery(table, astros);
    orrery.step(1 / 60, 1);
    const sky = orrery.skyFrom(idOf(host))!;
    return { sky, of: (name: string) => sky.find(({ id }) => id === idOf(name))! };
  };
  const degrees = (rad: number) => (rad * 180) / Math.PI;

  it('Júpiter ocupa desde Ío cuarenta veces lo que la Luna desde aquí', () => {
    const moon = degrees(skyFrom('La Tierra y la Luna', 'Tierra').of('Luna').size) * 2;
    const jupiter = degrees(skyFrom('Júpiter y sus lunas', 'Ío').of('Júpiter').size) * 2;
    expect(moon).toBeCloseTo(0.52, 1);
    expect(jupiter / moon).toBeGreaterThan(33);
    expect(jupiter / moon).toBeLessThan(42);
  });

  it('la Tierra está en el cielo de la Luna justo al revés que la Luna en el nuestro', () => {
    const moon = skyFrom('La Tierra y la Luna', 'Tierra').of('Luna').way;
    const earth = skyFrom('La Tierra y la Luna', 'Luna').of('Tierra').way;
    moon.forEach((n, i) => expect(earth[i]).toBeCloseTo(-n));
  });

  it('va de lo más lejano a lo más cercano, y no se ve a sí mismo', () => {
    const { sky, of } = skyFrom('Planetas interiores', 'Tierra');
    expect(sky).toHaveLength(
      astrosOf(
        SYSTEMS[0]!,
        load('Planetas interiores').table.transform,
        load('Planetas interiores').table.params,
      ).length - 1,
    );
    expect(of('Sol').isStar).toBe(true);
    expect(of('Sol').shade).toBeNull();
    expect(degrees(of('Sol').size) * 2).toBeCloseTo(0.53, 1);
  });
});

it('desde la Tierra, un eclipse se ve despacio, y de lejos el tiempo va como siempre', () => {
  const days = (tilt: number, watched: boolean) => {
    const { table, astros, idOf } = load('La Tierra y la Luna');
    const tilted = astros.map((one) =>
      one.id === idOf('Luna') ? { ...one, params: { ...one.params, tilt } } : one,
    );
    const orrery = new Orrery(table, tilted);
    if (watched) orrery.watched = idOf('Tierra');
    for (let i = 0; i < 60 * 14; i++) orrery.step(1 / 60, 1);
    return orrery.reading.days;
  };
  expect(days(5.1, true)).toBeCloseTo(days(5.1, false), 1);
  expect(days(0, true)).toBeLessThan(days(0, false) - 5);
});

describe('la Luna entre los planetas interiores', () => {
  const start = () => {
    const { table, astros, idOf } = load('Planetas interiores');
    return { orrery: new Orrery(table, astros), table, idOf };
  };

  it('gira a su distancia de verdad, y se dibuja fuera de la Tierra', () => {
    const { orrery, table, idOf } = start();
    const [earth, moon] = [idOf('Tierra'), idOf('Luna')];
    for (let i = 0; i < 60 * 20; i++) {
      orrery.step(1 / 60, 1);
      const { around, orbit } = orrery.readingOf(moon)!;
      expect(around).toBe(earth);
      expect(orbit!.distance / 384.4e6).toBeGreaterThan(0.9);
      expect(orbit!.distance / 384.4e6).toBeLessThan(1.1);
      const [a, b] = [earth, moon].map((id) => orrery.poseOf(id, table.transform, 1)!.position);
      const apart = Math.hypot(...a!.map((n, k) => n - b![k]!));
      if (i > 60) expect(apart).toBeGreaterThan(0.045 * table.params.radius!);
    }
    // Un año y algo, y sigue con ella.
    expect(orrery.reading.days).toBeGreaterThan(365);
    expect(orrery.readingOf(moon)!.orbit!.period! / 86_400).toBeCloseTo(27.3, -0.5);
  });

  it('desde la Tierra se ve de su tamaño', () => {
    const { orrery, idOf } = start();
    const moon = orrery.skyFrom(idOf('Tierra'))!.find(({ id }) => id === idOf('Luna'))!;
    expect((moon.size * 360) / Math.PI).toBeCloseTo(0.52, 1);
  });
});

it.each([
  ['Marte y sus lunas', 'Fobos', 0.319],
  ['Marte y sus lunas', 'Deimos', 1.263],
  ['Saturno y sus lunas', 'Titán', 15.95],
  ['Saturno y sus lunas', 'Encélado', 1.37],
] as const)('%s: %s da una vuelta en %f días', (system, name, days) => {
  const { table, astros, idOf } = load(system);
  const { period } = new Orrery(table, astros).readingOf(idOf(name))!.orbit!;
  expect(period! / 86_400 / days).toBeCloseTo(1, 1);
});
