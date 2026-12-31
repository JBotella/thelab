import { isAngle, symbolOf, type Quantity } from './units';
import type { AngleMode, Outcome } from './evaluate';

const RAISED = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const superscript = (n: number) =>
  String(n)
    .replace('-', '⁻')
    .replace(/\d/g, (digit) => RAISED[Number(digit)]!);

/** Con coma, y los miles separados con un espacio: un punto se leería como decimal. */
export function formatNumber(value: number, digits = 10): string {
  // 0,1 + 0,2 es 0,3: lo que sobra es del ordenador.
  const clean = Number(value.toPrecision(Math.min(digits, 13)));
  if (clean === 0) return '0';
  const size = Math.abs(clean);
  if (size >= 1e9 || size < 1e-4) {
    const [mantissa, exponent] = clean.toExponential().split('e') as [string, string];
    const power = `10${superscript(Number(exponent))}`;
    return `${mantissa.replace('.', ',').replace('-', '−')}·${power}`;
  }
  const [whole, decimals] = String(size).split('.') as [string, string?];
  const spaced = whole.length > 4 ? whole.replace(/\B(?=(\d{3})+$)/g, '\u202f') : whole;
  return `${clean < 0 ? '−' : ''}${spaced}${decimals ? `,${decimals}` : ''}`;
}

export function formatQuantity(quantity: Quantity, mode: AngleMode): string {
  if (isAngle(quantity) && mode === 'deg')
    return `${formatNumber((quantity.value * 180) / Math.PI)}°`;
  const symbol = symbolOf(quantity.dims);
  return symbol ? `${formatNumber(quantity.value)} ${symbol}` : formatNumber(quantity.value);
}

export const formatOutcome = ({ quantity, asked }: Outcome, mode: AngleMode) =>
  asked ? `${formatNumber(asked.value)} ${asked.symbol}` : formatQuantity(quantity, mode);
