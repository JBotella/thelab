/** Lo que se conserva en las reacciones entre estas disoluciones. En mol, o en mol/L. */
export interface Totals {
  readonly sodium: number;
  readonly chloride: number;
  /** Acetato y ácido acético. */
  readonly acetate: number;
  /** Carbonato, bicarbonato y CO₂ disuelto. */
  readonly carbonate: number;
  /** Disuelto o precipitado. */
  readonly copper: number;
  readonly sulfate: number;
  /** Zn²⁺ y Mg²⁺ disueltos. */
  readonly zinc: number;
  readonly magnesium: number;
  /** Metal sin disolver, en trozos: reacciona poco a poco con los ácidos o con el agua. */
  readonly zincMetal: number;
  readonly magnesiumMetal: number;
  readonly sodiumMetal: number;
  readonly copperMetal: number;
}

export const NOTHING: Totals = {
  sodium: 0,
  chloride: 0,
  acetate: 0,
  carbonate: 0,
  copper: 0,
  sulfate: 0,
  zinc: 0,
  magnesium: 0,
  zincMetal: 0,
  magnesiumMetal: 0,
  sodiumMetal: 0,
  copperMetal: 0,
};

export interface Substance {
  readonly name: string;
  /** Lo que aporta cada mol. Los H⁺ y OH⁻ que falten los pone el equilibrio de cargas. */
  readonly content: Partial<Totals>;
  /** mol/L que admite el agua como mucho. Un metal no se disuelve: son los mol por litro de agua que caben en trozos. */
  readonly solubility: number;
}

/** El orden se guarda en las partidas: las nuevas van al final. */
export const SUBSTANCES: readonly Substance[] = [
  { name: 'Agua', content: {}, solubility: 0 },
  { name: 'Ácido clorhídrico', content: { chloride: 1 }, solubility: 12 },
  { name: 'Sosa cáustica', content: { sodium: 1 }, solubility: 19 },
  { name: 'Vinagre (ácido acético)', content: { acetate: 1 }, solubility: 17 },
  { name: 'Bicarbonato', content: { sodium: 1, carbonate: 1 }, solubility: 1.1 },
  { name: 'Sulfato de cobre', content: { copper: 1, sulfate: 1 }, solubility: 1.3 },
  { name: 'Sal común', content: { sodium: 1, chloride: 1 }, solubility: 6.1 },
  // Metales en trozos, en agua: para echarles ácido, o el sodio, que reacciona con el agua sola.
  { name: 'Cinc (granalla)', content: { zincMetal: 1 }, solubility: 5 },
  { name: 'Magnesio (cinta)', content: { magnesiumMetal: 1 }, solubility: 5 },
  { name: 'Sodio', content: { sodiumMetal: 1 }, solubility: 5 },
  { name: 'Cobre (virutas)', content: { copperMetal: 1 }, solubility: 5 },
];

/** El orden también se guarda. */
export const INDICATORS = ['Ninguno', 'Universal', 'Fenolftaleína'] as const;
