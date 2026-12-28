import { describe, expect, it } from 'vitest';
import { distance, type Vec3 } from '@/core/math';
import { AU, centersOf, DAY, launch, orbitOf, Orbits, YEAR, type CelestialBody } from './Orbits';

const SUN = 1.98847e30;
const EARTH = 5.9722e24;
const MOON = 7.342e22;

const body = (id: string, mass: number, position: Vec3, radius = 1e6): CelestialBody => ({
  id,
  mass,
  radius,
  position,
  velocity: [0, 0, 0],
});

function system(bodies: CelestialBody[], shares: Record<string, number> = {}, tilt = 0): Orbits {
  launch(bodies, (id) => ({ share: shares[id] ?? 1, tilt }));
  return new Orbits(bodies);
}
const find = (orbits: Orbits, id: string) => orbits.bodies.find((one) => one.id === id)!;

/** Días que tarda en dar una vuelta de verdad, contando su ángulo. */
function lap(orbits: Orbits, id: string, around: string, dt: number): number {
  const angle = () => {
    const [a, b] = [find(orbits, id).position, find(orbits, around).position];
    return Math.atan2(-(a[2] - b[2]), a[0] - b[0]);
  };
  let [turned, last, time] = [0, angle(), 0];
  while (turned < 2 * Math.PI) {
    orbits.advance(dt);
    const now = angle();
    const step = Math.atan2(Math.sin(now - last), Math.cos(now - last));
    if (turned + step >= 2 * Math.PI) return (time + (dt * (2 * Math.PI - turned)) / step) / DAY;
    turned += step;
    time += dt;
    last = now;
  }
  return NaN;
}

describe('periodos', () => {
  it('el año de la Tierra sale de 365 días', () => {
    const orbits = system([body('sun', SUN, [0, 0, 0]), body('earth', EARTH, [AU, 0, 0])]);
    expect(lap(orbits, 'earth', 'sun', DAY / 2)).toBeCloseTo(365.26, 1);
  });

  // UA y días de verdad.
  it.each([
    ['Mercurio', 0.3871, 87.97],
    ['Marte', 1.5237, 686.98],
    ['Júpiter', 5.2029, 4332.6],
    ['Neptuno', 30.07, 60190],
  ])('el de %s, también: la tercera ley de Kepler', (_, au, days) => {
    const bodies = [body('sun', SUN, [0, 0, 0]), body('planet', 1e23, [au * AU, 0, 0])];
    const measured = lap(system(bodies), 'planet', 'sun', (days * DAY) / 700);
    expect(Math.abs(measured / days - 1)).toBeLessThan(0.002);
  });

  it('la Luna gira alrededor de la Tierra en 27 días, y con ella alrededor del Sol', () => {
    const orbits = system([
      body('sun', SUN, [0, 0, 0]),
      body('earth', EARTH, [AU, 0, 0]),
      body('moon', MOON, [AU + 3.844e8, 0, 0]),
    ]);
    expect(centersOf(orbits.bodies).get('moon')!.leader.id).toBe('earth');
    expect(centersOf(orbits.bodies).get('earth')!.leader.id).toBe('sun');
    const month = lap(orbits, 'moon', 'earth', DAY / 20);
    expect(month).toBeGreaterThan(26);
    expect(month).toBeLessThan(29);
    orbits.advance(YEAR);
    const apart = distance(find(orbits, 'moon').position, find(orbits, 'earth').position);
    expect(apart).toBeLessThan(4.5e8);
  });
});

it('más despacio cae y vuelve en una elipse; a √2 veces, se escapa', () => {
  const start = (share: number) => {
    const bodies = [body('sun', SUN, [0, 0, 0]), body('earth', EARTH, [AU, 0, 0])];
    const orbits = system(bodies, { earth: share });
    return orbitOf(find(orbits, 'earth'), centersOf(orbits.bodies).get('earth')!);
  };
  expect(start(1).eccentricity).toBeCloseTo(0, 5);
  const slow = start(0.8);
  expect(slow.eccentricity).toBeCloseTo(1 - 0.8 ** 2, 4);
  expect(slow.farthest! / AU).toBeCloseTo(1, 4);
  expect(slow.nearest / AU).toBeCloseTo(0.64 / 1.36, 3);
  expect(start(1.41).period).not.toBeNull();
  expect(start(1.42).period).toBeNull();
});

it('en veinte vueltas muy alargadas conserva la energía', () => {
  const bodies = [body('sun', SUN, [0, 0, 0]), body('comet', 1e14, [AU, 0, 0])];
  const orbits = system(bodies, { comet: 0.4 }, 0.5);
  const { semiMajor } = orbitOf(find(orbits, 'comet'), centersOf(orbits.bodies).get('comet')!);
  for (let i = 0; i < 2000; i++) orbits.advance(YEAR / 200);
  const now = orbitOf(find(orbits, 'comet'), centersOf(orbits.bodies).get('comet')!);
  expect(Math.abs(now.semiMajor! / semiMajor! - 1)).toBeLessThan(0.01);
});

it('dos estrellas iguales giran alrededor de su centro, y un planeta, alrededor de las dos', () => {
  const orbits = system([
    body('a', SUN, [-0.1 * AU, 0, 0]),
    body('b', SUN, [0.1 * AU, 0, 0]),
    body('planet', EARTH, [AU, 0, 0]),
  ]);
  for (let i = 0; i < 400; i++) orbits.advance(YEAR / 100);
  const [a, b] = [find(orbits, 'a').position, find(orbits, 'b').position];
  expect(Math.hypot(a[0] + b[0], a[2] + b[2]) / AU).toBeLessThan(0.01);
  expect(distance(a, b) / AU).toBeCloseTo(0.2, 1);
  const planet = Math.hypot(...find(orbits, 'planet').position) / AU;
  expect(planet).toBeGreaterThan(0.8);
  expect(planet).toBeLessThan(1.2);
});

it('sin velocidad, cae en la estrella y desaparece en ella', () => {
  const bodies = [body('sun', SUN, [0, 0, 0], 6.96e8), body('earth', EARTH, [AU, 0, 0])];
  const orbits = system(bodies, { earth: 0 });
  // La teoría: el periodo entre 4·√2, unos 65 días.
  for (let i = 0; i < 60; i++) orbits.advance(DAY);
  expect(orbits.absorbed.size).toBe(0);
  for (let i = 0; i < 10; i++) orbits.advance(DAY);
  expect(orbits.absorbed.get('earth')).toBe('sun');
  expect(find(orbits, 'sun').mass).toBe(SUN + EARTH);
});
