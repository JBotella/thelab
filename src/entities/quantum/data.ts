/** Lo que suelta un átomo al desintegrarse. */
export type Ray = 'alpha' | 'beta' | 'gamma';

export interface Isotope {
  readonly name: string;
  readonly ray: Ray;
  /** s en los que se desintegra la mitad; Infinity si aquí no se nota. */
  readonly halfLife: number;
  /** cm²/g: lo que frena cada gramo por cm² que cruza, y los g/cm² de los que no pasa. */
  readonly stops: number;
  readonly reach: number;
}

/** El orden se guarda en las partidas. */
export const ISOTOPES: readonly Isotope[] = [
  { name: 'Americio-241 (alfa)', ray: 'alpha', halfLife: Infinity, stops: 0, reach: 0.0049 },
  { name: 'Estroncio-90 (beta)', ray: 'beta', halfLife: Infinity, stops: 6.6, reach: 1.1 },
  { name: 'Cobalto-60 (gamma)', ray: 'gamma', halfLife: Infinity, stops: 0.057, reach: Infinity },
  { name: 'Protactinio-234m (70 s)', ray: 'beta', halfLife: 70, stops: 6.6, reach: 1.1 },
  { name: 'Bario-137m (2,6 min)', ray: 'gamma', halfLife: 153, stops: 0.105, reach: Infinity },
];

/** Pantallas: gramos por centímetro cúbico de cada una. */
export const SHIELDS = [
  { name: 'Papel', density: 0.8, color: '#f3f1ea' },
  { name: 'Aluminio', density: 2.7, color: '#c4cbd0' },
  { name: 'Plomo', density: 11.34, color: '#56606b' },
] as const;

/** eV que cuesta sacar un electrón de cada metal. */
export const CATHODES = [
  { name: 'Cesio', work: 2.1, color: '#d9c078' },
  { name: 'Sodio', work: 2.28, color: '#d8d6cc' },
  { name: 'Cinc', work: 4.3, color: '#8e989d' },
  { name: 'Cobre', work: 4.65, color: '#b8642a' },
] as const;
