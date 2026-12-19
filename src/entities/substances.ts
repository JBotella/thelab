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
}

export const NOTHING: Totals = {
  sodium: 0,
  chloride: 0,
  acetate: 0,
  carbonate: 0,
  copper: 0,
  sulfate: 0,
};

export interface Substance {
  readonly name: string;
  /** Lo que aporta cada mol. Los H⁺ y OH⁻ que falten los pone el equilibrio de cargas. */
  readonly content: Partial<Totals>;
  /** mol/L que admite el agua como mucho. */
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
];

/** El orden también se guarda. */
export const INDICATORS = ['Ninguno', 'Universal', 'Fenolftaleína'] as const;
