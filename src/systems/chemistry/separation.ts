import type { Salt } from '@/entities/separation/data';
import { saturation } from '@/systems/gases/pressure';

/** C/mol: la carga de un mol de electrones. */
export const FARADAY = 96_485;

/** Pa a los que hierve el etanol puro a esos °C (Antoine). */
const ethanolPressure = (celsius: number) =>
  10 ** (8.20417 - 1642.89 / (230.3 + celsius)) * 133.322;

/** Cuánto más de lo ideal empujan el etanol y el agua cuando están mezclados (Van Laar). */
function activity(x: number): readonly [ethanol: number, water: number] {
  const [a, b] = [1.6798, 0.9227];
  const [first, second] = [a * x, b * (1 - x)];
  const all = first + second;
  return [Math.exp(a * (second / all) ** 2), Math.exp(b * (first / all) ** 2)];
}

/** Dónde hierve una mezcla con esa parte de moles de etanol, y la que lleva su vapor. */
export function boilMixture(x: number, pascals: number): { celsius: number; vapour: number } {
  const [ethanol, water] = activity(x);
  let [low, high] = [0, 130];
  const push = (t: number) => x * ethanol * ethanolPressure(t);
  for (let i = 0; i < 30; i++) {
    const middle = (low + high) / 2;
    const total = push(middle) + (1 - x) * water * saturation(middle);
    if (total < pascals) low = middle;
    else high = middle;
  }
  const celsius = (low + high) / 2;
  return { celsius, vapour: Math.min(1, push(celsius) / pascals) };
}

/** mL que ocupan tantos moles, sin contar lo poco que encogen al mezclarse. */
export const ethanolVolume = (moles: number) => (moles * 46.07) / 0.789;
export const waterVolume = (moles: number) => moles * 18.02;

/** g que admiten 100 g de agua a esos °C. */
export function soluble({ solubility }: Salt, celsius: number): number {
  const at = Math.min(Math.max(celsius / 20, 0), solubility.length - 1.001);
  const i = Math.floor(at);
  return solubility[i]! + (solubility[i + 1]! - solubility[i]!) * (at - i);
}
