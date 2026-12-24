import { clamp, IDENTITY, IDENTITY_TRANSFORM, lerp, type Vec3 } from '@/core/math';
import type { BodyHandle, PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import type { SlidingGate } from '@/game/level/types';
import { getMaterial } from '@/materials/catalog';

/** Lo que devuelve un rayo que toca la puerta o sus mandos. */
export const GATE_TAG = '@gate';

/** m/s */
const SPEED = 2.5;
/** m a los que nota un coche, a lo largo del carril. */
const SENSES = 16;
/** s que espera sin coches cerca antes de cerrarse sola. */
const PATIENCE = 3;
/** m por delante de la hoja en los que busca obstáculos. */
const AHEAD = 0.25;

/**
 * Puerta corredera para vehículos. Se abre sola al acercarse un coche y se cierra cuando se va; a
 * mano, se queda como se la deje. Si al cerrarse encuentra algo, vuelve a abrirse.
 */
export class Gate {
  private wantsOpen = false;
  /** La ha abierto un coche: se cerrará sola. */
  private summoned = false;
  private alone = 0;
  private obstructed = false;
  /** m que ha corrido la hoja, hacia +X. */
  private slide = 0;
  private previousSlide = 0;
  private body: BodyHandle | null = null;

  constructor(
    private readonly physics: PhysicsWorld,
    private readonly shape: SlidingGate,
  ) {
    const { physical } = getMaterial('steel');
    physics.addStaticBody([
      { transform: IDENTITY_TRANSFORM, shapes: shape.controls, physical, tag: GATE_TAG },
    ]);
    this.rebuild();
  }

  /** Abierta, o abriéndose. */
  get open(): boolean {
    return this.wantsOpen;
  }

  setOpen(open: boolean): void {
    if (open === this.wantsOpen) return;
    this.wantsOpen = open;
    this.summoned = false;
  }

  takeObstructed(): boolean {
    const { obstructed } = this;
    this.obstructed = false;
    return obstructed;
  }

  get moving(): boolean {
    return this.slide !== this.previousSlide || this.slide !== this.target;
  }

  /** m que ha corrido, entre los dos últimos pasos. */
  slideAt(alpha: number): number {
    return lerp(this.previousSlide, this.slide, alpha);
  }

  /** `car`: dónde está el coche que se conduce, si se conduce alguno. */
  beforeStep(dt: number, car: Vec3 | null): void {
    this.attend(dt, car);
    this.previousSlide = this.slide;
    if (this.slide === this.target) return;
    const next = this.slide + clamp(this.target - this.slide, -SPEED * dt, SPEED * dt);
    if (next < this.slide && this.isBlocked()) {
      // Si la abrió un coche, volverá a intentarlo.
      this.wantsOpen = true;
      this.alone = 0;
      this.obstructed = !this.summoned;
      return;
    }
    this.slide = next;
    this.rebuild();
  }

  private attend(dt: number, car: Vec3 | null): void {
    const { x, z, width } = this.shape;
    const isNear =
      car !== null && Math.abs(car[0] - x) < width / 2 + 2 && Math.abs(car[2] - z) < SENSES;
    if (isNear) {
      this.alone = 0;
      if (!this.wantsOpen) this.wantsOpen = this.summoned = true;
    } else if (this.summoned && this.wantsOpen) {
      this.alone += dt;
      if (this.alone > PATIENCE) this.wantsOpen = false;
    } else if (this.slide === 0) this.summoned = false;
  }

  private get target(): number {
    return this.wantsOpen ? this.shape.width : 0;
  }

  private isBlocked(): boolean {
    const { x, z, width, height, thickness } = this.shape;
    const edge = x - width / 2 + this.slide;
    // Contra su tope ya no queda sitio para nada.
    const ahead = Math.min(AHEAD, this.slide - 0.02);
    if (ahead <= 0) return false;
    return this.physics.isOccupied(
      [edge - ahead / 2, height / 2 + 0.05, z],
      [ahead, height - 0.1, thickness],
      this.body,
    );
  }

  private rebuild(): void {
    const { x, z, width, height, thickness } = this.shape;
    if (this.body !== null) this.physics.removeBody(this.body);
    const shape = { kind: 'box', width, height, depth: thickness } as const;
    this.body = this.physics.addStaticBody([
      {
        transform: { position: [x + this.slide, height / 2 + 0.05, z], rotation: IDENTITY },
        shapes: [{ shape, ...IDENTITY_TRANSFORM }],
        physical: getMaterial('steel').physical,
        tag: GATE_TAG,
      },
    ]);
  }
}
