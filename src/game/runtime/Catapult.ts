import { add, scale, subtract, ZERO, type Transform, type Vec3 } from '@/core/math';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import type { EntityId } from '@/entities/types';
import { CATAPULT } from '@/game/level/catapult';
import {
  mixPose,
  Trebuchet,
  type TrebuchetModel,
  type TrebuchetPose,
} from '@/systems/mechanics/trebuchet';

/** Un tiro, ya en el suelo. */
export interface Shot {
  /** m desde el eje hasta donde ha tocado el suelo, y lo más alto que ha llegado. */
  readonly distance: number;
  readonly height: number;
  /** m/s al soltarse, s en el aire, y parte de la energía del contrapeso que se ha llevado. */
  readonly speed: number;
  readonly lasts: number;
  readonly share: number;
  /** Donde ha caído. */
  readonly at: Vec3;
}

interface Flight {
  readonly speed: number;
  readonly share: number;
  highest: number;
  age: number;
  pace: number;
}

export interface CatapultScene {
  gravityOf(): Vec3;
  bodyOf(id: EntityId): DynamicBody | null;
  poseOf(id: EntityId): Transform | null;
  /** Si es un maniquí, pone a todas sus partes a esa velocidad. */
  throwAt(id: EntityId, velocity: Vec3): void;
}

/** s que se sigue a lo que no acaba de caer. */
const LOST = 40;
/** s que tarda en pararse el brazo. */
const CALMS = 40;
/** s que se le dan para lanzarla. */
const GIVES_UP = 8;

/** La catapulta: mueve su brazo, lleva la carga en la honda y mide el tiro. */
export class Catapult {
  private machine: Trebuchet | null = null;
  private cargo: { readonly id: EntityId; readonly rest: number } | null = null;
  private flight: Flight | null = null;
  shot: Shot | null = null;
  /** No ha podido con la carga, o se ha quedado sin ella. */
  hasFailed = false;
  private spent = 0;
  /** Veces que se ha armado. */
  arms = 0;
  private before: TrebuchetPose | null = null;

  /** La deja armada. `rest`: m del centro de la carga al suelo, tal como está puesta. */
  arm(model: TrebuchetModel, id: EntityId | null, rest: number): void {
    this.machine = new Trebuchet(model);
    this.cargo = id === null ? null : { id, rest };
    this.flight = null;
    this.shot = null;
    this.hasFailed = false;
    this.before = null;
    this.spent = 0;
    this.arms++;
  }

  /** Lo que lleva. */
  get id(): EntityId | null {
    return this.cargo?.id ?? null;
  }

  /** Entre los dos últimos pasos, como se dibujan las piezas. */
  poseAt(alpha: number): TrebuchetPose | null {
    const { pose, before } = this;
    return pose && before ? mixPose(before, pose, alpha) : pose;
  }

  get pose(): TrebuchetPose | null {
    return this.machine?.pose ?? null;
  }

  /** La honda aún lleva la carga, o la carga aún vuela. */
  get isBusy(): boolean {
    return Boolean(this.machine?.isFired) && !this.shot && !this.hasFailed;
  }

  /** El brazo se mueve: tras caer la carga, sigue balanceándose un rato. */
  get isMoving(): boolean {
    return Boolean(this.machine?.isFired) && !this.hasFailed && (!this.shot || this.spent < CALMS);
  }

  get isArmed(): boolean {
    return this.machine !== null && !this.machine.isFired && this.cargo !== null;
  }

  fire(): void {
    this.machine?.fire();
  }

  /** Antes de cada paso de la física. */
  step(dt: number, scene: CatapultScene): void {
    const { machine, cargo } = this;
    if (!machine?.isFired) return;
    const body = cargo && scene.bodyOf(cargo.id);
    const pose = cargo && scene.poseOf(cargo.id);
    const wasHeld = !machine.isReleased;
    this.spent += dt;
    if (!this.shot && this.spent > (wasHeld ? GIVES_UP : LOST * 1.5)) {
      this.hasFailed = true;
      return;
    }
    // Hasta que la carga no despierta, la honda espera.
    if (wasHeld && (!body || !pose)) return;
    this.before = machine.pose;
    machine.step(dt);
    if (!body || !pose || !cargo) return;
    if (!wasHeld) return this.follow(dt, body, pose);
    const { load, velocity } = machine.thrown ?? machine.pose;
    // Va cogida: se la lleva justo adonde está la honda al acabar el paso.
    const wanted: Vec3 = [CATAPULT.x, load[1] + cargo.rest, CATAPULT.z + load[0]];
    const goes: Vec3 = machine.isReleased
      ? [0, velocity[1], velocity[0]]
      : scale(subtract(wanted, pose.position), 1 / dt);
    body.addVelocity(subtract(subtract(goes, scale(scene.gravityOf(), dt)), body.velocity), ZERO);
    if (!machine.isReleased) return;
    scene.throwAt(cargo.id, goes);
    const { load: kilograms, gravity } = machine.model;
    const speed = Math.hypot(...velocity);
    const energy = kilograms * (speed ** 2 / 2 + gravity * load[1]);
    const share = energy / Math.max(1, machine.thrown?.given ?? 0);
    this.flight = { speed, share, highest: pose.position[1], age: 0, pace: speed };
  }

  /** La sigue hasta que toca el suelo. */
  private follow(dt: number, body: DynamicBody, { position }: Transform): void {
    const { flight, cargo } = this;
    if (!flight || this.shot || !cargo) return;
    flight.age += dt;
    flight.highest = Math.max(flight.highest, position[1]);
    const pace = Math.hypot(...body.velocity);
    // Un frenazo es que ha dado en algo.
    const hasHit = pace < flight.pace * 0.75 && flight.age > 0.1;
    flight.pace = pace;
    const isDown = position[1] < cargo.rest + 0.12 && body.velocity[1] <= 0.5;
    if (!hasHit && !isDown && flight.age < LOST) return;
    this.shot = {
      distance: position[2] - CATAPULT.z,
      height: flight.highest,
      speed: flight.speed,
      lasts: flight.age,
      share: flight.share,
      at: add(position, [0, -position[1], 0]),
    };
  }
}
