import type { Totals } from '@/entities/substances';

// Equilibrio de una disolución acuosa a 25 °C. No hay lista de reacciones: se conoce cuánto hay de
// cada cosa y se busca el pH al que las cargas se compensan. Neutralizaciones, burbujas y
// precipitados salen de ahí. No se tienen en cuenta la fuerza iónica ni el cambio de las
// constantes con la temperatura.

/** Producto iónico del agua. */
const KW = 1e-14;
/** Acidez del ácido acético y las dos del carbónico. */
const KA_ACETIC = 10 ** -4.76;
const KA_CARBONIC = 10 ** -6.35;
const KA_BICARBONATE = 10 ** -10.33;
/** Producto de solubilidad del hidróxido de cobre. */
const KSP_COPPER = 2.2e-20;

/**
 * kJ/mol de cada especie, a partir de sus entalpías de formación. El origen es agua, H⁺, acetato,
 * carbonato y Cu²⁺: lo que cambia al reaccionar es la diferencia.
 */
export const ENTHALPY = {
  hydroxide: 55.8,
  acetic: 0.4,
  bicarbonate: -14.9,
  dissolvedGas: -22.5,
  copperHydroxide: 57.1,
};
/** kJ que se lleva cada mol de CO₂ al escapar, respecto al mismo origen. */
export const GAS_ENTHALPY = -2.2;

export interface Equilibrium {
  readonly ph: number;
  /** mol/L de CO₂ disuelto. */
  readonly dissolvedGas: number;
  /** mol/L de Cu²⁺ disuelto. */
  readonly copper: number;
  /** mol por litro de hidróxido de cobre, sólido. */
  readonly solid: number;
  /** kJ/L respecto al origen. */
  readonly enthalpy: number;
}

/** Especies a un pH dado y la carga que sobra, en mol/L. Crece con la acidez. */
function speciate(totals: Totals, ph: number) {
  const proton = 10 ** -ph;
  const hydroxide = KW / proton;
  const acetate = (totals.acetate * KA_ACETIC) / (KA_ACETIC + proton);
  const shares = [proton ** 2, KA_CARBONIC * proton, KA_CARBONIC * KA_BICARBONATE] as const;
  const part = totals.carbonate / (shares[0] + shares[1] + shares[2]);
  const copper = Math.min(totals.copper, KSP_COPPER / hydroxide ** 2);
  const charge =
    totals.sodium +
    totals.lithium +
    totals.potassium +
    totals.cesium +
    2 * copper +
    2 * totals.zinc +
    2 * totals.magnesium +
    proton -
    hydroxide -
    totals.chloride -
    2 * totals.sulfate -
    acetate -
    part * (shares[1] + 2 * shares[2]);
  return {
    charge,
    hydroxide,
    copper,
    acetic: totals.acetate - acetate,
    dissolvedGas: part * shares[0],
    bicarbonate: part * shares[1],
  };
}

/** Las cantidades, en mol/L. */
export function equilibrate(totals: Totals): Equilibrium {
  let [low, high] = [-2, 16];
  for (let i = 0; i < 50; i++) {
    const middle = (low + high) / 2;
    if (speciate(totals, middle).charge > 0) low = middle;
    else high = middle;
  }
  const ph = (low + high) / 2;
  const { hydroxide, copper, acetic, dissolvedGas, bicarbonate } = speciate(totals, ph);
  const solid = totals.copper - copper;
  return {
    ph,
    dissolvedGas,
    copper,
    solid,
    enthalpy:
      ENTHALPY.hydroxide * hydroxide +
      ENTHALPY.acetic * acetic +
      ENTHALPY.bicarbonate * bicarbonate +
      ENTHALPY.dissolvedGas * dissolvedGas +
      ENTHALPY.copperHydroxide * solid,
  };
}
