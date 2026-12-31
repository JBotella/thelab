import { add, cross, dot, rotate, scale, subtract, type Transform, type Vec3 } from '@/core/math';
import { volumeOf } from '@/core/geometry';
import type { PlacedShape } from '@/core/shapes';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { getEntityShapes, getPart } from '@/entities/registry';
import type { CrumpleZone, EntityId, EntityRecord } from '@/entities/types';
import { getMaterial } from '@/materials/catalog';
import { toWorld } from '@/systems/electricity/terminals';
import { stuffOf } from '@/systems/ballistics/stuff';
import {
  columnAt,
  crush,
  deepest,
  dentShapes,
  lengthOfZone,
  mostOf,
  WHOLE,
  type Dent,
} from '@/systems/vehicles/crumple';

/** Cómo ha quedado cada extremo de un coche, en el orden de sus zonas. */
export type Dented = readonly Dent[];

export interface DentScene {
  readonly physics: PhysicsWorld;
  /** Los coches en marcha, con todo lo que llevan. */
  readonly cars: readonly { readonly entity: EntityRecord; readonly own: ReadonlySet<string> }[];
  bodyOf(id: EntityId): DynamicBody | null;
  poseOf(id: EntityId): Transform;
  reshape(id: EntityId, shapes: readonly PlacedShape[], density: number): void;
}

/** m/s² con los que cede: la fuerza es la que frena así al coche con una persona dentro. */
const YIELDS = 190;
const PERSON = 75;
/** m/s por debajo de los que un golpe no abolla. */
const GENTLE = 3;
/** Veces lo que recorre en un paso que se mira por delante. */
const LOOKS = 1.6;
/** Lo de frente que tiene que estar una cara para chocar con ella. */
const FACES = 0.4;
/** s sin aplastarse para darlo por acabado. */
const RESTS = 0.08;
/** Lo que aguanta cada material, comparado con un metal. Lo que salta en trozos no cede. */
const FIRM = { metal: 1, soft: 0.6, fabric: 0.3, gel: 0.2, brittle: 0 } as const;

interface Wreck {
  dents: Dent[];
  /** Mientras se aplasta, lo que choca es solo lo rígido. */
  soft: boolean;
  still: number;
}

/** Los coches que se abollan. Al volver a construir, cada uno vuelve a estar entero. */
export class Dents {
  private readonly all = new Map<EntityId, Wreck>();

  of(id: EntityId): Dented | null {
    return this.all.get(id)?.dents ?? null;
  }

  isCrushing(id: EntityId): boolean {
    return this.all.get(id)?.soft ?? false;
  }

  forget(id: EntityId): void {
    this.all.delete(id);
  }

  /** Antes de cada paso de la física. */
  step(dt: number, scene: DentScene): void {
    for (const { entity, own } of scene.cars) {
      const zones = getPart(entity.type).vehicle?.(entity.params).crumple;
      const body = scene.bodyOf(entity.id);
      if (!zones || !body || body.isFrozen) continue;
      const firm = FIRM[stuffOf(entity.materialId).plate.kind];
      if (firm === 0) continue;
      let isPressed = false;
      for (const [i, zone] of zones.entries())
        isPressed =
          this.press(entity, own, body, i, zone, zones.length, firm, dt, scene) || isPressed;
      const wreck = this.all.get(entity.id);
      if (!wreck?.soft) continue;
      wreck.still = isPressed ? 0 : wreck.still + dt;
      if (wreck.still < RESTS) continue;
      // Ya ha dejado de ceder: así se queda.
      wreck.soft = false;
      this.fit(entity, zones, wreck.dents, scene);
    }
  }

