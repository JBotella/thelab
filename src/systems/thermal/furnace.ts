import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { getPart } from '@/entities/registry';
import type { ChemicalModel, EntityRecord } from '@/entities/types';

export type FurnaceModel = Extract<ChemicalModel, { kind: 'furnace' }>;
export type TorchModel = Extract<ChemicalModel, { kind: 'torch' }>;

export function torchOf({
  type,
  params,
}: Pick<EntityRecord, 'type' | 'params'>): TorchModel | null {
  const model = getPart(type).chemical?.(params);
  return model?.kind === 'torch' ? model : null;
}
export const isTorch = (entity: Pick<EntityRecord, 'type' | 'params'>) => torchOf(entity) !== null;

export const STEFAN = 5.67e-8;
export const KELVIN = 273.15;
/** W/(m²·K) que se escapan por la fibra de las paredes, y J/(m²·K) de lo que se calienta de ella. */
const WALLS = 1.2;
const LINING = 800;
/** Lo que absorbe un metal en un horno: se cubre de óxido y deja de brillar. */
const OXIDIZED = 0.7;
/** W/(m²·K) del aire caliente que se mueve dentro. */
const HOT_AIR = 12;
/** Parte del calor de una llama que se queda en lo que calienta. */
const EFFICIENCY = 0.5;

const sidesOf = ({ min, max }: Bounds) => max.map((n, i) => n - min[i]!) as unknown as Vec3;

const liningArea = ({ chamber }: FurnaceModel) => {
  const [w, h, d] = sidesOf(chamber);
  return 2 * (w * h + h * d + w * d);
};

/** W/(m²·K) de lo que irradia una cara a otra. */
export const radiated = (emissivity: number, a: number, b: number): number => {
  const [hot, cold] = [a + KELVIN, b + KELVIN];
  return emissivity * STEFAN * (hot ** 2 + cold ** 2) * (hot + cold);
};

/** J/K de la cámara: la fibra casi no guarda calor, y por eso el horno sube deprisa. */
export const chamberCapacity = (model: FurnaceModel): number => liningArea(model) * LINING;

/** W/K que pierde. Por la boca abierta sale luz y calor como de un cuerpo negro. */
export function chamberLeak(
  model: FurnaceModel,
  celsius: number,
  ambient: number,
  isOpen: boolean,
): number {
  const [w, h] = sidesOf(model.chamber);
  const mouth = isOpen ? w * h * (radiated(1, celsius, ambient) + HOT_AIR) : 0;
  return liningArea(model) * WALLS + mouth;
}

/** W/(m²·K) entre la cámara y la cara de lo que tiene dentro. */
export const chamberFilm = (chamber: number, piece: number, emissivity: number): number =>
  radiated(Math.max(emissivity, OXIDIZED), chamber, piece) + HOT_AIR;

/** El punto, en el sistema del horno, está dentro de su cámara. */
export const isInChamber = ({ chamber: { min, max } }: FurnaceModel, point: Vec3, margin = 0) =>
  point.every((n, i) => n > min[i]! - margin && n < max[i]! + margin);

/**
 * W/K que una llama le da a algo que está a `away` m de la boquilla. `size`: sus medidas; de lo que
 * es más pequeño que la llama, parte pasa de largo.
 */
export function flameConductance(model: TorchModel, away: number, size: Vec3, ambient: number) {
  const [a, b] = [...size].sort((x, y) => x - y) as unknown as Vec3;
  const caught = Math.min(1, (a * b) / (Math.PI * model.radius ** 2));
  const left = 1 - 0.7 * Math.min(1, away / model.reach) ** 2;
  return ((model.power * EFFICIENCY) / (model.celsius - ambient)) * caught * left;
}
