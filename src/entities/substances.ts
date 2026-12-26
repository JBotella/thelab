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
  /** Los demás metales alcalinos, disueltos y en trozos. */
  readonly lithium: number;
  readonly potassium: number;
  readonly cesium: number;
  readonly lithiumMetal: number;
  readonly potassiumMetal: number;
  readonly cesiumMetal: number;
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
  lithium: 0,
  potassium: 0,
  cesium: 0,
  lithiumMetal: 0,
  potassiumMetal: 0,
  cesiumMetal: 0,
};

export interface Substance {
  readonly name: string;
  /** Lo que aporta cada mol. Los H⁺ y OH⁻ que falten los pone el equilibrio de cargas. */
  readonly content: Partial<Totals>;
  /** mol/L que admite el agua como mucho. Un metal no se disuelve: son los mol por litro de agua que caben en trozos. */
  readonly solubility: number;
  /** Si se puede echar en seco, a cucharadas. */
  readonly solid?: Solid;
}

export interface Solid {
  /** g/mol */
  readonly mass: number;
  /** kJ que suelta cada mol al disolverse; negativos, si enfría. */
  readonly heat: number;
  readonly color: string;
}

/** El orden se guarda en las partidas: las nuevas van al final. */
export const SUBSTANCES: readonly Substance[] = [
  { name: 'Agua', content: {}, solubility: 0 },
  { name: 'Ácido clorhídrico', content: { chloride: 1 }, solubility: 12 },
  { name: 'Sosa cáustica', content: { sodium: 1 }, solubility: 19 },
  { name: 'Vinagre (ácido acético)', content: { acetate: 1 }, solubility: 17 },
  {
    name: 'Bicarbonato',
    content: { sodium: 1, carbonate: 1 },
    solubility: 1.1,
    solid: { mass: 84, heat: -17, color: '#f4f4f0' },
  },
  {
    name: 'Sulfato de cobre',
    content: { copper: 1, sulfate: 1 },
    solubility: 1.3,
    solid: { mass: 249.7, heat: -6, color: '#2f7fd6' },
  },
  {
    name: 'Sal común',
    content: { sodium: 1, chloride: 1 },
    solubility: 6.1,
    solid: { mass: 58.4, heat: -3.9, color: '#fbfbfb' },
  },
  // Metales en trozos, en agua: para echarles ácido, o el sodio, que reacciona con el agua sola.
  {
    name: 'Cinc (granalla)',
    content: { zincMetal: 1 },
    solubility: 5,
    solid: { mass: 65.4, heat: 0, color: '#8e989d' },
  },
  {
    name: 'Magnesio (cinta)',
    content: { magnesiumMetal: 1 },
    solubility: 5,
    solid: { mass: 24.3, heat: 0, color: '#d9dee1' },
  },
  {
    name: 'Sodio',
    content: { sodiumMetal: 1 },
    solubility: 5,
    solid: { mass: 23, heat: 0, color: '#d8d0b4' },
  },
  {
    name: 'Cobre (virutas)',
    content: { copperMetal: 1 },
    solubility: 5,
    solid: { mass: 63.5, heat: 0, color: '#b8642a' },
  },
  // Alcalinos: cuanto más abajo en su columna, más violentos.
  {
    name: 'Litio',
    content: { lithiumMetal: 1 },
    solubility: 5,
    solid: { mass: 6.94, heat: 0, color: '#c3c6c4' },
  },
  {
    name: 'Potasio',
    content: { potassiumMetal: 1 },
    solubility: 5,
    solid: { mass: 39.1, heat: 0, color: '#c9cbd6' },
  },
  {
    name: 'Cesio',
    content: { cesiumMetal: 1 },
    solubility: 5,
    solid: { mass: 132.9, heat: 0, color: '#d9c27a' },
  },
];

/** El orden también se guarda. */
export const INDICATORS = ['Ninguno', 'Universal', 'Fenolftaleína'] as const;
