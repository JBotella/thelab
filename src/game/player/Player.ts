import type { Bearing, StickInput } from '@/systems/flight/aim';
import { clamp, dampFactor, lerp, type Vec3 } from '@/core/math';
import type { CharacterBody } from '@/engine/physics/CharacterBody';
import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';

/** Intención del jugador, sin saber si viene de teclado, mando o un test. */
export interface PlayerIntent {
  /** De -1, atrás, a 1, adelante. */
  forward: number;
  /** -1 izquierda, 1 derecha. */
  strafe: number;
  jump: boolean;
  sprint: boolean;
  /** Volando, bajar el morro. */
  dive?: boolean;
  /** Volando, hacia dónde se quiere ir; sin él, lo llevan solo las teclas. */
  aim?: Bearing;
  /** Volando con palanca, como en un simulador. */
  stick?: StickInput;
  /** En un coche, enciende sus cohetes. */
  rockets?: boolean;
  /** Con el mando de un dron, de -1 a 1: subir, y girar a la derecha. */
  climb?: number;
  turn?: number;
  /** Orientación horizontal en radianes; 0 mira hacia -Z. */
  yaw: number;
}

export const PLAYER = {
  radius: 0.3,
  height: 1.8,
  eyeHeight: 1.66,
  walkSpeed: 4,
  sprintSpeed: 7,
  jumpHeight: 1.1,
  maxStepHeight: 0.3,
  mass: 80,
  /** Mayor que la real a propósito: con 9,81 el salto en primera persona se siente flotante. */
  gravity: 20,
  groundResponse: 14,
  airResponse: 3,
  /** Margen para saltar justo después de abandonar un borde. */
  coyoteTime: 0.1,
} as const;

const TERMINAL_VELOCITY = 40;
const MAX_ESCAPE = 4;
const FALL_LIMIT = -20;

export class Player {
  private readonly body: CharacterBody;
  private velocityX = 0;
  private velocityY = 0;
  private velocityZ = 0;
  private timeSinceGrounded = Infinity;
  /** Va en un coche: no anda, ni choca. */
  private riding = false;
  /** Veces que pesa lo de siempre: cambia en la plaza de los otros mundos. */
  weight = 1;
  /** Compensa el salto brusco de altura al subir escalones; tiende a 0. */
  private stepSmoothing = 0;
  private previousEye: Vec3;
  private currentEye: Vec3;

  constructor(
    physics: PhysicsWorld,
    private readonly spawn: Vec3,
  ) {
    this.body = physics.createCharacter({ position: spawn, ...PLAYER });
    this.currentEye = this.previousEye = this.computeEye();
  }

  get position(): Vec3 {
    return this.body.position;
  }

  get grounded(): boolean {
    return this.timeSinceGrounded === 0;
  }

  /** Posición de los ojos interpolada entre los dos últimos pasos de simulación. */
  eyeAt(alpha: number): Vec3 {
    const [ax, ay, az] = this.previousEye;
    const [bx, by, bz] = this.currentEye;
    return [lerp(ax, bx, alpha), lerp(ay, by, alpha), lerp(az, bz, alpha)];
  }

  /** Lleva los ojos a un punto que se mueve, como el asiento de un coche. */
  ride([x, y, z]: Vec3): void {
    if (!this.riding) this.body.setSolid(false);
    this.riding = true;
    this.body.teleport([x, y - PLAYER.eyeHeight, z]);
    this.previousEye = this.currentEye = this.computeEye();
  }

  /** Vuelve a ir a pie, en el primero de estos sitios que esté libre. */
  getOff(places: readonly Vec3[]): void {
    if (!this.riding) return;
    this.riding = false;
    this.body.setSolid(true);
    this.velocityX = this.velocityY = this.velocityZ = this.stepSmoothing = 0;
    for (const place of places) {
      this.body.teleport(place);
      if (!this.body.isBlocked()) break;
    }
    this.previousEye = this.currentEye = this.computeEye();
    this.escapeObstacles();
  }

  /** Antes del paso de física: decide el desplazamiento. */
  beforeStep(dt: number, intent: PlayerIntent): void {
    if (this.riding) return;
    this.updateHorizontalVelocity(dt, intent);

    if (intent.jump && this.timeSinceGrounded <= PLAYER.coyoteTime) {
      this.velocityY = Math.sqrt(2 * PLAYER.gravity * PLAYER.jumpHeight);
      this.timeSinceGrounded = Infinity;
    }
    this.velocityY = Math.max(
      this.velocityY - PLAYER.gravity * this.weight * dt,
      -TERMINAL_VELOCITY,
    );

    const wasGrounded = this.grounded;
    const desiredY = this.velocityY * dt;
    const { movement, grounded } = this.body.move([
      this.velocityX * dt,
      desiredY,
      this.velocityZ * dt,
    ]);

    const rising = this.velocityY > 0;
    if (grounded && !rising) {
      if (wasGrounded) this.stepSmoothing -= movement[1];
      this.velocityY = 0;
      this.timeSinceGrounded = 0;
    } else {
      this.timeSinceGrounded += dt;
      // Golpe contra el techo: se corta el ascenso.
      if (rising && movement[1] < desiredY * 0.5) this.velocityY = 0;
    }
    this.stepSmoothing *= 1 - dampFactor(16, dt);
  }

  /** Después del paso de física: la nueva posición ya es efectiva. */
  afterStep(): void {
    this.previousEye = this.currentEye;
    this.currentEye = this.computeEye();
    if (this.position[1] < FALL_LIMIT) this.respawn();
  }

  /** Si han construido sobre el jugador, lo sube hasta el primer hueco libre. */
  escapeObstacles(): void {
    if (this.riding || !this.body.isBlocked()) return;
    const start = this.position;
    for (let lift = 0; lift < MAX_ESCAPE; lift += 0.1) {
      this.body.teleport([start[0], start[1] + lift, start[2]]);
      if (this.body.isBlocked()) continue;
      this.previousEye = this.currentEye = this.computeEye();
      return;
    }
    this.respawn();
  }

  respawn(place = this.spawn): void {
    this.riding = false;
    this.body.setSolid(true);
    this.body.teleport(place);
    this.velocityX = this.velocityY = this.velocityZ = this.stepSmoothing = 0;
    this.previousEye = this.currentEye = this.computeEye();
  }

  private updateHorizontalVelocity(dt: number, intent: PlayerIntent): void {
    const { forward, strafe, yaw } = intent;
    // Normaliza para que la diagonal no sea más rápida.
    const scale = 1 / Math.max(1, Math.hypot(forward, strafe));
    const speed = (intent.sprint && forward > 0 ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * scale;
    const targetX = (strafe * Math.cos(yaw) - forward * Math.sin(yaw)) * speed;
    const targetZ = (-strafe * Math.sin(yaw) - forward * Math.cos(yaw)) * speed;
    const response = dampFactor(this.grounded ? PLAYER.groundResponse : PLAYER.airResponse, dt);
    this.velocityX = lerp(this.velocityX, targetX, response);
    this.velocityZ = lerp(this.velocityZ, targetZ, response);
  }

  private computeEye(): Vec3 {
    const [x, y, z] = this.body.position;
    const offset = clamp(this.stepSmoothing, -PLAYER.maxStepHeight, PLAYER.maxStepHeight);
    return [x, y + PLAYER.eyeHeight + offset, z];
  }
}
