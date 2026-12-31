import { boundsOf, type Bounds } from '@/core/geometry';
import { distance, invert, rotate, toLocal, type Transform, type Vec3 } from '@/core/math';
import { getEntityShapes, getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { getMaterial, type Burning } from '@/materials/catalog';
import { enduranceOf } from '@/systems/thermal/endurance';
import { thermalOf } from '@/materials/thermal';
import type { LightPath } from './beams';
import type { Heat } from './Heat';

/** Goma de un globo: °C a los que cede. */
const RUBBER: Burning = { ignition: 120, absorbs: 1, resistance: 1500, inertia: 0.15, rate: 1 };
/** °C a los que prende la gasolina sin una llama. */
const PETROL = 280;
/** °C a los que arde un aparato eléctrico: el plástico de su caja y de sus cables. */
const CASING = 300;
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
export const CATCHES = 2;
/** s que aguanta el depósito de un motor: lo protege su chapa. */
const SHIELDED = 6;
/** s de extintor que hacen falta, y los que tarda la gasolina en salir ardiendo si se le echa agua. */
const SMOTHERS = 1;
const FLARES = 0.4;
/** s que se pierden por cada uno en que no se le echa nada. */
export const RECOVERS = 0.3;
/** Parte quemada con la que ya hay brasas, y s que tardan en prender otra vez si no se enfrían. */
const CHARRED = 0.12;
const REKINDLES = 6;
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
  /** s que lleva al lado de una llama. */
  exposure: number;
  /** s que lleva echándosele el extintor. */
  smothered: number;
  /** s que les faltan a las brasas para volver a prender; null si no las hay. */
  embers: number | null;
  burning: boolean;
  burnt: number;
  readonly marks: Mark[];
}

export type Doused = 'out' | 'embers' | 'flare';

/** Lo que el fuego necesita saber de la partida. */
export interface FireScene {
  readonly entities: readonly EntityRecord[];
  readonly beams: readonly LightPath[];
  readonly heat: Heat;
  /** Lo que alcanza una bola de fuego: prende al momento. */
  readonly engulfed: ReadonlySet<EntityId>;
  /** s que tarda en reventar lo que lleva gasolina desde que prende; null si no lleva. */
  readonly fuseOf: (entity: EntityRecord) => number | null;
  /** Ya no funciona: un aparato eléctrico se estropea antes de arder. */
  readonly isBroken: (id: EntityId) => boolean;
  /** Está bajo el agua: ahí nada arde. */
  readonly isDoused: (id: EntityId) => boolean;
  /** Lo que toca la llama de un soplete. */
  readonly licked: ReadonlySet<EntityId>;
  readonly hasAir: boolean;
  /** Arde algún maniquí, y toca una caja. */
  readonly hasTorch: boolean;
  readonly isScorched: (box: Bounds) => boolean;
  readonly poseOf: (entity: EntityRecord) => Transform;
  /** Funciona ahora: solo así puede quemarse. */
  readonly isActive: (id: EntityId) => boolean;
  readonly isGone: (id: EntityId) => boolean;
  /** Se quemaría, pero aún no se está usando. */
  readonly wake: (id: EntityId) => void;
  readonly pop: (id: EntityId, lit: boolean) => void;
  readonly consume: (id: EntityId) => void;
}

/** Un aparato eléctrico que puede arder: no lo es un enchufe, ni lo que vive de calentarse. */
export function isAppliance({ type, params }: Pick<EntityRecord, 'type' | 'params'>): boolean {
  const kind = getPart(type).electrical?.(params).model.kind;
  return kind !== undefined && kind !== 'supply' && enduranceOf({ type, params }) !== null;
}

/** Se queda en su sitio cuando se quema: el fuego solo lo avería. */
export const outlivesFire = (entity: Pick<EntityRecord, 'type' | 'params'>): boolean =>
  getPart(entity.type).engine !== undefined || isAppliance(entity);

