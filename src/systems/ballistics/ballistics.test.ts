import { describe, expect, it } from 'vitest';
import { AMMO as PRESETS, LININGS, PLATES } from '@/entities/ballistics/data';
import { loadOf } from '@/entities/ballistics/load';
import { Slab, standardFire } from './furnace';
import { afterAir, energyOf, overpressure, strike, swingHeight } from './impact';
import { Gel } from './gel';

const AMMO = PRESETS.map((_, ammo) => loadOf({ ammo }).ammo);
const [rubber, pellet, heavy, fast, hard] = AMMO as [never, never, never, never, never];
const plate = (name: string) => PLATES.find((one) => one.name === name)!;
const hit = (ammo: (typeof AMMO)[number], name: string, mm: number) =>
  strike(ammo, plate(name), mm / 1000, ammo.speed);
/** mm que hacen falta para pararla. */
const stops = (ammo: (typeof AMMO)[number], name: string) => {
  let mm = 0.5;
  while (hit(ammo, name, mm).through) mm += 0.5;
  return mm;
};

describe('el fuego en el gel', () => {
  it.each([
    ['el pecho', [0, 1.3, 0.1]],
    ['una pierna', [0.11, 0.4, 0.05]],
  ] as const)('prende en %s y se extiende', (_, at) => {
    const gel = new Gel(1.75);
    const burn = (seconds: number) => {
      for (let i = 0; i < seconds * 10; i++) gel.step(0.1, 20, true, () => [0, 1, 0]);
      return gel.flames().length;
    };
    gel.warmAt([...at], 0.02, 100, 4);
    const [first, later] = [burn(5), burn(50)];
    expect(first).toBeGreaterThan(5);
    expect(later).toBeGreaterThan(first * 2);
    expect(gel.share).toBeLessThan(0.99);
  });
});

describe('lo que para una bala', () => {
  it('la energía cuenta más con la velocidad que con el peso', () => {
    const [slow, quick] = [heavy, fast] as (typeof AMMO)[number][];
    expect(energyOf(slow!.mass, slow!.speed)).toBeCloseTo(518, 0);
    expect(energyOf(quick!.mass, quick!.speed)).toBeGreaterThan(1700);
  });

  it('en acero, unos 2 mm para la lenta, menos de 10 la rápida y más la de punta dura', () => {
    expect(stops(heavy, 'Acero')).toBeGreaterThan(1.5);
    expect(stops(heavy, 'Acero')).toBeLessThan(3);
    expect(stops(fast, 'Acero')).toBeGreaterThan(6);
    expect(stops(fast, 'Acero')).toBeLessThan(11);
    expect(stops(hard, 'Acero')).toBeGreaterThan(14);
    expect(stops(hard, 'Acero')).toBeLessThan(25);
  });

  it('un chaleco de 7 mm para la lenta, y no las de fusil', () => {
    expect(hit(heavy, 'Kevlar', 7).through).toBe(false);
    expect(hit(fast, 'Kevlar', 7).through).toBe(true);
    expect(hit(hard, 'Kevlar', 7).through).toBe(true);
  });

  it('en gel, la lenta entra más de medio metro y el balín, un palmo', () => {
    const [deep, short] = [hit(heavy, 'Gel balístico', 2000), hit(pellet, 'Gel balístico', 2000)];
    expect(deep.depth).toBeGreaterThan(0.45);
    expect(deep.depth).toBeLessThan(0.8);
    expect(short.depth).toBeGreaterThan(0.08);
    expect(short.depth).toBeLessThan(0.2);
    // La rápida da vueltas: entra menos que la lenta, aunque lleve el triple de energía.
    expect(hit(fast, 'Gel balístico', 2000).depth).toBeLessThan(deep.depth);
  });

  it('la energía no se pierde: la que falta se la queda la placa', () => {
    for (const ammo of AMMO) {
      for (const { name } of PLATES) {
        const { enters, leaves, absorbed, depth } = hit(ammo, name, 12);
        expect(energyOf(ammo.mass, leaves) + absorbed).toBeCloseTo(energyOf(ammo.mass, enters), 6);
        expect(leaves).toBeLessThan(enters);
        expect(depth).toBeLessThanOrEqual(0.012);
      }
    }
  });

  it('el tungsteno entra más que el acero, y el hielo no entra', () => {
    const at = PRESETS.findIndex(({ name }) => name === '7,62 × 51 OTAN');
    const [steel, tungsten, ice] = [4, 5, 8].map(
      (projectile) => hit(loadOf({ ammo: at, projectile }).ammo, 'Acero', 100).depth,
    ) as [number, number, number];
    expect(tungsten).toBeGreaterThan(steel);
    expect(ice).toBeLessThan(steel / 4);
  });

  it('una de punta hueca se queda antes en el gel', () => {
    const [round, hollow] = ['9 mm Parabellum', '9 mm de punta hueca'].map(
      (name) =>
        hit(
          AMMO.find((one) => one.name === name)!,
          'Gel balístico',
          2000,
        ).depth,
    ) as [number, number];
    expect(hollow).toBeLessThan(round * 0.7);
    expect(hollow).toBeGreaterThan(0.2);
  });

  it('la goma no pasa una tabla, pero rompe un cristal', () => {
    expect(hit(rubber, 'Madera', 15).through).toBe(false);
    expect(hit(rubber, 'Vidrio', 4).shattered).toBe(true);
  });

  it('en 10 m de aire apenas pierde, y sin aire, nada', () => {
    const [ammo] = [heavy as (typeof AMMO)[number]];
    expect(afterAir(ammo!, 360, 10, 1.2) / 360).toBeGreaterThan(0.97);
    expect(afterAir(ammo!, 360, 10, 0)).toBe(360);
  });
});

