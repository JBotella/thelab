/** Sitio de la Tierra. */
export interface Place {
  readonly name: string;
  /** Grados: norte y este, positivos. */
  readonly latitude: number;
  readonly longitude: number;
  /** Huso, como «Europe/Madrid». null: se usa la hora solar. */
  readonly zone: string | null;
}
