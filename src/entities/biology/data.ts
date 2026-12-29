/** Lo que se pone en el microscopio. El orden se guarda en las partidas. */
export const SAMPLES = [
  { name: 'Piel de cebolla', id: 'onion' },
  { name: 'Gota de sangre', id: 'blood' },
  { name: 'Agua de una charca', id: 'pond' },
  { name: 'Hoja por debajo', id: 'leaf' },
  { name: 'Bacterias del yogur', id: 'bacteria' },
] as const;
export type SampleId = (typeof SAMPLES)[number]['id'];

/** Aumentos de cada objetivo; el ocular pone otros diez. */
export const OBJECTIVES = [4, 10, 40, 100] as const;
export const EYEPIECE = 10;

export interface Species {
  readonly name: string;
  /** m que llega a medir, y días que tarda en crecer. */
  readonly tall: number;
  readonly days: number;
  /** Pares de hojas, lo que miden respecto al tallo y su color. */
  readonly leaves: number;
  readonly leaf: number;
  readonly color: string;
  /** Color de su flor; null si no da. */
  readonly flower: string | null;
}

export const SPECIES: readonly Species[] = [
  {
    name: 'Judía',
    tall: 0.45,
    days: 35,
    leaves: 5,
    leaf: 0.2,
    color: '#3f9a3a',
    flower: '#f3eef8',
  },
  {
    name: 'Girasol',
    tall: 1.6,
    days: 70,
    leaves: 8,
    leaf: 0.14,
    color: '#4a8f2f',
    flower: '#f5b90f',
  },
  { name: 'Trigo', tall: 0.8, days: 90, leaves: 6, leaf: 0.3, color: '#8fae45', flower: '#d9b45b' },
];
