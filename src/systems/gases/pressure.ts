/** Pa a nivel del mar, con el aire normal de la Tierra. */
export const ATMOSPHERE = 101_325;
/** kg/m³ de ese aire. */
const EARTH_AIR = 1.2;
/** Pa del aire del laboratorio: tantas veces los normales como más denso es. */
export const airPressure = (air: number): number => (ATMOSPHERE * air) / EARTH_AIR;

/** J/(mol·K) */
export const R = 8.314;
export const KELVIN = 273.15;
/** kg/mol del agua. */
export const WATER_MOLAR = 0.018;

/**
 * Pa a los que hierve el agua a esos °C (Antoine). Por encima de 100 °C se usan otros coeficientes;
 * los dos dan lo mismo ahí.
 */
export function saturation(celsius: number): number {
  const [a, b, c] = celsius <= 100 ? [8.07131, 1730.63, 233.426] : [8.14019, 1810.94, 244.485];
  return 10 ** (a - b / (c + celsius)) * 133.322;
}

/** °C a los que hierve el agua con esos Pa. Por debajo de 611 Pa ya no es líquida: se queda en 0. */
export function boilingPoint(pascals: number): number {
  const mercury = Math.max(pascals, 611) / 133.322;
  const at = (a: number, b: number, c: number) => b / (a - Math.log10(mercury)) - c;
  const low = at(8.07131, 1730.63, 233.426);
  return Math.max(0, low <= 100 ? low : at(8.14019, 1810.94, 244.485));
}
