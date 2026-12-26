import { boundsOf, type Bounds } from '@/core/geometry';
import {
  dampFactor,
  distance,
  dot,
  invert,
  rotate,
  toLocal,
  type Transform,
  type Vec3,
} from '@/core/math';
import { getEntityShapes, getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { getMaterial, type Burning } from '@/materials/catalog';
import { colorOf } from '@/systems/optics/light';
import type { LightPath } from './beams';

/** m de radio de la mancha para la que se da la resistencia térmica de cada material. */
const SPOT = 0.002;
/** Goma de un globo: °C a los que cede, lo que sube por vatio, y s que tarda. */
const RUBBER: Burning = { ignition: 120, absorbs: 1, resistance: 1500, inertia: 0.15, rate: 1 };
/** m que se tiene que mover un rayo para dar en algo frío. */
const COOL_SPOT = 0.004;
/** Parte de la temperatura a la que arde con la que ya se queda la marca negra. */
const CHARS = 0.6;
/** m entre dos marcas, y las que se guardan de cada pieza. */
const MARK_GAP = 0.006;
const MAX_MARKS = 160;
/** s que tarda en quemarse algo muy fino, y muy grueso. */
const BRIEFEST = 2.5;
const LONGEST = 90;
/** m a los que una llama prende lo de al lado, y s que tarda. */
const NEAR = 0.05;
const CATCHES = 2;
/** s entre dos miradas a lo que hay alrededor del fuego. */
const SPREAD_EVERY = 0.25;

/** Marca de quemado, en el sistema de su pieza. */
export interface Mark {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly radius: number;
}

export interface BurnReading {
  /** De 0 a 1, lo que se ha consumido. */
  readonly burnt: number;
  readonly burning: boolean;
  readonly marks: readonly Mark[];
}

interface Burn {
  /** °C por encima del laboratorio donde da el rayo. */
  heat: number;
  /** Donde daba en el paso anterior, en la pieza. */
  spot: Vec3 | null;
  /** s que lleva al lado de una llama. */
  exposure: number;
  burning: boolean;
  burnt: number;
  readonly marks: Mark[];
}

/** Lo que el fuego necesita saber de la partida. */
export interface FireScene {
  readonly entities: readonly EntityRecord[];
  readonly beams: readonly LightPath[];
  /** °C */
  readonly ambient: number;
  readonly hasAir: boolean;
  readonly poseOf: (entity: EntityRecord) => Transform;
  /** Funciona ahora: solo así puede quemarse. */
  readonly isActive: (id: EntityId) => boolean;
  readonly isGone: (id: EntityId) => boolean;
  /** Se quemaría, pero aún no se está usando. */
  readonly wake: (id: EntityId) => void;
  readonly pop: (id: EntityId, lit: boolean) => void;
  readonly consume: (id: EntityId) => void;
}

/** Cómo se quema una pieza; null si no arde. Una máquina no, aunque sea de madera. */
export function burningOf({ type, params, materialId }: EntityRecord): Burning | null {
  const part = getPart(type);
  if (part.balloon) return RUBBER;
  const isMachine =
    part.vehicle ??
    part.engine ??
    part.drive ??
    part.rocket ??
    part.electrical ??
    part.trolley ??
    part.servo ??
    part.hydraulic?.(params);
  return isMachine ? null : (getMaterial(materialId).burns ?? null);
}

/** Parte de la luz que se queda. Un globo devuelve la de su color: por eso uno rojo aguanta más el rojo. */
export function absorption({ type, params, materialId }: EntityRecord, wavelength: number): number {
  const balloon = getPart(type).balloon?.(params);
  if (!balloon) return getMaterial(materialId).burns?.absorbs ?? 0;
  const light = colorOf(wavelength);
  const total = light.reduce((sum, n) => sum + n, 0);
  return 1 - 0.85 * (dot(light, balloon.color) / Math.max(total, 1e-6));
}

/** °C que acaba subiendo lo que recibe un rayo: más, cuanto más concentrado llega. */
export function heatingOf(entity: EntityRecord, path: LightPath): number {
  const burning = burningOf(entity);
  if (!burning) return 0;
  const watts = path.power * absorption(entity, path.wavelength);
  return (watts * burning.resistance * SPOT) / path.spot;
}

/** m de su lado más fino. */
function thickness(entity: EntityRecord): number {
  const { min, max } = boundsOf(getEntityShapes(entity));
  return Math.min(...max.map((n, i) => n - min[i]!));
}

const burnTime = (entity: EntityRecord, { rate }: Burning) =>
  Math.min(LONGEST, Math.max(BRIEFEST, thickness(entity) / rate));

const isNear = (a: Bounds, b: Bounds) =>
  a.min.every((n, i) => n - NEAR < b.max[i]! && b.min[i]! - NEAR < a.max[i]!);

/** Lo que calientan los láseres, lo que arde y lo que prende a su lado. */
export class Fire {
  private readonly burns = new Map<EntityId, Burn>();
  private wait = 0;

  readingOf(id: EntityId): BurnReading | null {
    return this.burns.get(id) ?? null;
  }

  /** La pieza vuelve a ser la que se construyó. */
  forget(id: EntityId): void {
    this.burns.delete(id);
  }

  ignite(id: EntityId): void {
    this.burnOf(id).burning = true;
  }

  private burnOf(id: EntityId): Burn {
    let burn = this.burns.get(id);
    if (!burn) {
      burn = { heat: 0, spot: null, exposure: 0, burning: false, burnt: 0, marks: [] };
      this.burns.set(id, burn);
    }
    return burn;
  }

  step(dt: number, scene: FireScene): void {
    const hot = this.aim(scene);
    if (hot.size === 0 && this.burns.size === 0) return;
    const byId = new Map(scene.entities.map((entity) => [entity.id, entity]));
    for (const id of hot.keys()) this.burnOf(id);
    for (const [id, burn] of this.burns) {
      const entity = byId.get(id);
      if (!entity || !scene.isActive(id)) {
        this.burns.delete(id);
        continue;
      }
      if (scene.isGone(id)) continue;
      this.warm(dt, entity, burn, hot.get(id) ?? [], scene);
      if (!scene.hasAir) burn.burning = false;
      if (!burn.burning) continue;
      if (getPart(entity.type).balloon) {
        scene.pop(id, true);
        continue;
      }
      burn.burnt += dt / burnTime(entity, burningOf(entity)!);
      if (burn.burnt >= 1) scene.consume(id);
    }
    this.wait += dt;
    if (this.wait < SPREAD_EVERY) return;
    this.spread(this.wait, scene);
    this.wait = 0;
  }

  /** Los rayos que dan en algo que pueden calentar. */
  private aim(scene: FireScene): Map<EntityId, LightPath[]> {
    const hot = new Map<EntityId, LightPath[]>();
    const paths = scene.beams.filter(({ power, end }) => power > 0 && end !== null);
    if (paths.length === 0) return hot;
    const byId = new Map(scene.entities.map((entity) => [entity.id, entity]));
    for (const path of paths) {
      const entity = byId.get(path.end!);
      const burning = entity && burningOf(entity);
      if (!burning) continue;
      hot.set(entity.id, [...(hot.get(entity.id) ?? []), path]);
    }
    for (const [id, own] of hot) {
      if (scene.isActive(id)) continue;
      hot.delete(id);
      const entity = byId.get(id)!;
      const heat = own.reduce((sum, path) => sum + heatingOf(entity, path), 0);
      if (scene.ambient + heat > burningOf(entity)!.ignition * CHARS) scene.wake(id);
    }
    return hot;
  }

  private warm(
    dt: number,
    entity: EntityRecord,
    burn: Burn,
    paths: readonly LightPath[],
    { poseOf, ambient, hasAir, pop }: FireScene,
  ): void {
    const { ignition, inertia } = burningOf(entity)!;
    const pose = poseOf(entity);
    const first = paths[0];
    if (first) {
      const spot = toLocal(pose, first.points.at(-1)!);
      // Lo que se mueve no se calienta: el rayo encuentra siempre un sitio frío.
      if (burn.spot) burn.heat *= Math.exp(-distance(spot, burn.spot) / COOL_SPOT);
      burn.spot = spot;
    }
    const goal = paths.reduce((sum, path) => sum + heatingOf(entity, path), 0);
    burn.heat += (goal - burn.heat) * dampFactor(1 / inertia, dt);
    const celsius = ambient + burn.heat;
    if (getPart(entity.type).balloon) {
      if (celsius > ignition) pop(entity.id, true);
      return;
    }
    if (first?.normal && celsius > ignition * CHARS) {
      const at = burn.spot!;
      const last = burn.marks.at(-1);
      if (!last || distance(last.at, at) > MARK_GAP) {
        const normal = rotate(invert(pose.rotation), first.normal);
        burn.marks.push({ at, normal, radius: Math.min(0.03, 0.004 + first.spot) });
        if (burn.marks.length > MAX_MARKS) burn.marks.shift();
      }
    }
    if (celsius > ignition && hasAir) burn.burning = true;
  }

  /** Una llama prende lo que casi toca, y revienta los globos. */
  private spread(elapsed: number, scene: FireScene): void {
    const { poseOf, isGone, isActive, wake, entities } = scene;
    const lit = entities.filter(({ id }) => this.burns.get(id)?.burning && !isGone(id));
    if (lit.length === 0) return;
    const boxOf = (entity: EntityRecord) => boundsOf(getEntityShapes(entity), poseOf(entity));
    const flames = lit.map(boxOf);
    for (const entity of entities) {
      const { id } = entity;
      if (isGone(id) || this.burns.get(id)?.burning || !burningOf(entity)) continue;
      const box = boxOf(entity);
      const isExposed = flames.some((flame) => isNear(flame, box));
      const known = this.burns.get(id);
      if (!isExposed) {
        if (known) known.exposure = 0;
        continue;
      }
      if (!isActive(id)) {
        wake(id);
        continue;
      }
      const burn = this.burnOf(id);
      burn.exposure += elapsed;
      if (burn.exposure > CATCHES || getPart(entity.type).balloon) burn.burning = true;
    }
  }
}
