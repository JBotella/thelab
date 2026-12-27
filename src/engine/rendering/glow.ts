import type { Vec3 } from '@/core/math';

/** °C a los que algo empieza a verse rojo a oscuras: punto de Draper. */
const DRAPER = 525;
/** Color de lo que está muy caliente, del rojo oscuro al blanco. */
const STEPS: readonly (readonly [celsius: number, color: Vec3])[] = [
  [DRAPER, [0.6, 0.01, 0]],
  [800, [1, 0.04, 0]],
  [1000, [1, 0.16, 0.01]],
  [1200, [1, 0.34, 0.03]],
  [1500, [1, 0.6, 0.14]],
];

/** Luz que da de por sí algo a esa temperatura; null si no se ve. */
export function glowAt(
  celsius: number,
): { readonly color: Vec3; readonly strength: number } | null {
  if (celsius <= DRAPER) return null;
  const next = STEPS.findIndex(([limit]) => limit >= celsius);
  const strength = Math.min(1.5, (celsius - DRAPER) / 250);
  if (next <= 0) return { color: STEPS.at(-1)![1], strength };
  const [[low, from], [high, to]] = [STEPS[next - 1]!, STEPS[next]!];
  const t = (celsius - low) / (high - low);
  const mix = (i: 0 | 1 | 2) => from[i] + (to[i] - from[i]) * t;
  return { color: [mix(0), mix(1), mix(2)], strength };
}
