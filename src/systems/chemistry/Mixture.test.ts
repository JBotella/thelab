import { describe, expect, it } from 'vitest';
import { SUBSTANCES } from '@/entities/substances';
import { Mixture, waterPortion } from './Mixture';

const [WATER, ACID, SODA, VINEGAR, BICARBONATE, COPPER, SALT] = SUBSTANCES.map((_, i) => i);
const mix = (substance: number, concentration: number, volume = 1, indicator = 0) =>
  new Mixture(10, volume, substance, concentration, indicator);
const ph = (mixture: Mixture) => mixture.equilibrium.ph;
const pour = (into: Mixture, from: Mixture, volume = from.volume) => into.add(from.take(volume));

describe('mezclas', () => {
  it.each([
    ['agua', WATER!, 0, 7],
    ['ácido clorhídrico 0,1 M', ACID!, 0.1, 1],
    ['sosa 0,1 M', SODA!, 0.1, 13],
    ['ácido acético 0,1 M', VINEGAR!, 0.1, 2.88],
    ['bicarbonato 0,1 M', BICARBONATE!, 0.1, 8.3],
    ['sal 1 M', SALT!, 1, 7],
  ])('el pH de %s es el conocido', (_, substance, concentration, expected) => {
    expect(ph(mix(substance, concentration))).toBeCloseTo(expected, 1);
  });

  it('un ácido y una base fuertes se neutralizan y se calientan 6,7 °C', () => {
    const acid = mix(ACID!, 1);
    pour(acid, mix(SODA!, 1));
    expect(ph(acid)).toBeCloseTo(7, 1);
    // 55,8 kJ entre 2 L de agua.
    expect(acid.temperature - 20).toBeCloseTo(55.8 / (2 * 4.18), 1);
  });

  it('da igual añadirlo de golpe que poco a poco', () => {
    const [once, slowly] = [mix(ACID!, 1), mix(ACID!, 1)];
    pour(once, mix(SODA!, 1, 0.7));
    const soda = mix(SODA!, 1, 0.7);
    for (let i = 0; i < 70; i++) pour(slowly, soda, 0.01);
    expect(ph(slowly)).toBeCloseTo(ph(once), 6);
    expect(slowly.temperature).toBeCloseTo(once.temperature, 6);
  });

  it('a media valoración, el vinagre tiene su pKa', () => {
    const vinegar = mix(VINEGAR!, 0.1);
    pour(vinegar, mix(SODA!, 0.1, 0.5));
    expect(ph(vinegar)).toBeCloseTo(4.76, 2);
  });

  it('el vinagre con bicarbonato burbujea, se enfría y pierde casi todo el CO₂', () => {
    const vinegar = mix(VINEGAR!, 1);
    pour(vinegar, mix(BICARBONATE!, 1));
    let released = 0;
    vinegar.step(1 / 60, 0);
    expect(vinegar.gas).toBeGreaterThan(0.1);
    for (let i = 0; i < 1200; i++) {
      released += vinegar.gas / 60;
      vinegar.step(1 / 60, 0);
    }
    expect(released).toBeGreaterThan(0.85);
    expect(released).toBeLessThan(1);
    expect(vinegar.temperature).toBeLessThan(20);
    expect(vinegar.gas).toBeLessThan(1e-3);
  });

  it('la sosa precipita el cobre, y el ácido lo vuelve a disolver', () => {
    const copper = mix(COPPER!, 0.1);
    expect(ph(copper)).toBeGreaterThan(4);
    expect(ph(copper)).toBeLessThan(5);
    expect(copper.equilibrium.solid).toBeLessThan(1e-3);
    pour(copper, mix(SODA!, 0.2));
    expect(copper.equilibrium.solid * copper.volume).toBeGreaterThan(0.099);
    pour(copper, mix(ACID!, 0.5));
    expect(copper.equilibrium.solid).toBeLessThan(1e-6);
  });

  it('conserva la materia, y lo que no cabe se derrama', () => {
    const small = new Mixture(1, 0.9, SALT!, 1, 0);
    pour(small, mix(WATER!, 0, 0.9));
    expect(small.volume).toBeCloseTo(1, 9);
    expect(small.contents.sodium).toBeCloseTo(0.5, 9);
  });

  it('hierve a 100 °C y solo se va el agua', () => {
    const salt = mix(SALT!, 1);
    salt.step(1, 80 * 4.18);
    expect(salt.temperature).toBeCloseTo(100, 6);
    expect(salt.steam).toBeCloseTo(0, 9);
    salt.step(1, 2257 / 2);
    expect(salt.volume).toBeCloseTo(0.5, 6);
    expect(salt.contents.sodium).toBe(1);
    for (let i = 0; i < 100; i++) salt.step(1, 1000);
    expect(salt.volume).toBeCloseTo(0.1, 6);
  });

  it('el agua diluye, y el indicador con ella', () => {
    const acid = mix(ACID!, 0.1, 1, 1);
    acid.add(waterPortion(9));
    expect(ph(acid)).toBeCloseTo(2, 2);
    expect(acid.indicators[1]).toBeCloseTo(0.1, 6);
  });

  it('un recipiente vacío no da problemas', () => {
    const empty = mix(WATER!, 0, 0);
    empty.step(1, 10);
    expect(empty.take(1).volume).toBe(0);
    pour(empty, mix(ACID!, 0.1));
    expect(ph(empty)).toBeCloseTo(1, 2);
    expect(empty.temperature).toBeCloseTo(20, 6);
  });
});

