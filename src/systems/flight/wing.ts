import { add, clamp, cross, dot, rotate, scale, type Transform, type Vec3 } from '@/core/math';
import type { WingModel } from '@/entities/types';

/** Sustentación sin inclinarse: la da su perfil, más curvado por arriba. */
const CAMBER = 0.4;
/** rad a los que el aire se despega de la cara de arriba y el ala entra en pérdida. */
export const STALL = 0.28;
/** rad que tarda en perder del todo lo que da el aire pegado. */
const FADING = 0.14;
/** Resistencia de un ala bien puesta, y la de una plancha de cara al aire. */
const SMOOTH = 0.02;
const FLAT = 1.8;
/** Lo que se parece su reparto de sustentación al mejor posible. */
const EFFICIENCY = 0.8;

export interface WingFlow {
  /** Coeficientes de sustentación y de resistencia. */
  readonly lift: number;
  readonly drag: number;
  readonly stalled: boolean;
}

/** `angle`: rad entre el ala y el aire que le llega. `slender`: envergadura entre cuerda. */
export function wingFlow(angle: number, slender: number, camber = CAMBER): WingFlow {
  const slope = (2 * Math.PI * slender) / (slender + 2);
  const attached = camber + slope * angle;
  const over = clamp((Math.abs(angle) - STALL) / FADING, 0, 1);
  const lift = attached * (1 - over) + Math.sin(2 * angle) * over;
  // Un ala corta deja escapar más aire por las puntas, y eso también frena.
  const induced = attached ** 2 / (Math.PI * EFFICIENCY * slender);
  const drag = SMOOTH + induced * (1 - over) + FLAT * Math.sin(angle) ** 2 * over;
  return { lift, drag, stalled: over > 0.3 };
}

/** Las dos mitades de un ala: al inclinarse, a la que baja le llega el aire más de frente. */
export const halvesOf = ({ span, at: [x, y, z], ...rest }: WingModel): WingModel[] =>
  [-1, 1].map((side) => ({ ...rest, span: span / 2, at: [x + (side * span) / 4, y, z] }));

export interface WingLoad {
  readonly force: Vec3;
  /** Dónde se aplica, en el mundo. */
  readonly point: Vec3;
  readonly angle: number;
  readonly stalled: boolean;
}

/** Fuerza del aire en un ala. `velocityAt`: lo que se mueve un punto del mundo respecto al aire. */
export function wingLoad(
  { span, chord, at, tilt }: WingModel,
  pose: Transform,
  air: number,
  velocityAt: (point: Vec3) => Vec3,
  /** Un trozo de un ala más larga se comporta como ella; y una cola no tiene curva. */
  { slender = span / chord, camber = CAMBER } = {},
): WingLoad {
  const point = add(pose.position, rotate(pose.rotation, at));
  const along = rotate(pose.rotation, [1, 0, 0]);
  const ahead = rotate(pose.rotation, [0, Math.sin(tilt), -Math.cos(tilt)]);
  const up = cross(along, ahead);
  const velocity = velocityAt(point);
  const forward = dot(velocity, ahead);
  const rising = dot(velocity, up);
  // Lo que resbala a lo largo del ala no la sostiene.
  const speed = Math.hypot(forward, rising);
  if (speed < 0.1) return { force: [0, 0, 0], point, angle: 0, stalled: false };
  const angle = Math.atan2(-rising, forward);
  const { lift, drag, stalled } = wingFlow(angle, slender, camber);
  const pressure = 0.5 * air * speed * speed * span * chord;
  const course = add(scale(ahead, forward / speed), scale(up, rising / speed));
  // Perpendicular al aire que llega, hacia la cara de arriba.
  const lifting = cross(along, course);
  const force = add(scale(lifting, lift * pressure), scale(course, -drag * pressure));
  return { force, point, angle, stalled };
}
