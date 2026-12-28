/** Catálogo de `sky.json`. Las estrellas van de cuatro en cuatro: posición (°), magnitud y color. */
export interface SkyData {
  readonly stars: readonly number[];
  readonly named: readonly (readonly [string, number, number])[];
  readonly figures: readonly {
    readonly name: string;
    /** 1: de las que todo el mundo conoce. */
    readonly rank: number;
    readonly at: readonly [number, number];
    readonly lines: readonly (readonly (readonly [number, number])[])[];
  }[];
  /** Estrellas con nombre menos conocidas, con su magnitud: salen al ampliar. */
  readonly more: readonly (readonly [string, number, number, number])[];
  /** Fuera del sistema solar: magnitud, qué es, largo y ancho en minutos de arco, y años luz. */
  readonly deep: readonly (readonly [
    string,
    number,
    number,
    number,
    DeepKind,
    number,
    number,
    number,
  ])[];
}
export type DeepKind = 'Galaxia' | 'Nebulosa' | 'Cúmulo';

/** «2,5 millones de años luz». */
export function lightYears(far: number): string {
  const [amount, unit] = far >= 1e6 ? [far / 1e6, 'millones de años luz'] : [far, 'años luz'];
  return `${amount.toLocaleString('es', { maximumFractionDigits: 1, useGrouping: 'always' })} ${unit}`;
}

/** Aumento a partir del que sale el nombre de algo de esa magnitud. */
export const zoomFor = (mag: number) => Math.min(Math.max(1.5, 1.5 + (mag - 2) * 0.55), 5);

let loading: Promise<SkyData> | undefined;

/** Se carga la primera vez que hace falta. */
export function loadSky(): Promise<SkyData> {
  loading ??= import('./sky.json').then((file) => file.default as unknown as SkyData);
  return loading;
}
