/**
 * Exponentes de m, kg, s, A, K, mol y cd, y dos que cuentan como 1: radianes y vueltas. Sirven para
 * no confundir rpm con hercios.
 */
export type Dims = readonly number[];
const [RAD, TURN] = [7, 8] as const;
const SIZE = 9;
const BASE_SYMBOLS = ['m', 'kg', 's', 'A', 'K', 'mol', 'cd'];
/** «kg·m/s», y no «m·kg/s». */
const SPOKEN = [1, 0, 2, 3, 4, 5, 6];

export interface Quantity {
  /** En unidades del SI. */
  readonly value: number;
  readonly dims: Dims;
  /** Escrito como un número con su unidad, sin operar: ahí un hercio es una vuelta por segundo. */
  readonly isPlain?: boolean;
}

export interface Unit extends Quantity {
  /** Lo que se suma al pasar al SI: solo en °C y °F. */
  readonly offset?: number;
}

export class CalcError extends Error {}

export const NONE: Dims = new Array<number>(SIZE).fill(0);
const dims = (parts: Readonly<Record<number, number>>): Dims => NONE.map((_, i) => parts[i] ?? 0);
export const scalar = (value: number): Quantity => ({ value, dims: NONE });

export const times = (a: Quantity, b: Quantity, sign: 1 | -1 = 1): Quantity => ({
  value: sign === 1 ? a.value * b.value : a.value / b.value,
  dims: a.dims.map((n, i) => n + sign * b.dims[i]!),
});
export const power = (a: Quantity, n: number): Quantity => ({
  value: a.value ** n,
  dims: a.dims.map((d) => (d === 0 ? 0 : Math.round(d * n * 1e6) / 1e6)),
});
/** Sin contar radianes ni vueltas. */
export const alike = (a: Dims, b: Dims) =>
  a.every((n, i) => i >= RAD || Math.abs(n - b[i]!) < 1e-6);
export const isNumber = ({ dims: own }: Quantity) => alike(own, NONE);
/** Lo que queda al dividir entre radianes: casi siempre, un paréntesis que falta. */
export const isPerAngle = (one: Quantity) => isNumber(one) && one.dims[RAD]! < 0;
export const isAngle = (one: Quantity) => isNumber(one) && one.dims[RAD] === 1;

const LENGTH = dims({ 0: 1 });
const MASS = dims({ 1: 1 });
const TIME = dims({ 2: 1 });
const PRESSURE = dims({ 0: -1, 1: 1, 2: -2 });
const ENERGY = dims({ 0: 2, 1: 1, 2: -2 });
const POWER = dims({ 0: 2, 1: 1, 2: -3 });
const FORCE = dims({ 0: 1, 1: 1, 2: -2 });
const VOLUME = dims({ 0: 3 });
const ANGLE = dims({ [RAD]: 1 });
const KELVIN = dims({ 4: 1 });
const FIELD = dims({ 1: 1, 2: -2, 3: -1 });

type Row = readonly [symbols: string, value: number, dims: Dims, offset?: number];
/** Las que admiten prefijo: km, mA, kPa… */
const PREFIXED: readonly Row[] = [
  ['m', 1, LENGTH],
  ['g', 1e-3, MASS],
  ['s', 1, TIME],
  ['A', 1, dims({ 3: 1 })],
  ['K', 1, KELVIN],
  ['mol', 1, dims({ 5: 1 })],
  ['cd', 1, dims({ 6: 1 })],
  ['N', 1, FORCE],
  ['J', 1, ENERGY],
  ['W', 1, POWER],
  ['Pa', 1, PRESSURE],
  ['Hz', 1, dims({ 2: -1, [TURN]: 1 })],
  ['C', 1, dims({ 2: 1, 3: 1 })],
  ['V', 1, dims({ 0: 2, 1: 1, 2: -3, 3: -1 })],
  ['Ω ohm', 1, dims({ 0: 2, 1: 1, 2: -3, 3: -2 })],
  ['S', 1, dims({ 0: -2, 1: -1, 2: 3, 3: 2 })],
  ['F', 1, dims({ 0: -2, 1: -1, 2: 4, 3: 2 })],
  ['H', 1, dims({ 0: 2, 1: 1, 2: -2, 3: -2 })],
  ['T', 1, FIELD],
  ['Wb', 1, dims({ 0: 2, 1: 1, 2: -2, 3: -1 })],
  ['L l', 1e-3, VOLUME],
  ['bar', 1e5, PRESSURE],
  ['eV', 1.602176634e-19, ENERGY],
  ['cal', 4.184, ENERGY],
  ['Wh', 3600, ENERGY],
  ['Ah', 3600, dims({ 2: 1, 3: 1 })],
  ['tTNT', 4.184e9, ENERGY],
  ['pc', 3.08567758149137e16, LENGTH],
];
const PLAIN: readonly Row[] = [
  ['Å', 1e-10, LENGTH],
  ['in pulgada pulgadas', 0.0254, LENGTH],
  ['ft pie pies', 0.3048, LENGTH],
  ['yd yarda yardas', 0.9144, LENGTH],
  ['mi milla millas', 1609.344, LENGTH],
  ['nmi', 1852, LENGTH],
  ['ua', 149597870700, LENGTH],
  ['al', 9.4607304725808e15, LENGTH],
  ['ha', 1e4, dims({ 0: 2 })],
  ['cc', 1e-6, VOLUME],
  ['gal', 3.785411784e-3, VOLUME],
  ['t', 1000, MASS],
  ['u', 1.6605390666e-27, MASS],
  ['lb libra libras', 0.45359237, MASS],
  ['oz onza onzas', 0.028349523125, MASS],
  ['min', 60, TIME],
  ['h', 3600, TIME],
  ['día días d', 86400, TIME],
  ['semana semanas', 604800, TIME],
  ['año años', 31557600, TIME],
  ['kn nudo nudos', 1852 / 3600, dims({ 0: 1, 2: -1 })],
  ['mph', 0.44704, dims({ 0: 1, 2: -1 })],
  ['kgf kp', 9.80665, FORCE],
  ['lbf', 4.4482216152605, FORCE],
  ['atm', 101325, PRESSURE],
  ['mmHg', 133.322387415, PRESSURE],
  ['psi', 6894.757293168, PRESSURE],
  ['BTU', 1055.05585262, ENERGY],
  ['CV', 735.49875, POWER],
  ['hp', 745.6998715822702, POWER],
  ['gauss', 1e-4, FIELD],
  ['rad', 1, ANGLE],
  ['mrad', 1e-3, ANGLE],
  ['° grado grados', Math.PI / 180, ANGLE],
  ['vuelta vueltas', 2 * Math.PI, ANGLE],
  ['rpm', (2 * Math.PI) / 60, dims({ 2: -1, [RAD]: 1 })],
  ['°C ºC', 1, KELVIN, 273.15],
  ['°F ºF', 5 / 9, KELVIN, 459.67 * (5 / 9)],
];
const PREFIXES: Readonly<Record<string, number>> = {
  ...{ f: 1e-15, p: 1e-12, n: 1e-9, µ: 1e-6, μ: 1e-6, u: 1e-6, m: 1e-3, c: 1e-2, d: 0.1 },
  ...{ da: 10, h: 100, k: 1e3, M: 1e6, G: 1e9, T: 1e12, P: 1e15 },
};

