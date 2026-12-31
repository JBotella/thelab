import { createId } from '@/core/id';
import { IDENTITY, ZERO, type Transform } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { astronomy } from './astronomy';
import { automation } from './automation';
import { electricity } from './electricity';
import { electronics } from './electronics';
import { chemistry } from './chemistry';
import { fluids } from './fluids';
import { measure } from './measure';
import { gases } from './gases';
import { waves } from './waves';
import { separation } from './separation';
import { ground } from './ground';
import { biology } from './biology';
import { quantum } from './quantum';
import { ballistics } from './ballistics';
import { magnetism } from './magnetism';
import { mechanics } from './mechanics';
import { planeParts } from './mechanics/plane';
import { sledParts } from './mechanics/sled';
import { drones } from './mechanics/drone';
import { optics } from './optics';
import { primitives } from './primitives';
import type { EntityRecord, Mount, PartDefinition, PartParams } from './types';

const parts = new Map<string, PartDefinition>();

export function registerParts(definitions: readonly PartDefinition[]): void {
  for (const definition of definitions) {
    if (parts.has(definition.type)) throw new Error(`Componente duplicado: "${definition.type}"`);
    parts.set(definition.type, definition);
  }
}

export const hasPart = (type: string) => parts.has(type);
export const listParts = (): PartDefinition[] => [...parts.values()];

export function getPart(type: string): PartDefinition {
  const part = parts.get(type);
  if (!part) throw new Error(`Componente desconocido: "${type}"`);
  return part;
}

/** Cómo se une esta pieza al colocarla sobre algo. */
export function mountOf({
  type,
  params,
}: Pick<EntityRecord, 'type' | 'params'>): Mount | undefined {
  const { mount } = getPart(type);
  return typeof mount === 'function' ? mount(params) : mount;
}

/** m que tiene que sobresalir un mando para que esté en la cara de delante. */
const IN_FRONT = 0.02;

/** Si se mira por delante, que es su +Z: ahí tiene la pantalla, la mirilla o el mando. */
export function hasFront({ type, params }: Pick<EntityRecord, 'type' | 'params'>): boolean {
  const { panel, meter, screen, fuel, handle } = getPart(type);
  if (panel ?? meter ?? screen) return true;
  return fuel?.(params).gauge.yaw === 0 || (handle?.(params).pivot[2] ?? 0) > IN_FRONT;
}

export const repairLabel = (type: string) => getPart(type).failure?.repair ?? 'Reparar';

export function getEntityShapes(entity: EntityRecord): readonly PlacedShape[] {
  return getPart(entity.type).shapes(entity.params);
}

export interface EntityOptions {
  name?: string;
  transform?: Partial<Transform>;
  params?: PartParams;
  materialId?: EntityRecord['materialId'];
  anchored?: boolean;
}

export function createEntity(type: string, options: EntityOptions = {}): EntityRecord {
  const part = getPart(type);
  const defaults = Object.fromEntries(part.params.map((spec) => [spec.key, spec.default]));
  return {
    id: createId(),
    type,
    name: options.name ?? part.name,
    transform: { position: ZERO, rotation: IDENTITY, ...options.transform },
    params: { ...defaults, ...options.params },
    materialId: options.materialId ?? part.defaultMaterial,
    // La mesa de órbitas viene atornillada: al tropezar con ella no se va con el sistema encima.
    anchored: options.anchored ?? getPart(type).orrery !== undefined,
  };
}

registerParts(primitives);
registerParts(mechanics);
registerParts(planeParts);
registerParts(sledParts);
registerParts(drones);
registerParts(electricity);
registerParts(electronics);
registerParts(automation);
registerParts(optics);
registerParts(fluids);
registerParts(chemistry);
registerParts(astronomy);
registerParts(measure);
registerParts(magnetism);
registerParts(gases);
registerParts(ballistics);
registerParts(quantum);
registerParts(biology);
registerParts(ground);
registerParts(separation);
registerParts(waves);

/** Tiene un eje que gira por su propia fuerza. */
/** Lo que puede dar un enchufe, o null si no lo es. */
export function supplyOf({
  type,
  params,
}: Pick<EntityRecord, 'type' | 'params'>): { voltage: number; limit: number } | null {
  const model = getPart(type).electrical?.(params).model;
  if (model?.kind !== 'supply' || model.voltage === null) return null;
  return { voltage: model.voltage, limit: model.limit };
}

export const isMotor = ({ type }: Pick<EntityRecord, 'type'>): boolean => {
  const { drive, engine } = getPart(type);
  return drive !== undefined || engine !== undefined;
};
