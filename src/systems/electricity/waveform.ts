/** Medidas de una onda, en las mismas unidades que sus muestras. */
export interface WaveMeasure {
  readonly max: number;
  readonly min: number;
  readonly mean: number;
  /** Valor eficaz: el de una tensión continua que calentaría lo mismo. */
  readonly rms: number;
}

export function measureWave(samples: readonly number[]): WaveMeasure {
  if (samples.length === 0) return { max: 0, min: 0, mean: 0, rms: 0 };
  const average = (of: (value: number) => number) =>
    samples.reduce((sum, value) => sum + of(value), 0) / samples.length;
  return {
    max: Math.max(...samples),
    min: Math.min(...samples),
    mean: average((value) => value),
    rms: Math.sqrt(average((value) => value ** 2)),
  };
}

/** Voltios de cada división de la pantalla, 1, 2 o 5 por una potencia de 10: cabe todo. */
export function voltsPerDivision(channels: readonly (readonly number[])[], divisions: number) {
  const peak = Math.max(1e-3, ...channels.flat().map(Math.abs));
  const wanted = (peak * 1.05) / divisions;
  const power = 10 ** Math.floor(Math.log10(wanted));
  return power * ([1, 2, 5].find((step) => step * power >= wanted) ?? 10);
}