const UNITS = new Map<string, Unit>();
const add = ([symbols, value, own, offset]: Row, prefix = '', factor = 1) => {
  for (const symbol of symbols.split(' '))
    if (!UNITS.has(prefix + symbol))
      UNITS.set(prefix + symbol, {
        value: value * factor,
        dims: own,
        ...(offset !== undefined && { offset }),
      });
};
// Primero las que ya tienen nombre: «min» son minutos, y no milipulgadas.
for (const row of [...PLAIN, ...PREFIXED]) add(row);
for (const [prefix, factor] of Object.entries(PREFIXES))
  for (const row of PREFIXED) add(row, prefix, factor);

export const findUnit = (symbol: string): Unit | undefined => UNITS.get(symbol);

/** Las que se prefieren para enseñar un resultado, de la más sencilla a la más rara. */
const NAMED = ['N', 'J', 'W', 'Pa', 'V', 'Ω', 'C', 'F', 'H', 'T', 'Wb'];
const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const raised = (n: number) =>
  n === 1
    ? ''
    : Number.isInteger(n)
      ? String(n)
          .replace(/\d/g, (digit) => SUPERSCRIPT[Number(digit)]!)
          .replace('-', '⁻')
      : `^(${String(n).replace('.', ',')})`;

/** La unidad del SI de unas dimensiones: «N», o «kg·m²/s» si no tiene nombre propio. */
export function symbolOf(own: Dims): string {
  if (own.every((n) => n === 0)) return '';
  if (own[TURN] === 1 && own[2] === -1 && own.every((n, i) => i === TURN || i === 2 || n === 0))
    return 'Hz';
  const named = NAMED.find((name) => alike(UNITS.get(name)!.dims, own));
  if (named) return named;
  // Los radianes solo se dicen cuando están solos o por segundo.
  const shown = SPOKEN.map((i) => ({ n: own[i]!, symbol: BASE_SYMBOLS[i]! }));
  const isTurning = own[RAD] === 1 && shown.every(({ n }, i) => n === 0 || (i === 2 && n < 0));
  if (isTurning) shown.push({ n: 1, symbol: 'rad' });
  const over = shown.filter(({ n }) => n > 0).map(({ n, symbol }) => symbol + raised(n));
  const under = shown.filter(({ n }) => n < 0);
  const below = under.map(({ n, symbol }) => symbol + raised(-n)).join('·');
  if (!below) return over.join('·');
  return `${over.join('·') || '1'}/${under.length > 1 ? `(${below})` : below}`;
}

/** Lo que vale una cantidad en otra unidad. */
export function convert(from: Quantity, to: Unit): number {
  if (!alike(from.dims, to.dims))
    throw new CalcError(
      `No se puede pasar de ${symbolOf(from.dims) || 'un número'} a ${symbolOf(to.dims) || 'un número'}: son magnitudes distintas.`,
    );
  const [angle, turns] = [from.dims[RAD]!, from.dims[TURN]!];
  let { value } = from;
  if (angle !== 0 && to.dims[TURN] === angle) value /= (2 * Math.PI) ** angle;
  else if (turns !== 0 && to.dims[RAD] === turns) {
    if (!from.isPlain)
      throw new CalcError(
        'Un hercio ya es una vuelta por segundo: convierte la frecuencia sola, como «50 Hz en rad/s», o usa 1/s en la cuenta.',
      );
    value *= (2 * Math.PI) ** turns;
  }
  return (value - (to.offset ?? 0)) / to.value;
}
