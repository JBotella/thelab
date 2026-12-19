import { clamp } from '@/core/math';
import type { Mixture } from './Mixture';

/** De 0 a 1, en sRGB. */
export type Rgb = readonly [number, number, number];

const rgb = (hex: number): Rgb => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const blend = (a: Rgb, b: Rgb, amount: number): Rgb => [
  a[0] + (b[0] - a[0]) * amount,
  a[1] + (b[1] - a[1]) * amount,
  a[2] + (b[2] - a[2]) * amount,
];

const CLEAR = rgb(0xc4dfe8);
const COPPER = rgb(0x1c6fd6);
const PRECIPITATE = rgb(0x7dbde4);
const PINK = rgb(0xe0409a);
/** Papel indicador universal: pH y color. */
const UNIVERSAL: readonly (readonly [number, Rgb])[] = [
  [1, rgb(0xd92b2b)],
  [3, rgb(0xee6c20)],
  [5, rgb(0xf0cf2c)],
  [7, rgb(0x3fa34d)],
  [9, rgb(0x2683b8)],
  [11, rgb(0x3b3fa8)],
  [13, rgb(0x6b2a9c)],
];

function universal(ph: number): Rgb {
  const next = UNIVERSAL.findIndex(([at]) => at >= ph);
  if (next === 0) return UNIVERSAL[0]![1];
  if (next < 0) return UNIVERSAL.at(-1)![1];
  const [[low, from], [high, to]] = [UNIVERSAL[next - 1]!, UNIVERSAL[next]!];
  return blend(from, to, (ph - low) / (high - low));
}

/** Color con el que se ve una mezcla. */
export function colorOf({ equilibrium, indicators }: Mixture): Rgb {
  const { ph, copper, solid } = equilibrium;
  const [, forAll = 0, phenolphthalein = 0] = indicators;
  let color = blend(CLEAR, COPPER, 1 - Math.exp(-6 * copper));
  color = blend(color, universal(ph), clamp(forAll * 3, 0, 0.92));
  const turned = clamp((ph - 8.2) / 1.8, 0, 1);
  color = blend(color, PINK, turned * clamp(phenolphthalein * 3, 0, 0.92));
  return blend(color, PRECIPITATE, 0.9 * (1 - Math.exp(-40 * solid)));
}
