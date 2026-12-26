import { add, cross, dot, rotate, scale, subtract, type Vec3 } from '@/core/math';

export interface Ray {
  readonly origin: Vec3;
  readonly direction: Vec3;
}

/** Por debajo, el anillo se ve casi de canto y no se puede medir en su plano. */
const EDGE_ON = 0.2;
/** Con Mayús, parte del movimiento del ratón que cuenta. */
export const FINE = 0.1;

/** Donde un rayo corta un plano, desde `pivot`; null si va paralelo a él o queda detrás. */
function crossing({ origin, direction }: Ray, pivot: Vec3, normal: Vec3): Vec3 | null {
  const facing = dot(direction, normal);
  if (Math.abs(facing) < 1e-6) return null;
  const far = dot(subtract(pivot, origin), normal) / facing;
  return far > 0 ? subtract(add(origin, scale(direction, far)), pivot) : null;
}

/**
 * Giro con el ratón alrededor de un eje. La pieza sigue al cursor por el anillo: cuanto más lejos
 * del centro se lleva, más fino. De canto, donde eso no se puede medir, cuenta lo que avanza.
 */
export class Turning {
  private last: Vec3 | null = null;
  private lastFlat: Vec3 | null = null;
  private grip = 1;
  private turned = 0;

  constructor(
    private readonly pivot: Vec3,
    private readonly axis: Vec3,
  ) {}

  /** rad desde el principio, con sus vueltas. `fine`: diez veces más despacio. */
  follow(ray: Ray, fine: boolean): number {
    const { pivot, axis } = this;
    const at = crossing(ray, pivot, axis);
    const flat = crossing(ray, pivot, ray.direction);
    const isEdgeOn = Math.abs(dot(ray.direction, axis)) < EDGE_ON;
    if (!this.lastFlat && flat) this.grip = Math.max(Math.hypot(...flat), 1e-6);
    let change = 0;
    if (!isEdgeOn && at && this.last) {
      change = Math.atan2(dot(cross(this.last, at), axis), dot(this.last, at));
    } else if (isEdgeOn && flat && this.lastFlat) {
      const along = cross(axis, scale(ray.direction, -1));
      change = dot(subtract(flat, this.lastFlat), along) / Math.hypot(...along) / this.grip;
    }
    this.last = at;
    this.lastFlat = flat;
    this.turned += change * (fine ? FINE : 1);
    return this.turned;
  }
}

/** El ángulo que se aplica: a saltos de `step`, o tal cual con null. */
export const snapTurn = (angle: number, step: number | null) =>
  step ? Math.round(angle / step) * step : angle;

/** Saltos del giro, en grados: con Mayús, de uno en uno o, si ya eran así de finos, diez veces menos. */
export const fineStep = (step: number) => (step > 1 ? 1 : step / 10);

/** Un eje del gizmo, en el mundo. */
export function gizmoAxis(name: string, frame: Parameters<typeof rotate>[0] | null): Vec3 | null {
  const axis = ({ X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] } as Record<string, Vec3>)[name];
  return axis ? (frame ? rotate(frame, axis) : axis) : null;
}
