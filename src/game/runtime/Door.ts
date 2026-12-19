import { clamp, IDENTITY, IDENTITY_TRANSFORM, lerp } from '@/core/math';
import type { BodyHandle, PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import type { RollerDoor } from '@/game/level/types';
import { getMaterial } from '@/materials/catalog';

/** Lo que devuelve un rayo que toca la persiana o sus mandos. */
export const DOOR_TAG = '@door';

/** m/s */
const SPEED = 1.5;
/** Holgura con las guías al buscar obstáculos. */
const MARGIN = 0.05;

/**
 * Persiana motorizada. Enrolla por arriba, así que su parte sólida mengua al subir. Si al bajar
 * encuentra algo, se para y vuelve a abrirse, como las de verdad.
 */
export class Door {
  private wantsOpen = false;
  /** Se ha encontrado con algo al bajar y aún no se ha avisado. */
  private obstructed = false;
  private lift = 0;
  private previousLift = 0;
  private body: BodyHandle | null = null;

  constructor(
    private readonly physics: PhysicsWorld,
    private readonly shape: RollerDoor,
  ) {
    const { physical } = getMaterial('steel');
    physics.addStaticBody([
      { transform: IDENTITY_TRANSFORM, shapes: shape.controls, physical, tag: DOOR_TAG },
    ]);
    this.rebuild();
  }

  /** Abierta, o abriéndose. */
  get open(): boolean {
    return this.wantsOpen;
  }

  setOpen(open: boolean): void {
    this.wantsOpen = open;
  }

  takeObstructed(): boolean {
    const { obstructed } = this;
    this.obstructed = false;
    return obstructed;
  }

  get moving(): boolean {
    return this.lift !== this.previousLift || this.lift !== this.target;
  }

  /** Altura a la que está su base, entre los dos últimos pasos. */
  liftAt(alpha: number): number {
    return lerp(this.previousLift, this.lift, alpha);
  }

  beforeStep(dt: number): void {
    this.previousLift = this.lift;
    if (this.lift === this.target) return;
    const next = this.lift + clamp(this.target - this.lift, -SPEED * dt, SPEED * dt);
    if (next < this.lift && this.isBlocked(next)) {
      this.wantsOpen = true;
      this.obstructed = true;
      return;
    }
    this.lift = next;
    this.rebuild();
  }

  private get target(): number {
    return this.wantsOpen ? this.shape.height : 0;
  }

  /** Hay algo justo debajo de su próxima posición. Ni el suelo ni el dintel cuentan. */
  private isBlocked(next: number): boolean {
    const { x, z, width, thickness } = this.shape;
    const bottom = Math.max(next - 0.03, 0.02);
    if (bottom >= next) return false;
    return this.physics.isOccupied(
      [x, (bottom + next) / 2, z],
      [width - MARGIN * 2, next - bottom, thickness],
      this.body,
    );
  }

  private rebuild(): void {
    const { x, z, width, height, thickness } = this.shape;
    if (this.body !== null) this.physics.removeBody(this.body);
    this.body = null;
    const left = height - this.lift;
    if (left <= 0.01) return;
    const shape = { kind: 'box', width, height: left, depth: thickness } as const;
    this.body = this.physics.addStaticBody([
      {
        transform: { position: [x, this.lift + left / 2, z], rotation: IDENTITY },
        shapes: [{ shape, ...IDENTITY_TRANSFORM }],
        physical: getMaterial('steel').physical,
        tag: DOOR_TAG,
      },
    ]);
  }
}
