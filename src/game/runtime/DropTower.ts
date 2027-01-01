import { clamp, IDENTITY_TRANSFORM, lerp, type Transform, type Vec3 } from '@/core/math';
import type { BodyHandle, PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import type { EntityId } from '@/entities/types';
import {
  LIFT_DOORS,
  LIFT_GATES,
  LIFT_X,
  liftFloor,
  TOWER,
  TUBE_PANES,
} from '@/game/level/dropTower';
import { getMaterial } from '@/materials/catalog';
import { ATMOSPHERE } from '@/systems/gases/pressure';

/** Una caída medida por las barreras de luz. */
export interface Fall {
  readonly id: EntityId;
  /** s en recorrer los 20 m, y m/s al llegar. */
  readonly lasts: number;
  readonly speed: number;
  /** m/s² que salen de g = 2h / t². */
  readonly gravity: number;
  /** Parte del aire que quedaba en el tubo al soltarla. */
  readonly air: number;
}

interface Runner {
  readonly id: EntityId;
  readonly start: number;
  fallen: number;
  age: number;
}

export interface TowerScene {
  poseOf(id: EntityId): Transform | null;
  isPaused(id: EntityId): boolean;
}

/** Parte del aire que la bomba no consigue sacar: 1 Pa. */
const LEAST = 1 / ATMOSPHERE;
/** s en los que el aire que queda baja a un tercio, y en los que vuelve a entrar. Deprisa: no es como las de verdad. */
const PUMPS = 1.1;
const VENTS = 0.7;
/** m/s del ascensor, y m/s² con los que arranca y frena. */
const LIFT_SPEED = 3.2;
const LIFT_PICKUP = 2;
/** s que se espera a lo que no acaba de caer. */
const LOST = 60;
/** m que ha de bajar para que el reloj arranque. */
const STARTS = 1e-4;

/** La torre: el aire de su tubo, el reloj de las caídas y el ascensor. */
export class DropTower {
  /** Parte del aire de fuera que queda dentro. */
  air = 1;
  isPumping = false;
  private runners: Runner[] = [];
  private released = 1;
  /** Lo que ya ha caído en esta tirada, en orden de llegada. */
  falls: readonly Fall[] = [];
  /** s del reloj. */
  time = 0;

  private lift = 0;
  private before = 0;
  private pace = 0;
  private goal = 0;
  /** Lleva a quien juega. */
  isAboard = false;
  private body: BodyHandle | null = null;

  constructor(private readonly physics: PhysicsWorld) {
    physics.addPane(TUBE_PANES, getMaterial('glass').physical);
    this.rebuild();
  }

  get isBusy(): boolean {
    return this.runners.length > 0;
  }

  /** Empieza a mirar lo que se acaba de soltar. */
  watch(pieces: readonly { readonly id: EntityId; readonly y: number }[]): void {
    this.runners = pieces.map(({ id, y }) => ({ id, start: y, fallen: 0, age: 0 }));
    this.falls = [];
    this.time = 0;
    this.released = this.air;
  }

  forget(): void {
    this.runners = [];
  }

  /** Después de cada paso de la física. */
  step(dt: number, scene: TowerScene): void {
    const goal = this.isPumping ? LEAST : 1;
    this.air = goal + (this.air - goal) * Math.exp(-dt / (this.isPumping ? PUMPS : VENTS));
    this.clock(dt, scene);
    this.raise(dt);
  }

  private clock(dt: number, scene: TowerScene): void {
    const left: Runner[] = [];
    for (const runner of this.runners) {
      const pose = scene.poseOf(runner.id);
      if (!pose) continue;
      left.push(runner);
      if (scene.isPaused(runner.id)) continue;
      const fallen = runner.start - pose.position[1];
      if (fallen < STARTS && runner.age === 0) continue;
      // La física parte cada paso en cuatro, y en cada uno cae ya con la velocidad de su final: es
      // como si hubiera salido medio antes.
      if (runner.age === 0) runner.age = dt / 8;
      const { fallen: last, age } = runner;
      runner.age += dt;
      runner.fallen = fallen;
      this.time = Math.max(this.time, runner.age);
      if (fallen >= TOWER.drop) {
        left.pop();
        const lasts = age + (dt * (TOWER.drop - last)) / (fallen - last);
        const speed = (fallen - last) / dt;
        const gravity = (2 * TOWER.drop) / lasts ** 2;
        this.falls = [...this.falls, { id: runner.id, lasts, speed, gravity, air: this.released }];
        this.time = lasts;
      } else if (runner.age > LOST) left.pop();
    }
    this.runners = left;
  }

  /** La bomba, que trabaja más desahogada cuanto menos aire queda, y el motor del ascensor. */
  get hums() {
    return [
      ...(this.isPumping
        ? [{ at: [TOWER.x - 2.4, 1, TOWER.z] as Vec3, level: 0.35 + 0.35 * this.air, pitch: 92 }]
        : []),
      ...(this.isLiftMoving
        ? [{ at: this.riderAt(1), level: 0.3, pitch: 60 + 25 * this.pace }]
        : []),
    ];
  }

  /** m de altura a los que se dibuja el suelo de la cabina. */
  liftAt(alpha: number): number {
    return lerp(this.before, this.lift, alpha);
  }

  get isLiftMoving(): boolean {
    return this.lift !== this.goal;
  }

  /** La cabina está en ese piso, parada. */
  isLiftAt(floor: 'up' | 'down'): boolean {
    return !this.isLiftMoving && this.lift === (floor === 'up' ? TOWER.deck : 0);
  }

  /** Manda la cabina a un piso. `aboard`: con quien juega dentro. */
  sendLift(floor: 'up' | 'down', aboard: boolean): void {
    this.goal = floor === 'up' ? TOWER.deck : 0;
    this.isAboard = aboard;
    if (this.isLiftMoving) this.rebuild();
  }

  /** Donde van los pies de quien sube. */
  riderAt(alpha: number): Vec3 {
    return [LIFT_X, this.liftAt(alpha), TOWER.z];
  }

  /** Ha llegado con alguien dentro: dónde lo deja. */
  takeArrival(): Vec3 | null {
    if (!this.isAboard || this.isLiftMoving) return null;
    this.isAboard = false;
    return this.lift > 0 ? LIFT_DOORS.up : LIFT_DOORS.down;
  }

  private raise(dt: number): void {
    this.before = this.lift;
    if (!this.isLiftMoving) return;
    const far = Math.abs(this.goal - this.lift);
    // Frena a tiempo de parar justo en el piso.
    const most = Math.min(LIFT_SPEED, Math.sqrt(2 * LIFT_PICKUP * far) + 0.05);
    this.pace = Math.min(most, this.pace + LIFT_PICKUP * dt);
    const reach = this.pace * dt;
    this.lift += clamp(this.goal - this.lift, -reach, reach);
    if (this.isLiftMoving) return;
    this.pace = 0;
    this.rebuild();
  }

  /** Con la cabina parada hay suelo en su piso; las puertas de donde no está, cerradas. */
  private rebuild(): void {
    if (this.body !== null) this.physics.removeBody(this.body);
    const shapes = [
      ...(this.isLiftMoving ? [] : [liftFloor(Math.max(0.01, this.lift))]),
      ...(this.isLiftAt('down') ? [] : [LIFT_GATES.down]),
      ...(this.isLiftAt('up') ? [] : [LIFT_GATES.up]),
    ];
    const { physical } = getMaterial('steel');
    this.body = this.physics.addStaticBody([{ transform: IDENTITY_TRANSFORM, shapes, physical }]);
  }
}
