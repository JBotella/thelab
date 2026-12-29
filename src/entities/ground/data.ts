/** Lo que aguanta un material. Rigidez en GPa y tensiones en MPa. */
export interface Strength {
  readonly name: string;
  readonly color: string;
  readonly metal: boolean;
  readonly stiffness: number;
  /**
   * Al estirarlo: hasta dónde vuelve a su sitio, lo más que aguanta y lo que se alarga antes de
   * romperse, de 0 a 1. Si `yields` es igual que `tension`, salta sin avisar.
   */
  readonly yields: number;
  readonly tension: number;
  readonly stretch: number;
  /** MPa que aguanta al aplastarlo; null si se aplasta sin romperse. */
  readonly crush: number | null;
  /** MPa de una goma, que no sigue la ley de Hooke. */
  readonly rubber?: number;
}

/** El orden se guarda en las partidas. */
export const STRENGTHS: readonly Strength[] = [
  {
    name: 'Acero',
    color: '#8f999f',
    metal: true,
    stiffness: 200,
    yields: 250,
    tension: 410,
    stretch: 0.25,
    crush: null,
  },
  {
    name: 'Aluminio',
    color: '#c9ced2',
    metal: true,
    stiffness: 69,
    yields: 240,
    tension: 290,
    stretch: 0.12,
    crush: null,
  },
  {
    name: 'Cobre',
    color: '#b8642a',
    metal: true,
    stiffness: 117,
    yields: 70,
    tension: 220,
    stretch: 0.45,
    crush: null,
  },
  {
    name: 'Madera (a lo largo)',
    color: '#b98d5c',
    metal: false,
    stiffness: 11,
    yields: 90,
    tension: 90,
    stretch: 0.0082,
    crush: 45,
  },
  {
    name: 'Metacrilato',
    color: '#bfe0e8',
    metal: false,
    stiffness: 3,
    yields: 70,
    tension: 70,
    stretch: 0.0233,
    crush: 110,
  },
  {
    name: 'Vidrio',
    color: '#d5edf2',
    metal: false,
    stiffness: 70,
    yields: 50,
    tension: 50,
    stretch: 0.00071,
    crush: 800,
  },
  {
    name: 'Hormigón',
    color: '#9a9a94',
    metal: false,
    stiffness: 30,
    yields: 3,
    tension: 3,
    stretch: 0.0001,
    crush: 35,
  },
  {
    name: 'Goma',
    color: '#22262a',
    metal: false,
    stiffness: 0.0015,
    yields: 15,
    tension: 15,
    stretch: 5,
    crush: null,
    rubber: 0.5,
  },
];

/** De qué está hecho un edificio: parte de su vaivén que pierde en cada ciclo, y lo que aguanta torcerse. */
export const FRAMES = [
  { name: 'Acero', damping: 0.02, drift: 0.03, color: '#c9552b' },
  { name: 'Hormigón armado', damping: 0.05, drift: 0.02, color: '#a9a9a2' },
  { name: 'Ladrillo', damping: 0.07, drift: 0.005, color: '#a5533b' },
] as const;