it('el péndulo balístico sube según el impulso', () => {
  // 8 g a 360 m/s en 5 kg: 0,575 m/s, 1,7 cm.
  expect(swingHeight(0.008, 4.992, 360, 9.81)).toBeCloseTo(0.0169, 3);
});

it('la onda de 1 kg de TNT a 5 m pasa de 30 kPa, y baja mucho con la distancia', () => {
  expect(overpressure(1000, 5)).toBeGreaterThan(28);
  expect(overpressure(1000, 5)).toBeLessThan(45);
  expect(overpressure(10, 0.4) / overpressure(10, 1.6)).toBeGreaterThan(6);
});

describe('el horno de ensayo', () => {
  const minutes = (name: string, mm: number, most = 180) => {
    const slab = new Slab(
      LININGS.find((one) => one.name === name)!,
      mm / 1000,
    );
    while (!slab.failed && slab.time < most * 60) slab.step(10);
    return slab.failed ? slab.failed.at / 60 : Infinity;
  };

  it('sigue la curva de la norma: 842 °C a la media hora y 945 a la hora', () => {
    expect(standardFire(1800)).toBeCloseTo(842, 0);
    expect(standardFire(3600)).toBeCloseTo(945, 0);
  });

  it('el acero solo no aísla, y el yeso y el hormigón, sí', () => {
    expect(minutes('Acero', 5)).toBeLessThan(8);
    expect(minutes('Yeso', 12.5)).toBeGreaterThan(10);
    expect(minutes('Yeso', 12.5)).toBeLessThan(35);
    // Un muro de 10 cm aguanta entre una hora y dos.
    expect(minutes('Hormigón', 100)).toBeGreaterThan(60);
    expect(minutes('Hormigón', 100)).toBeLessThan(160);
    expect(minutes('Lana de roca', 100)).toBeGreaterThan(40);
  });

  it('la madera se come poco a poco: unos 0,7 mm por minuto', () => {
    const pace = 40 / minutes('Madera', 40);
    expect(pace).toBeGreaterThan(0.4);
    expect(pace).toBeLessThan(1.3);
  });

  it('el aluminio se funde', () => {
    const slab = new Slab(LININGS[1]!, 0.005);
    slab.step(3600);
    expect(slab.lost).toBe(1);
  });

  it('da lo mismo a pasos cortos que largos', () => {
    const [short, long] = [0, 1].map(() => new Slab(LININGS[3]!, 0.02));
    for (let i = 0; i < 1200; i++) short!.step(1);
    for (let i = 0; i < 20; i++) long!.step(60);
    expect(Math.abs(short!.back - long!.back)).toBeLessThan(3);
  });
});