describe('metales', () => {
  const metal = (name: string) =>
    SUBSTANCES.findIndex((substance) => substance.name.startsWith(name));
  const [ZINC, MAGNESIUM, SODIUM, COPPER_METAL] = ['Cinc', 'Magnesio', 'Sodio', 'Cobre ('].map(
    metal,
  );
  /** Avanza `seconds` y devuelve el hidrógeno soltado, en mol. */
  const wait = (mixture: Mixture, seconds: number) => {
    let hydrogen = 0;
    for (let i = 0; i < seconds * 60; i++) {
      mixture.step(1 / 60, 0);
      hydrogen += mixture.gas / 60;
    }
    return hydrogen;
  };
  /** 0,05 mol de metal en 0,5 L de ácido 1 M. */
  const inAcid = (substance: number) => {
    const acid = mix(ACID!, 1, 0.5);
    pour(acid, mix(substance!, 1, 0.05));
    return acid;
  };

  it('el magnesio y el cinc se disuelven en ácido soltando hidrógeno; el cobre, no', () => {
    const magnesium = inAcid(MAGNESIUM!);
    const zinc = inAcid(ZINC!);
    const copper = inAcid(COPPER_METAL!);
    const [h2Mg, h2Zn, h2Cu] = [magnesium, zinc, copper].map((mixture) => wait(mixture, 5));
    // Serie de reactividad: el magnesio, más deprisa que el cinc.
    expect(h2Mg!).toBeGreaterThan(h2Zn!);
    expect(h2Zn!).toBeGreaterThan(0.005);
    expect(h2Cu).toBe(0);
    expect(magnesium.temperature).toBeGreaterThan(zinc.temperature);
    expect(ph(magnesium)).toBeGreaterThan(ph(copper));
  });

  it('todo el magnesio acaba disuelto: un mol de H₂ por cada mol de metal', () => {
    const magnesium = inAcid(MAGNESIUM!);
    expect(wait(magnesium, 60)).toBeCloseTo(0.05, 3);
    expect(magnesium.metal).toBeLessThan(1e-5);
  });

  it('el sodio reacciona con el agua sola: calienta y la deja muy básica', () => {
    const water = mix(WATER!, 0, 0.5);
    pour(water, mix(SODIUM!, 1, 0.05));
    const hydrogen = wait(water, 5);
    // 2 Na + 2 H₂O → 2 NaOH + H₂
    expect(hydrogen).toBeCloseTo(0.025, 3);
    expect(ph(water)).toBeGreaterThan(12.5);
    // 0,05 mol · 184 kJ/mol en medio litro: unos 4,4 °C.
    expect(water.temperature - 20).toBeCloseTo(4.4, 0);
  });

  it('el cinc en sulfato de cobre se cubre de cobre', () => {
    const blue = mix(COPPER!, 0.5, 0.5);
    pour(blue, mix(ZINC!, 1, 0.1));
    wait(blue, 20);
    expect(blue.contents.copperMetal).toBeGreaterThan(0.05);
    expect(blue.equilibrium.copper).toBeLessThan(0.5 * 0.6);
  });
});
