import {
  add,
  clamp,
  cross,
  dot,
  rotate,
  scale,
  subtract,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import type { DriverInput } from '@/systems/vehicles/Vehicle';
import { bankTowards, bearingOf } from './aim';
import { STALL } from './wing';

export interface Levers {
  readonly pitch: number;
  readonly roll: number;
  readonly yaw: number;
}

/** m de brazo con los que los alerones y los timones mueven el coche, por cada m² de ala. */
const LEVER: Levers = { pitch: 0.6, roll: 0.4, yaw: 0.4 };
/** 1/s: lo que insisten en llegar al giro pedido. */
const RESPONSE = 6;
/** rad/s a los que sube y baja el morro. */
const PITCH_RATE = 0.35;
/** rad de morro, arriba y abajo, y de inclinación en un giro. */
const STEEPEST = 0.35;
const DEEPEST = 0.6;
const BANK = 0.7;
/** Un avión rápido se inclina más, o necesitaría un kilómetro para girar: hasta cuánto, y entre qué m/s. */
const STEEP_BANK = 1.1;
const QUICK = [40, 75] as const;
/** m de altura entre los que se deja: en un giro así baja unos quince. */
const ROOMY = [20, 50] as const;
/** Con los mandos sueltos no pasa de esta parte del ángulo de pérdida. */
const CAUTIOUS = 0.7;
/** m por debajo de los que, con gas, sube un poco solo; y con cuánta pendiente, en rad. */
const LOW = 8;
const CLIMB_OUT = 0.06;
/** 1/s con lo que sube o baja hasta la pendiente a la que se apunta. */
const AIM_RESPONSE = 2;
/** rad/s con la palanca o los pedales a tope: cabeceo, alabeo y guiñada. */
const STICK_PITCH = 0.8;
const STICK_ROLL = 1.6;
const STICK_YAW = 0.25;
/** rad de inclinación por debajo de los que se nivela solo, y por encima de los que no se sostiene nada. */
const NEARLY_LEVEL = 0.06;
const STEEP = 1.35;
/** m/s por debajo de los que los mandos no agarran nada. */
const SLOWEST = 3;

export interface FlightState {
  /** Los de un avión, según lo que lleve puesto. En un coche con alas se dan por hechos. */
  readonly levers?: Levers;
  /** m² de ala, y su ángulo con el aire, en rad. */
  readonly area: number;
  readonly angle: number;
  readonly air: number;
  /** m/s respecto al aire. */
  readonly velocity: Vec3;
  /** m hasta el suelo. */
  readonly altitude: number;
  /** m/s² */
  readonly gravity: number;
  /** N·m que ya hacen las alas, los motores y los cohetes: los mandos los compensan. */
  readonly moment: Vec3;
}

/**
 * N·m de los mandos de vuelo. Como en un avión moderno, el piloto pide un giro y ellos lo buscan:
 * sueltos, mantienen la altura con las alas niveladas. Pero solo tienen el aire para empujar, así que
 * despacio apenas responden.
 */
export function stickTorque(
  body: DynamicBody,
  frame: Transform,
  driver: DriverInput,
  { levers: own, area, angle, air, velocity, altitude, gravity, moment }: FlightState,
): Vec3 {
  const levers = own ?? LEVER;
  const ahead = rotate(frame.rotation, [0, 0, -1]);
  const up = rotate(frame.rotation, [0, 1, 0]);
  const right = rotate(frame.rotation, [1, 0, 0]);
  const forward = dot(velocity, ahead);
  if (forward < SLOWEST || area === 0) return [0, 0, 0];
  const speed = Math.hypot(...velocity);
  const grip = 0.5 * air * forward * forward * area;

  const nose = Math.asin(clamp(ahead[1], -1, 1));
  const climb = Math.asin(clamp(velocity[1] / speed, -1, 1));
  const stick = Number(driver.brake) - Number(driver.dive);
  const { aim, stick: lever } = driver;
  // Positiva con el ala derecha abajo.
  const level = cross(ahead, [0, 1, 0]);
  const bank = Math.atan2(-right[1], dot(right, level) / Math.max(Math.hypot(...level), 1e-6));
  const isSteep = Math.abs(bank) > STEEP;
  const low = altitude < LOW && driver.forward > 0 ? CLIMB_OUT : 0;
  // Apuntando hacia abajo cerca del suelo, es que quiere aterrizar.
  const asked = aim && aim.pitch < -0.03 ? aim.pitch : Math.max(low, aim?.pitch ?? 0);
  const course = clamp(asked, -DEEPEST, STEEPEST);
  const eager = aim ? AIM_RESPONSE : 1.2;
  let pitching = clamp(eager * (course - climb), -PITCH_RATE, PITCH_RATE);
  if (lever) {
    pitching = clamp(AIM_RESPONSE * (lever.held - climb), -PITCH_RATE, PITCH_RATE);
    if (isSteep) pitching = 0;
    if (lever.pitch !== 0) pitching = lever.pitch * STICK_PITCH;
  }
  // Sueltos, bajan el morro antes de que el ala entre en pérdida.
  const excess = angle - STALL * CAUTIOUS;
  if (excess > 0) pitching = Math.min(pitching, -3 * excess);
  if (lever && -angle > STALL * CAUTIOUS) pitching = Math.max(pitching, 0);
  if (!lever && stick > 0) pitching = Math.min(PITCH_RATE, 3 * (STEEPEST - nose));
  if (!lever && stick < 0) pitching = Math.max(-PITCH_RATE, -3 * (DEEPEST + nose));

  const share = (value: number, [low, high]: readonly [number, number]) =>
    clamp((value - low) / (high - low), 0, 1);
  const haste = own ? share(forward, QUICK) * share(altitude, ROOMY) : 0;
  const most = BANK + (STEEP_BANK - BANK) * haste;
  const leaning =
    aim && driver.turn === 0
      ? bankTowards(aim.yaw - bearingOf(velocity).yaw, speed, gravity, most)
      : driver.turn * most;
  let rolling = clamp(2.5 * (leaning - bank), -1.5, 1.5);
  // Con palanca se pide a qué ritmo alabea; centrada, se queda como está.
  if (lever && (lever.roll !== 0 || Math.abs(bank) > NEARLY_LEVEL))
    rolling = lever.roll * STICK_ROLL;
  // Al inclinarse, el ala tira hacia ese lado; el timón apunta el morro hacia donde va.
  const slip = Math.asin(clamp(dot(velocity, right) / speed, -1, 1));
  const banked = lever && isSteep ? 0 : Math.tan(clamp(bank, -1.2, 1.2));
  const pedals = lever?.yaw ?? 0;
  // Pisando el timón se deja resbalar.
  const turning =
    -(gravity * banked) / speed - (pedals === 0 ? 1.5 : 0.5) * slip - pedals * STICK_YAW;

  const wanted = add(add(scale(right, pitching), scale(ahead, rolling)), scale([0, 1, 0], turning));
  const lacking = subtract(wanted, body.angularVelocity);
  return [
    [right, levers.pitch],
    [ahead, levers.roll],
    [up, levers.yaw],
  ].reduce<Vec3>(
    (sum, [axis, lever]) => {
      const along = axis as Vec3;
      const inertia = body.inertiaAround(along, body.center);
      const asked = inertia * RESPONSE * dot(lacking, along) - dot(moment, along);
      const limit = grip * (lever as number);
      return add(sum, scale(along, clamp(asked, -limit, limit)));
    },
    [0, 0, 0],
  );
}