/** Cómo se quema una pieza; null si no arde. Una máquina no, aunque sea de madera. */
export function burningOf({ type, params, materialId }: EntityRecord): Burning | null {
  const part = getPart(type);
  if (part.balloon) return RUBBER;
  if (part.fuel) {
    const { absorbs } = thermalOf(materialId);
    return { ignition: PETROL, absorbs, resistance: 1500, inertia: 1, rate: 1 };
  }
  if (isAppliance({ type, params })) {
    const { absorbs } = thermalOf(materialId);
    return { ignition: CASING, absorbs, resistance: 1500, inertia: 1, rate: 0.01 };
  }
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

/** m de su lado más fino. */
function thickness(entity: EntityRecord): number {
  const { min, max } = boundsOf(getEntityShapes(entity));
  return Math.min(...max.map((n, i) => n - min[i]!));
}

const burnTime = (entity: EntityRecord, { rate }: Burning, { fuseOf }: FireScene) =>
  fuseOf(entity) ?? Math.min(LONGEST, Math.max(BRIEFEST, thickness(entity) / rate));

/** Un bidón o un motor secos no arden: ni tienen gasolina, ni les queda vapor. */
const canBurn = (entity: EntityRecord, { fuseOf }: FireScene) =>
  burningOf(entity) !== null && (!getPart(entity.type).fuel || fuseOf(entity) !== null);

/** °C que cuentan para que prenda: en una máquina, los de toda ella y no los de una mancha de luz. */
const heatOf = (entity: EntityRecord, heat: Heat): number =>
  (outlivesFire(entity) ? heat.coreOf(entity.id) : heat.peakOf(entity.id)) ?? -Infinity;

export const isBeside = (a: Bounds, b: Bounds) =>
  a.min.every((n, i) => n - NEAR < b.max[i]! && b.min[i]! - NEAR < a.max[i]!);

/** Lo que se ennegrece, lo que arde y lo que prende a su lado. */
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

  /**
   * Le llega un extintor. `out`, se ha apagado; `embers`, también, pero sigue muy caliente por
   * dentro; `flare`, se le ha echado agua a la gasolina.
   */
  douse(entity: EntityRecord, agent: 'co2' | 'water', dt: number): Doused | null {
    const burn = this.burns.get(entity.id);
    if (!burn || (!burn.burning && burn.embers === null)) return null;
    burn.smothered += dt;
    const hasPetrol = getPart(entity.type).fuel !== undefined;
    if (agent === 'water' && hasPetrol) return burn.smothered > FLARES ? 'flare' : null;
    if (burn.smothered < SMOTHERS) return null;
    const wasBurning = burn.burning;
    const isCharred = agent === 'co2' && !hasPetrol && !isAppliance(entity) && burn.burnt > CHARRED;
    Object.assign(burn, { burning: false, exposure: 0, embers: isCharred ? REKINDLES : null });
    if (!wasBurning) return null;
    return isCharred ? 'embers' : 'out';
  }

  /** Echa a arder, si le queda algo que quemar. */
  private kindle(burn: Burn): void {
    if (burn.burnt < 1) burn.burning = true;
  }

  private burnOf(id: EntityId): Burn {
    let burn = this.burns.get(id);
    if (!burn) {
      burn = { exposure: 0, smothered: 0, embers: null, burning: false, burnt: 0, marks: [] };
      this.burns.set(id, burn);
    }
    return burn;
  }

  step(dt: number, scene: FireScene): void {
    const { heat, isActive, isGone } = scene;
    const hot = [...heat.warm];
    const { licked, engulfed } = scene;
    if (hot.length + this.burns.size + licked.size + engulfed.size === 0 && !scene.hasTorch) return;
    const byId = new Map(scene.entities.map((entity) => [entity.id, entity]));
    for (const id of engulfed) {
      const entity = byId.get(id);
      if (!entity || isGone(id) || !canBurn(entity, scene)) continue;
      if (isActive(id)) this.kindle(this.burnOf(id));
      else scene.wake(id);
    }
    for (const id of hot) {
      const entity = byId.get(id);
      const burning = entity && canBurn(entity, scene) && burningOf(entity);
      if (!burning || isGone(id) || heatOf(entity, heat) < burning.ignition * CHARS) continue;
      if (isActive(id)) this.burnOf(id);
      else scene.wake(id);
    }
    const lit = new Map(scene.beams.flatMap((path) => (path.power > 0 ? [[path.end, path]] : [])));
    for (const [id, burn] of this.burns) {
      const entity = byId.get(id);
      if (!entity || !isActive(id) || (!isGone(id) && !canBurn(entity, scene))) {
        this.burns.delete(id);
        continue;
      }
      if (isGone(id)) continue;
      this.scorch(entity, burn, lit.get(id), scene);
      burn.smothered = Math.max(0, burn.smothered - dt * RECOVERS);
      if (burn.embers !== null) {
        burn.embers -= dt;
        if (burn.embers <= 0) {
          burn.embers = null;
          this.kindle(burn);
        }
      }
      if (!scene.hasAir || scene.isDoused(id)) burn.burning = false;
      if (!burn.burning) continue;
      if (getPart(entity.type).balloon) {
        scene.pop(id, true);
        continue;
      }
      burn.burnt += dt / burnTime(entity, burningOf(entity)!, scene);
      if (burn.burnt < 1) continue;
      burn.burning = false;
      scene.consume(id);
    }
    this.wait += dt;
    if (this.wait < SPREAD_EVERY) return;
    this.spread(this.wait, scene);
    this.wait = 0;
  }

  /** Lo que se ennegrece donde da el rayo, y lo que echa a arder. */
  private scorch(
    entity: EntityRecord,
    burn: Burn,
    path: LightPath | undefined,
    { heat, poseOf, hasAir, pop }: FireScene,
  ): void {
    const { ignition } = burningOf(entity)!;
    const celsius = heatOf(entity, heat);
    if (getPart(entity.type).balloon) {
      if (celsius > ignition) pop(entity.id, true);
      return;
    }
    if (path?.normal && celsius > ignition * CHARS) {
      const pose = poseOf(entity);
      const at = toLocal(pose, path.points.at(-1)!);
      const last = burn.marks.at(-1);
      if (!last || distance(last.at, at) > MARK_GAP) {
        const normal = rotate(invert(pose.rotation), path.normal);
        burn.marks.push({ at, normal, radius: Math.min(0.03, 0.004 + path.spot) });
        if (burn.marks.length > MAX_MARKS) burn.marks.shift();
      }
    }
    if (celsius > ignition && hasAir) this.kindle(burn);
  }

  /** Una llama prende lo que casi toca, y revienta los globos. */
  private spread(elapsed: number, scene: FireScene): void {
    const { poseOf, isGone, isActive, wake, entities } = scene;
    const lit = entities.filter(({ id }) => this.burns.get(id)?.burning && !isGone(id));
    if (lit.length === 0 && scene.licked.size === 0 && !scene.hasTorch) return;
    const boxOf = (entity: EntityRecord) => boundsOf(getEntityShapes(entity), poseOf(entity));
    const flames = lit.map(boxOf);
    for (const entity of entities) {
      const { id } = entity;
      if (isGone(id) || this.burns.get(id)?.burning || !canBurn(entity, scene)) continue;
      const box = boxOf(entity);
      const isExposed =
        scene.licked.has(id) ||
        flames.some((flame) => isBeside(flame, box)) ||
        scene.isScorched(box);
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
      if (isAppliance(entity) && !scene.isBroken(id)) continue;
      burn.exposure += elapsed;
      const catches = outlivesFire(entity) ? SHIELDED : CATCHES;
      if (burn.exposure > catches || getPart(entity.type).balloon) this.kindle(burn);
    }
  }
}
