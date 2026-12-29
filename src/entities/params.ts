import type { ParamSpec } from './types';

/** Parámetro de longitud, en metros. */
export const length = (
  key: string,
  label: string,
  value: number,
  axes: ParamSpec['axes'],
  isRadius = false,
): ParamSpec => ({ key, label, unit: 'm', default: value, min: 0.005, max: 20, axes, isRadius });

/** Parámetro que no es una medida: el gizmo de escala no lo cambia. */
export const quantity = (
  key: string,
  label: string,
  unit: string,
  value: number,
  [min, max]: readonly [number, number],
): ParamSpec => ({ key, label, unit, default: value, min, max, axes: [], isRadius: false });

/** Parámetro que se elige de una lista. */
export const choice = (key: string, label: string, options: readonly string[]): ParamSpec => ({
  ...quantity(key, label, '', 0, [0, options.length - 1]),
  integer: true,
  options,
});

/** Valor válido más cercano. */
/** Dentro de lo que admite la pieza. El máximo elegido en la configuración solo limita el inspector. */
export function clampParam({ min, max, ceiling = max, integer }: ParamSpec, value: number): number {
  const clamped = Math.min(ceiling, Math.max(min, value));
  return integer ? Math.round(clamped) : clamped;
}
