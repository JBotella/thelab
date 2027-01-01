import { clamp, IDENTITY_TRANSFORM, lerp, quatAround, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { BodyHandle, PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { DOME } from '@/game/level/dimensions';
import { ROUND_DOOR } from '@/game/level/dome';
import { getMaterial } from '@/materials/catalog';

const { radius: RADIUS, height: HEIGHT, thickness: THICK, panels: PANELS, step: STEP } = ROUND_DOOR;
/** Radianes que se aparta, y los que corre por segundo. */
const OPEN = PANELS * STEP * 1.02;
const SPEED = 0.3;

/** Las hojas, alrededor del eje de la cúpula, para una puerta que mira hacia ese ángulo. */
export const panelsAt = (angle: number): PlacedShape[] =>
  Array.from({ length: PANELS }, (_, i) => {
    const at = angle + (i - (PANELS - 1) / 2) * STEP;
    return {
      shape: {
        kind: 'box',
        width: THICK,
        height: HEIGHT,
        depth: 2 * (RADIUS + THICK / 2) * Math.tan(STEP / 2),
      },
      position: [RADIUS * Math.cos(at), HEIGHT / 2 + 0.012, RADIUS * Math.sin(at)],
      rotation: quatAround([0, 1, 0], -at),
    };
  });

/** Puerta corredera del planetario: curva, corre por dentro de la pared. Empieza abierta. */
export class RoundDoor {
  private wantsOpen = true;
  /** Radianes que está apartada. */
  private slide = OPEN;
  private before = OPEN;
  private body: BodyHandle | null = null;
  private obstructed = false;

  constructor(
    private readonly physics: PhysicsWorld,
    /** Hacia dónde mira, en radianes de +X a +Z. */
    readonly angle: number,
  ) {
    this.rebuild();
  }

  get isOpen(): boolean {
    return this.wantsOpen;
  }
  get moving(): boolean {
    return this.slide !== this.before || this.slide !== (this.wantsOpen ? OPEN : 0);
  }
  setOpen(open: boolean): void {
    this.wantsOpen = open;
  }
  /** true una vez, si ha encontrado a alguien al cerrarse. */
  takeObstructed(): boolean {
    const { obstructed } = this;
    this.obstructed = false;
    return obstructed;
  }
  slideAt(alpha: number): number {
    return lerp(this.before, this.slide, alpha);
  }

  beforeStep(dt: number): void {
    this.before = this.slide;
    const goal = this.wantsOpen ? OPEN : 0;
    if (this.slide === goal) return;
    const next = this.slide + clamp(goal - this.slide, -SPEED * dt, SPEED * dt);
    if (next < this.slide && this.isBlocked(next)) {
      this.wantsOpen = true;
      this.obstructed = true;
      return;
    }
    this.slide = next;
    this.rebuild();
  }

  /** Hay algo justo delante de su canto. */
  private isBlocked(next: number): boolean {
    const edge = this.angle + next - (PANELS * STEP) / 2 - 0.008;
    const at: Vec3 = [
      DOME.x + RADIUS * Math.cos(edge),
      HEIGHT / 2 + 0.05,
      DOME.z + RADIUS * Math.sin(edge),
    ];
    return this.physics.isOccupied(at, [THICK, HEIGHT - 0.2, THICK], this.body);
  }

  private rebuild(): void {
    if (this.body !== null) this.physics.removeBody(this.body);
    this.body = this.physics.addStaticBody([
      {
        transform: { position: [DOME.x, 0, DOME.z], rotation: IDENTITY_TRANSFORM.rotation },
        shapes: panelsAt(this.angle + this.slide),
        physical: getMaterial('steel').physical,
      },
    ]);
  }
}
