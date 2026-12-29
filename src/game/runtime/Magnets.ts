import {
  add,
  compose,
  cross,
  dot,
  rotate,
  scale,
  subtract,
  toLocal,
  ZERO,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import { getEntityMass } from '@/entities/mass';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { getMaterial } from '@/materials/catalog';
import {
  coilRemanence,
  CONDUCTIVITY,
  EARTH,
  fieldOf,
  ironPull,
  momentOf,
  polesOf,
  pullBetween,
  tubeDrag,
  wireField,
  type Pole,
} from '@/systems/magnetism/poles';
import type { MagnetModel } from '@/entities/magnets';

/** Lo que hace falta saber del laboratorio para que los imanes actúen. */
export interface MagneticLab {
  poseOf(entity: EntityRecord): Transform;
  bodyOf(id: EntityId): DynamicBody | null;
  /** A que entran por su borne `+`. */
  currentOf(id: EntityId): number;
  /** Punto más cercano de una pieza; null si está dentro de ella o no está. */
  nearest(id: EntityId, point: Vec3): Vec3 | null;
  push(id: EntityId, force: Vec3, point: Vec3): void;
  /** T que atraviesan la bobina de un rotor. */
  setFlux(id: EntityId, flux: number): void;
  readonly gravity: Vec3;
}

interface Magnet {
  readonly entity: EntityRecord;
  readonly model: MagnetModel;
  readonly center: Vec3;
  readonly poles: readonly Pole[];
}

/** m más allá de los que un imán de mesa no mueve nada. */
const REACH = 1.2;
/** Partes en las que se reparte un paso para seguir lo que cambia la fuerza entre dos imanes. */
const PATH = 10;
/** 1/s con los que se frena un imán que se mueve cerca de otro. */
const EDDY = 1.5;
/** A por debajo de los que una bobina o un hilo no cuentan. */
const FAINT = 1e-4;

/** Los imanes del laboratorio: su campo, y con qué fuerza tiran unos de otros, del hierro y del cobre. */
export class Magnets {
  private magnets: readonly Magnet[] = [];
  private wires: readonly {
    id: EntityId;
    from: Vec3;
    to: Vec3;
    radius: number;
    current: number;
  }[] = [];
  /** Cambia cuando algún imán se mueve o cambia su corriente: para no dibujar dos veces lo mismo. */
  version = '';

  constructor(private readonly lab: MagneticLab) {}

  get isQuiet(): boolean {
    return this.magnets.length + this.wires.length === 0;
  }

  /** Mira dónde está cada uno, y cuánta corriente llevan las bobinas. */
  locate(entities: readonly EntityRecord[]): void {
    const { lab } = this;
    const magnets: Magnet[] = [];
    const wires: { id: EntityId; from: Vec3; to: Vec3; radius: number; current: number }[] = [];
    for (const entity of entities) {
      const { magnet, coil, current: straight } = getPart(entity.type);
      if (!magnet && !coil && !straight) continue;
      const pose = lab.poseOf(entity);
      const at = (position: Vec3): Vec3 =>
        compose(pose, { position, rotation: [0, 0, 0, 1] }).position;
      let model = magnet?.(entity.params);
      if (coil) {
        const { turns, core, ...shape } = coil(entity.params);
        const current = lab.currentOf(entity.id);
        if (Math.abs(current) < FAINT) continue;
        model = { ...shape, remanence: coilRemanence(turns, current, shape.length, core) };
      }
      if (model) {
        magnets.push({ entity, model, center: at(model.center), poles: polesOf(model, pose) });
      } else if (straight) {
        const { from, to, radius } = straight(entity.params);
        const current = lab.currentOf(entity.id);
        if (Math.abs(current) >= FAINT) {
          wires.push({ id: entity.id, from: at(from), to: at(to), radius, current });
        }
      }
    }
    [this.magnets, this.wires] = [magnets, wires];
    this.version = [
      ...magnets.flatMap(({ poles }) =>
        poles.map(({ at, strength }) => `${at.map((v) => v.toFixed(3))}:${strength.toFixed(1)}`),
      ),
      ...wires.map(({ from, current }) => `${from.map((v) => v.toFixed(3))}:${current.toFixed(2)}`),
    ].join();
  }

  /** T en un punto, con el campo de la Tierra. `except`: una pieza que no cuenta. */
  fieldAt(point: Vec3, except: EntityId | null = null): Vec3 {
    const poles = this.magnets.flatMap(({ entity, poles }) => (entity.id === except ? [] : poles));
    return this.wires.reduce(
      (sum, { id, from, to, radius, current }) =>
        id === except ? sum : add(sum, wireField(from, to, current, radius, point)),
      add(EARTH, fieldOf(poles, point)),
    );
  }

  /** Empuja lo que toque, durante el próximo paso. */
  step(dt: number, entities: readonly EntityRecord[]): void {
    for (const entity of entities) {
      const model = getPart(entity.type).electrical?.(entity.params).model;
      if (model?.kind === 'motor' && model.winding) {
        // Atraviesa la bobina lo que va de lado a lado, por entre sus postes.
        const pose = this.lab.poseOf(entity);
        const across = rotate(pose.rotation, [1, 0, 0]);
        this.lab.setFlux(entity.id, dot(this.fieldAt(pose.position), across));
      }
    }
    if (this.magnets.length === 0) return;
    this.pullTogether(dt);
    this.pullIron(entities);
    this.brake(dt, entities);
  }

  /** Entre imanes, y el tirón de la Tierra y de los hilos, que los gira. */
  private pullTogether(dt: number): void {
    const speeds = this.magnets.map(({ entity }) => this.lab.bodyOf(entity.id)?.velocity ?? ZERO);
    const weight = this.lab.gravity;
    this.magnets.forEach(({ entity, poles, center }, i) => {
      const body = this.lab.bodyOf(entity.id);
      if (!body) return;
      const near = this.magnets.flatMap((other, j) =>
        j !== i && Math.hypot(...subtract(other.center, center)) < REACH ? [{ other, j }] : [],
      );
      const still = poles.map((pole) =>
        this.wires.reduce(
          (sum, { from, to, current, radius }) =>
            add(sum, scale(wireField(from, to, current, radius, pole.at), pole.strength)),
          scale(EARTH, pole.strength),
        ),
      );
      const mean: Vec3[] = poles.map(() => ZERO);
      // De cerca la fuerza cambia muchísimo en unos milímetros, y en un paso se recorren
      // centímetros: se aplica la media de lo que recibiría por el camino.
      let [moved, velocity] = [ZERO, speeds[i]!];
      const steps = near.length > 0 ? PATH : 1;
      const h = dt / steps;
      for (let k = 0; k < steps; k++) {
        let total = scale(weight, body.mass);
        poles.forEach((pole, n) => {
          const here = { ...pole, at: add(pole.at, moved) };
          let force = still[n]!;
          for (const { other, j } of near) {
            const ahead = scale(speeds[j]!, k * h);
            for (const from of other.poles) {
              force = add(force, pullBetween(here, { ...from, at: add(from.at, ahead) }));
            }
          }
          mean[n] = add(mean[n]!, scale(force, 1 / steps));
          total = add(total, force);
        });
        velocity = add(velocity, scale(total, h / body.mass));
        moved = add(moved, scale(velocity, h));
      }
      poles.forEach((pole, n) => this.lab.push(entity.id, mean[n]!, pole.at));
      // Al moverse uno junto a otro se inducen corrientes en su propio metal, que los frenan.
      const felt = Math.hypot(...mean.reduce((sum, force) => add(sum, force), ZERO));
      const drag = body.mass * EDDY * Math.min(1, felt / (body.mass * 9.81));
      if (near.length > 0) this.lab.push(entity.id, scale(body.velocity, -drag), body.center);
    });
  }

  private pullIron(entities: readonly EntityRecord[]): void {
    const { lab } = this;
    for (const iron of entities) {
      if (iron.materialId !== 'steel') continue;
      const own = lab.bodyOf(iron.id);
      const at = lab.poseOf(iron).position;
      const { density } = getMaterial('steel').physical;
      let size: number | null = null;
      for (const { entity, poles, center } of this.magnets) {
        const body = lab.bodyOf(entity.id);
        // Lo que va en un mismo cuerpo no se mueve a sí mismo; lo que está fijo, tampoco.
        if (entity.id === iron.id || own === body) continue;
        if (Math.hypot(...subtract(at, center)) > REACH * 3) continue;
        const point = lab.nearest(iron.id, center);
        if (!point || Math.hypot(...subtract(point, center)) > REACH) continue;
        size ??= Math.cbrt((3 * getEntityMass(iron)) / density / (4 * Math.PI));
        for (const { point: where, force } of ironPull(poles, center, point, size)) {
          if (body) lab.push(entity.id, force, where);
          if (own) lab.push(iron.id, scale(force, -1), point);
        }
      }
    }
  }

  /** Un tubo de metal frena al imán que cae por él. */
  private brake(dt: number, entities: readonly EntityRecord[]): void {
    for (const tube of entities) {
      const conductivity = CONDUCTIVITY[tube.materialId];
      if (tube.type !== 'primitive.tube' || !conductivity) continue;
      const pose = this.lab.poseOf(tube);
      const { radius, thickness, height } = tube.params as Record<string, number>;
      const wall = Math.min(thickness!, radius!);
      const axis = rotate(pose.rotation, [0, 1, 0]);
      const own = this.lab.bodyOf(tube.id);
      for (const { entity, model, center } of this.magnets) {
        const body = this.lab.bodyOf(entity.id);
        if (!body || body === own) continue;
        const [x, y, z] = toLocal(pose, center);
        if (Math.hypot(x, z) > radius! - wall) continue;
        // En las bocas del tubo solo lo frena la parte que queda dentro.
        const inside = Math.min(1, Math.max(0, (height! / 2 - Math.abs(y)) / model.length + 0.5));
        const turned = dot(rotate(this.lab.poseOf(entity).rotation, model.axis), axis);
        const moment = momentOf(model) * Math.abs(turned);
        const drag = inside * tubeDrag(moment, { radius: radius! - wall / 2, wall, conductivity });
        const moving = add(
          body.velocity,
          cross(body.angularVelocity, subtract(center, body.center)),
        );
        const speed = dot(subtract(moving, own?.velocity ?? ZERO), axis);
        // Frena tanto que hay que contar ya con lo que caerá en este paso, o temblaría.
        const falling = speed + dot(this.lab.gravity, axis) * dt;
        const force = scale(axis, (-drag * falling) / (1 + (drag * dt) / body.mass));
        this.lab.push(entity.id, force, body.center);
        if (own) this.lab.push(tube.id, scale(force, -1), center);
      }
    }
  }
}