  private press(
    entity: EntityRecord,
    own: ReadonlySet<string>,
    body: DynamicBody,
    index: number,
    zone: CrumpleZone,
    count: number,
    firm: number,
    dt: number,
    scene: DentScene,
  ): boolean {
    const wreck = this.all.get(entity.id);
    const dent = wreck?.dents[index] ?? WHOLE;
    const pose = scene.poseOf(entity.id);
    const along = rotate(pose.rotation, [0, 0, Math.sign(zone.face - zone.core)]);
    const speedOf = (one: DynamicBody, at: Vec3) =>
      dot(add(one.velocity, cross(one.angularVelocity, subtract(at, one.center))), along);
    const tip = toWorld(pose, [0, zone.heights[0]!, zone.face]);
    const heads = speedOf(body, tip);
    const long = lengthOfZone(zone);
    // Aunque esté quieto, algo puede venírsele encima.
    const looks = Math.max(Math.abs(heads), 12) * dt * LOOKS;
    let other: DynamicBody | null = null;
    let nearest = Infinity;
    const gaps = dent.map((deep, i) => {
      const left = long - deep;
      let far = Infinity;
      for (const y of zone.heights) {
        const from = toWorld(pose, [columnAt(zone, i), y, zone.core]);
        const hit = scene.physics.castRay(from, along, left + looks, { ignored: own });
        // El suelo, con el morro caído, no es algo contra lo que se choque.
        if (!hit || dot(hit.normal, along) > -FACES) continue;
        const gap = dot(subtract(hit.point, from), along) - left;
        far = Math.min(far, gap);
        if (gap >= nearest) continue;
        nearest = gap;
        other = hit.tag === null ? null : scene.bodyOf(hit.tag as EntityId);
      }
      return far;
    });
    if (nearest === Infinity) return false;
    const hit = other as DynamicBody | null;
    const speed = heads - (hit && !hit.isFrozen ? speedOf(hit, tip) : 0);
    const inverse = body.inverseMass + (hit && !hit.isFrozen ? hit.inverseMass : 0);
    if (inverse <= 0) return false;
    const force = YIELDS * firm * (massOf(entity) + PERSON);
    const mass = 1 / inverse;
    const isSoft = wreck?.soft ?? false;
    if (!isSoft && speed < GENTLE) return false;
    const crushed = crush(zone, dent, gaps, { speed, mass, force, dt });
    if (!crushed) return false;
    // Lo que se aparta con menos fuerza que la que lo abolla es un choque como otro cualquiera.
    if (!isSoft && crushed.loses >= speed * 0.98) return false;
    const now: Wreck = wreck ?? { dents: Array<Dent>(count).fill(WHOLE), soft: false, still: 0 };
    this.all.set(entity.id, now);
    now.dents = now.dents.map((one, i) => (i === index ? crushed.dent : one));
    if (!now.soft) {
      now.soft = true;
      const zones = getPart(entity.type).vehicle!(entity.params).crumple!;
      const flat = zones.map((one, i) =>
        i === index ? WHOLE.map(() => mostOf(one)) : now.dents[i]!,
      );
      this.fit(entity, zones, flat, scene);
    }
    now.still = 0;
    crushed.impulses.forEach((impulse, i) => {
      if (impulse <= 0) return;
      const at = toWorld(pose, [columnAt(zone, i), zone.heights[0]!, zone.core]);
      const push = (one: DynamicBody, size: number) =>
        one.addVelocity(
          scale(along, size * one.inverseMass),
          one.applyInverseInertia(cross(subtract(at, one.center), scale(along, size))),
        );
      push(body, -impulse);
      if (hit && !hit.isFrozen) push(hit, impulse);
    });
    return true;
  }

  /** Le da la forma con la que choca. Pesa lo mismo. */
  private fit(
    entity: EntityRecord,
    zones: readonly CrumpleZone[],
    dents: readonly Dent[],
    scene: DentScene,
  ): void {
    const shapes = dentShapes(
      getEntityShapes(entity),
      zones.map((zone, i) => ({ zone, dent: dents[i]! })),
    );
    scene.reshape(entity.id, shapes, massOf(entity) / Math.max(totalOf(shapes), 1e-9));
  }
}

const totalOf = (shapes: readonly PlacedShape[]) =>
  shapes.reduce((sum, { shape }) => sum + volumeOf(shape), 0);
const massOf = (entity: EntityRecord) =>
  totalOf(getEntityShapes(entity)) * getMaterial(entity.materialId).physical.density;

/** m del extremo que más se ha hundido. */
export const worstOf = (dented: Dented | null) =>
  dented ? Math.max(...dented.map((dent) => deepest(dent))) : 0;
