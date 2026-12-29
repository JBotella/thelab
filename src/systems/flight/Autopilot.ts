import {
  add,
  clamp,
  cross,
  dampFactor,
  dot,
  rotate,
  scale,
  subtract,
  type Transform,
  type Vec3,
} from '@/core/math';
import { shareThrust, type RotorSite } from './allocation';

/** Lo que pide quien pilota, de -1 a 1. */
export interface FlightCommand {
  /** Adelante, a la derecha, hacia arriba y girar a la derecha. */
  readonly forward: number;
  readonly side: number;
  readonly climb: number;
  readonly turn: number;
}

/** Cómo está lo que vuela en este paso. */
export interface Craft {
  /** Mira hacia su -Z, y su +Y es arriba. */
  readonly frame: Transform;
  readonly center: Vec3;
  readonly velocity: Vec3;
  readonly spin: Vec3;
  readonly mass: number;
  /** m/s² */
  readonly gravity: number;
  /** m hasta lo que tiene debajo. */
  readonly clearance: number;
  /** Se apoya en algo que tiene debajo. */
  readonly touching: boolean;
  /** N que le dan ahora sus rotores. */
  readonly push: Vec3;
  inertiaAround(axis: Vec3): number;
}

const UP: Vec3 = [0, 1, 0];
/** m/s de lado, subiendo y bajando; y al bajar ya cerca del suelo, a menos de `LOW` m. */
const CRUISE = 9;
const RISE = 3;
const SINK = 2.5;
const TOUCHDOWN = 0.6;
const LOW = 1.8;
/** rad/s */
const YAW_RATE = 1.8;
/** rad que se inclina como mucho. */
const STEEPEST = 0.55;
/** 1/s: lo que insiste en su sitio y en su velocidad. */
const HOLD = 1.2;
const PACE = 2.4;
/** s que tarda en notar un tirón de fuera. */
const NOTICE = 0.35;
/** m/s² que contrarresta de lado y hacia arriba: contra una cuerda tirante no se puede ganar. */
const SIDE_PULL = 4;
const DOWN_PULL = 15;
/** 1/s² y 1/s con los que se endereza. */
const STIFFNESS = 60;
const DAMPING = 14;
const TURNING = 5;
/** m/s por debajo de los que se da por parado y se queda ahí. */
const STILL = 0.4;
/** s apoyado en el suelo, sin bajar ya, para parar los rotores; y m/s que aún es no bajar. */
const SETTLED = 0.4;
const LANDED = 0.2;
/** Parte de su peso que sostienen, como mucho, los rotores de lo que ya se ha posado. */
const RESTING = 0.7;
/** Parte de todo su gas que sube o baja en un segundo, en manual. */
const THROTTLE_RATE = 0.4;

const flat = ([x, , z]: Vec3): Vec3 => [x, 0, z];

/**
 * Controladora de vuelo. Un dron no se sostiene solo: muchas veces por segundo mira cómo está y
 * reparte la fuerza entre sus rotores. Para ir hacia un lado, se inclina hacia él.
 */
export class Autopilot {
  isFlying = false;
  /** N que pide a cada rotor. */
  thrusts: number[] = [];
  /** Donde se queda quieto, y hacia dónde mira, en rad; null mientras se mueve. */
  private spot: Vec3 | null = null;
  private height: number | null = null;
  private course: number | null = null;
  /**
   * m/s² con los que contrarresta lo que tira de él: el viento, una carga o una cuerda. Se mide en
   * cada momento, y no se acumula: si no, atado seguiría empujando hacia arriba al pedirle que baje.
   */
  private trim: Vec3 = [0, 0, 0];
  private before: Vec3 | null = null;
  private grounded = 0;
  /** Parte de todo su empuje, en manual. */
  private throttle: number | null = null;

