/** V de cada metal en una disolución suya, respecto al hidrógeno. */
export const METAL_CELLS = [
  { name: 'Magnesio', potential: -2.37, mass: 24.3, charge: 2, color: '#d9dee1' },
  { name: 'Aluminio', potential: -1.66, mass: 27, charge: 3, color: '#c4cbd0' },
  { name: 'Cinc', potential: -0.76, mass: 65.4, charge: 2, color: '#8e989d' },
  { name: 'Hierro', potential: -0.44, mass: 55.8, charge: 2, color: '#6f7073' },
  { name: 'Plomo', potential: -0.13, mass: 207.2, charge: 2, color: '#56606b' },
  { name: 'Cobre', potential: 0.34, mass: 63.5, charge: 2, color: '#b8642a' },
  { name: 'Plata', potential: 0.8, mass: 107.9, charge: 1, color: '#eceef0' },
] as const;

/** Lo que se pone entre las dos placas, y Ω que opone en un vaso pequeño. */
export const ELECTROLYTES = [
  { name: 'Agua con sal', resistance: 25 },
  { name: 'Zumo de limón', resistance: 400 },
  { name: 'Ácido de batería', resistance: 0.6 },
  { name: 'Agua destilada', resistance: 200_000 },
] as const;

export interface Salt {
  readonly name: string;
  readonly color: string;
  readonly shape: 'cube' | 'octahedron' | 'prism';
  /** g/cm³ del cristal, y g que admiten 100 g de agua a 0, 20, 40, 60 y 80 °C. */
  readonly density: number;
  readonly solubility: readonly number[];
}

export const SALTS: readonly Salt[] = [
  {
    name: 'Sulfato de cobre',
    color: '#1f63d0',
    shape: 'prism',
    density: 2.28,
    solubility: [23.1, 32, 44.6, 61.8, 83.8],
  },
  {
    name: 'Alumbre',
    color: '#eef4f7',
    shape: 'octahedron',
    density: 1.73,
    solubility: [5.7, 11.4, 23.8, 57.4, 110],
  },
  {
    name: 'Sal común',
    color: '#f7f7f4',
    shape: 'cube',
    density: 2.17,
    solubility: [35.7, 35.9, 36.4, 37.1, 38],
  },
];

/** Colorantes: su color y a qué parte del camino del agua llegan. */
const DYES = {
  yellow: { color: '#f2c800', climbs: 0.52 },
  red: { color: '#d8213c', climbs: 0.68 },
  blue: { color: '#1668c9', climbs: 0.9 },
  black: { color: '#15171a', climbs: 0 },
} as const;
export interface Dye {
  readonly color: string;
  readonly climbs: number;
}
export const INKS: readonly { readonly name: string; readonly dyes: readonly Dye[] }[] = [
  { name: 'Rotulador negro', dyes: [DYES.yellow, DYES.red, DYES.blue] },
  { name: 'Rotulador verde', dyes: [DYES.yellow, DYES.blue] },
  { name: 'Rotulador naranja', dyes: [DYES.yellow, DYES.red] },
  { name: 'Rotulador permanente', dyes: [DYES.black] },
];
