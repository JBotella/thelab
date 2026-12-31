/** Cara que ve quien mira a lo largo del viento: su área y lo de frente que le da, de 0 a 1. */
export interface Facet {
  readonly area: number;
  readonly facing: number;
}

/**
 * Lo que pesa la forma de delante y la de detrás. Salen de dos formas conocidas: una bola, con 0,47,
 * y un cono de punta al viento, con 0,5. Un cubo queda en 0,94: el de verdad tiene 1,05.
 */
const FRONT = 0.587;
const REAR = 0.353;
/** Lo que roza el aire hasta en lo más afilado. */
const LEAST = 0.04;

const squared = (facets: readonly Facet[], area: number) =>
  facets.reduce((sum, { area: own, facing }) => sum + own * facing ** 2, 0) / area;

/**
 * Coeficiente de resistencia de una forma: cuesta más cuanto más de frente recibe el aire, y cuanto
 * más de golpe se acaba por detrás.
 */
export function dragOf(front: readonly Facet[], rear: readonly Facet[]) {
  const area = front.reduce((sum, facet) => sum + facet.area, 0);
  const behind = rear.reduce((sum, facet) => sum + facet.area, 0);
  if (area <= 0 || behind <= 0) return { area: 0, coefficient: 0 };
  const coefficient = FRONT * squared(front, area) + REAR * squared(rear, behind);
  return { area, coefficient: Math.max(LEAST, coefficient) };
}