  /** `command`: null si nadie lo pilota, y entonces se posa. `manual`: sin ayuda. */
  step(
    dt: number,
    craft: Craft,
    rotors: readonly RotorSite[],
    command: FlightCommand | null,
    manual: boolean,
  ): void {
    const { frame, velocity, mass, gravity } = craft;
    const up = rotate(frame.rotation, UP);
    const most = rotors.reduce(
      (sum, rotor) => sum + rotor.most * Math.max(0, dot(rotor.axis, up)),
      0,
    );
    if (!this.isFlying) {
      this.thrusts = rotors.map(() => 0);
      if (!command || command.climb <= 0 || most === 0) return;
      this.takeOff();
    }
    const { climb, turn, forward, side } = command ?? { climb: -1, turn: 0, forward: 0, side: 0 };
    // Rozar una viga mientras aún se empuja hacia arriba no es haberse posado.
    const isResting = craft.push[1] < mass * gravity * RESTING;
    const isStill = craft.touching && isResting && Math.abs(velocity[1]) < LANDED;
    this.grounded = isStill && climb <= 0 ? this.grounded + dt : 0;
    this.feel(dt, craft);
    if (this.grounded > SETTLED && (climb < 0 || manual)) {
      this.isFlying = false;
      this.thrusts = rotors.map(() => 0);
      return;
    }

    const nose = flat(rotate(frame.rotation, [0, 0, -1]));
    const ahead = scale(nose, 1 / Math.max(Math.hypot(...nose), 1e-6));
    const right = cross(ahead, UP);
    const asked = add(scale(ahead, forward), scale(right, side));
    const wanted = scale(asked, 1 / Math.max(1, Math.hypot(...asked)));

    let goal: Vec3;
    let lift: number;
    if (manual && command) {
      this.throttle ??= clamp((mass * gravity) / Math.max(most, 1e-6), 0, 1);
      this.throttle = clamp(this.throttle + climb * THROTTLE_RATE * dt, 0, 1);
      [this.spot, this.height] = [null, null];
      goal = add(UP, scale(wanted, Math.tan(STEEPEST)));
      lift = this.throttle * most;
    } else {
      this.throttle = null;
      const pace = this.paceFor(craft, wanted, climb);
      const lacking = subtract(pace, velocity);
      const push = add(scale(lacking, PACE), this.trim);
      const vertical = Math.max(gravity * 0.3, gravity + push[1]);
      const sideways = flat(push);
      const steep = Math.hypot(...sideways) / (vertical * Math.tan(STEEPEST));
      goal = add([0, vertical, 0], scale(sideways, 1 / Math.max(1, steep)));
      lift = mass * dot(goal, up);
    }

    const level = scale(goal, 1 / Math.hypot(...goal));
    const lean = cross(up, level);
    const sine = Math.hypot(...lean);
    const angle = Math.atan2(sine, dot(up, level));
    // Boca abajo del todo no hay un lado mejor que otro.
    const axis = sine > 1e-6 ? scale(lean, 1 / sine) : rotate(frame.rotation, [1, 0, 0]);
    const yawing = dot(craft.spin, up);
    const tipping = subtract(craft.spin, scale(up, yawing));
    const righting = subtract(scale(axis, STIFFNESS * angle), scale(tipping, DAMPING));
    const size = Math.hypot(...righting);
    const along = size > 1e-9 ? scale(righting, 1 / size) : axis;
    const heading = Math.atan2(-ahead[0], -ahead[2]);
    const turning = this.turnFor(heading, turn) - yawing;
    const torque = add(
      scale(along, size * craft.inertiaAround(along)),
      scale(up, TURNING * turning * craft.inertiaAround(up)),
    );
    this.thrusts = shareThrust(rotors, up, Math.max(0, lift), torque);
  }

  private takeOff(): void {
    this.isFlying = true;
    this.grounded = 0;
    [this.spot, this.height, this.course, this.throttle] = [null, null, null, null];
    this.trim = [0, 0, 0];
    this.before = null;
  }

  /** Lo que se mueve de más o de menos, respecto a lo que empujan sus rotores, es de fuera. */
  private feel(dt: number, { velocity, push, mass, gravity }: Craft): void {
    const { before } = this;
    this.before = velocity;
    if (!before) return;
    const gained = scale(subtract(velocity, before), 1 / dt);
    const own = add(scale(push, 1 / mass), [0, -gravity, 0]);
    const missing = subtract(subtract(own, gained), this.trim);
    const felt = add(this.trim, scale(missing, dampFactor(1 / NOTICE, dt)));
    const sideways = flat(felt);
    const share = Math.min(1, SIDE_PULL / Math.max(Math.hypot(...sideways), 1e-6));
    this.trim = add(scale(sideways, share), [0, clamp(felt[1], -DOWN_PULL, DOWN_PULL), 0]);
  }

  /** m/s a los que ha de ir: los que se piden o, sin tocar nada, los que lo dejan donde estaba. */
  private paceFor({ center, velocity, clearance }: Craft, wanted: Vec3, climb: number): Vec3 {
    let pace = scale(wanted, CRUISE);
    if (Math.hypot(...wanted) > 0) this.spot = null;
    else {
      if (!this.spot && Math.hypot(...flat(velocity)) < STILL) this.spot = center;
      if (this.spot) pace = scale(flat(subtract(this.spot, center)), HOLD);
    }
    let rising = climb > 0 ? RISE * climb : (clearance < LOW ? TOUCHDOWN : SINK) * climb;
    if (climb !== 0) this.height = null;
    else {
      if (this.height === null && Math.abs(velocity[1]) < STILL) this.height = center[1];
      if (this.height !== null) rising = clamp(HOLD * (this.height - center[1]), -SINK, RISE);
    }
    const speed = Math.hypot(...pace);
    return add(scale(pace, Math.min(1, CRUISE / Math.max(speed, 1e-6))), [0, rising, 0]);
  }

  /** rad/s, positivos hacia la izquierda. */
  private turnFor(heading: number, turn: number): number {
    if (turn !== 0) {
      this.course = null;
      return -turn * YAW_RATE;
    }
    this.course ??= heading;
    const off = this.course - heading;
    return clamp(2 * Math.atan2(Math.sin(off), Math.cos(off)), -YAW_RATE, YAW_RATE);
  }
}
