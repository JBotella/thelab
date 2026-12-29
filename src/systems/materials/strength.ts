import type { Strength } from '@/entities/ground/data';

/** Parte de su alargamiento en la que un metal ya se estrecha por un sitio y pierde fuerza. */
const NECKS = 0.8;
/** Lo que cae hasta romperse, desde lo más que aguantó. */
const FALLS = 0.25;

/** MPa que hace un material al alargarse esa parte de su largo. No cuenta que se haya roto. */
export function pull(material: Strength, strain: number): number {
  const { stiffness, yields, tension, stretch, rubber } = material;
  if (rubber) {
    const long = 1 + strain;
    return Math.min(tension, rubber * (long - 1 / long ** 2) * (1 + (strain / stretch) ** 4 * 4));
  }
  const elastic = stiffness * 1000 * strain;
  if (elastic <= yields || yields === tension) return elastic;
  const start = yields / (stiffness * 1000);
  const neck = stretch * NECKS;
  if (strain < neck) {
    const share = (strain - start) / (neck - start);
    return yields + (tension - yields) * (1 - (1 - share) ** 2.2);
  }
  return tension * (1 - FALLS * Math.min(1, (strain - neck) / (stretch - neck)) ** 1.6);
}

/** MPa que hace al aplastarse esa parte. */
export function push(material: Strength, strain: number): number {
  const { stiffness, yields, crush, rubber } = material;
  if (rubber) {
    const long = Math.max(0.05, 1 - strain);
    return rubber * (1 / long ** 2 - long);
  }
  const elastic = stiffness * 1000 * strain;
  if (crush !== null) return elastic;
  if (elastic <= yields) return elastic;
  // Un metal se ensancha: cada vez hay más material que aplastar.
  return (yields + (material.tension - yields) * Math.min(1, strain / 0.2)) / (1 - strain);
}

/** Parte de su largo a la que se rompe; Infinity si no se rompe así. */
export const breaksAt = (material: Strength, isPulled: boolean): number =>
  isPulled
    ? material.stretch
    : material.crush === null
      ? Infinity
      : material.crush / (material.stiffness * 1000);
