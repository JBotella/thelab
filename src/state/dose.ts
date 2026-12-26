/** g que se pueden echar de un sólido de cada vez. */
export const DOSES = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000] as const;

/** La siguiente cantidad, hacia arriba o hacia abajo. Por debajo de todas, null: una cucharada. */
export function nextDose(grams: number | null, direction: 1 | -1): number | null {
  const index = grams === null ? -1 : DOSES.findIndex((dose) => dose >= grams);
  return DOSES[Math.min(index + direction, DOSES.length - 1)] ?? null;
}

export const formatGrams = (grams: number) =>
  grams >= 1000
    ? `${(grams / 1000).toLocaleString('es', { maximumSignificantDigits: 3 })} kg`
    : `${grams.toLocaleString('es', { maximumSignificantDigits: 3 })} g`;
