import type { ParamSpec } from './types';

/** Parámetro de longitud, en metros. */
export const length = (
  key: string,
  label: string,
  value: number,
  axes: ParamSpec['axes'],
  isRadius = false,
): ParamSpec => ({ key, label, unit: 'm', default: value, min: 0.005, max: 20, axes, isRadius });

/** Valor válido más cercano. */
export function clampParam({ min, max, integer }: ParamSpec, value: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  return integer ? Math.round(clamped) : clamped;
}
