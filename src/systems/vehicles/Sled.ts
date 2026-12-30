import { clamp, compose, dot, rotate, ZERO, type Transform } from '@/core/math';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import {
  fitsRail,
  RAIL,
  railEnd,
  railNear,
  RAILS,
  SLED_SIZE,
  sledHeight,
  type Rail,
} from '@/entities/mechanics/sled';
import type { VehicleModel } from '@/entities/types';
import { machDrag } from './sonic';
import type { DriverInput, VehicleReading } from './Vehicle';

const GRAVITY = 9.81;
/** Acero sobre acero: resistencia a rodar, y lo que agarran los frenos de mano. */
const ROLLING = 0.004;
const BRAKE = 0.6;
/** m² por su coeficiente: casi 1 m² de frente, pero en punta y con el aire bien guiado. */
const SLEEK = 0.2;
/** m/s y m/s² con los que se mueve sola, para colocarla. */
const SHUNT = 3;
const SHUNT_PUSH = 1;
/** Lo mínimo que frena la zona de frenado, en m/s². */
const LEAST = 3;
/** m que quedan hasta el tope cuando se para. */
const SPARE = 6;
/** m/s a los que una que va sola, ya sin empuje, se para para no tardar. */
const LAZY = 12;
/** z de más atrás a la que llega. */
const SLED_LEAST = RAIL.from + 2;
/** s que tienen los cohetes para echar a andar. */
const STARTS = 0.5;
/** s en los que se promedian las g, y m/s por debajo de los que está parada. */
const SMOOTH = 0.05;
const RESTED = 0.2;
/** m y parte del coseno que puede estar desviada para contar como puesta en la vía. */
const OFF = 0.06;

/** km/h que se cronometran desde parada, y m a los que se mide el paso. */
export const PACES = [100, 200, 300, 400, 500, 1000, 2000, 5000, 10_000] as const;
export const SPLITS = [100, 400, 1000, 2000, 4000, 8000] as const;
/** Puntos de la gráfica, como mucho, y s entre dos al empezar. */
const SAMPLES = 160;
const EVERY = 0.05;

/** Paso por un punto: a los s desde la salida, y a qué m/s. */
export interface Mark {
  readonly at: number;
  readonly time: number;
  readonly speed: number;
}
/** s, m/s y g. */
export type Sample = readonly [time: number, speed: number, pull: number];

/** Una prueba, desde que se encienden los cohetes. */
export interface SledReading {
  readonly state: 'ready' | 'running' | 'done';
  /** Está puesta en los raíles. */
  readonly onRails: boolean;
  /** m recorridos desde la salida de la vía, y los que quedan hasta el tope. */
  readonly along: number;
  readonly left: number;
  readonly speed: number;
  /** Veces la velocidad del sonido; 0 sin aire. */
  readonly mach: number;
  /** s de la prueba, y m/s como mucho. */
  readonly time: number;
  readonly top: number;
  /** g de ahora, y lo más que ha acelerado y frenado. */
  readonly pull: number;
  readonly push: number;
  readonly braking: number;
  /** m recorridos en la prueba, y s que han empujado los cohetes. */
  readonly covered: number;
  readonly burn: number;
  /** Cuándo pasó por cada velocidad, en km/h, y por cada distancia, en m. */
  readonly paces: readonly Mark[];
  readonly splits: readonly Mark[];
  readonly curve: readonly Sample[];
  /** La vía la está frenando. */
  readonly slowing: boolean;
}

/** Está puesta en la vía, mirando hacia el final. */
export function isOnRail({ position, rotation }: Transform, size: number): boolean {
  return (
    fitsRail(size) &&
    railNear(position, OFF) !== null &&
    Math.abs(position[1] - sledHeight(size)) < OFF &&
    rotate(rotation, [0, 0, -1])[2] > 0.999
  );
}

/**
 * Vagoneta de cohetes. Sus zapatas abrazan los raíles: solo puede ir a lo largo de ellos. Al final,
 * la vía la frena, tanto más cuanto más deprisa llega, y se para antes del tope.
 */
export class Sled {
  driver: DriverInput | null = null;
  lifted = false;
  winged = false;
  /** Con los motores encendidos. Los apagan la zona de frenado y el freno. */
  launched = false;
  private readonly onRails: boolean;
  private readonly rail: Rail;
  private distance = 0;
  private roll = 0;
  private before: number | null = null;
  /** z en el paso anterior. */
  private at = 0;
  /** m/s² a los que frena la vía; null fuera de la zona. */
  private stopping: number | null = null;
  private run = {
    state: 'ready' as SledReading['state'],
    ...{ time: 0, top: 0, push: 0, braking: 0, covered: 0, burn: 0 },
    paces: [] as readonly Mark[],
    splits: [] as readonly Mark[],
    curve: [] as readonly Sample[],
  };
  private every = EVERY;
  /** Le queda algún cohete que pueda empujar. */
  loaded = false;
  /** Sus cohetes empujan ahora. */
  pushing = false;
  private pull = 0;
  /** m/s a los que va el sonido; sin aire no hay. */
  private sound = Infinity;

  constructor(
    private readonly model: VehicleModel,
    private readonly body: DynamicBody,
    private readonly offset: Transform,
    private readonly size: number,
  ) {
    this.onRails = isOnRail(this.frame, size);
    this.rail = railNear(this.frame.position, OFF) ?? RAILS[0];
    if (this.onRails) body.slideAlongZ();
    this.at = this.frame.position[2];
  }

  private get frame(): Transform {
    return compose(this.body.poseAt(1), this.offset);
  }

  private get speed(): number {
    return dot(this.body.velocity, rotate(this.frame.rotation, [0, 0, -1]));
  }

  private get mach(): number {
    return Math.abs(this.speed) / this.sound;
  }

  get reading(): VehicleReading {
    const { speed, distance, roll, model, onRails } = this;
    return {
      speed,
      distance,
      used: 0,
      energy: 0,
      burning: 0,
      watts: 0,
      motors: [],
      spin: 0,
      grounded: onRails ? model.wheels.length : 0,
      wheels: model.wheels.map(() => ({ lift: 0, steer: 0, roll })),
    };
  }

  get trial(): SledReading {
    const z = this.frame.position[2];
    return {
      ...this.run,
      onRails: this.onRails,
      along: z - RAIL.from,
      left: railEnd(this.rail) - z,
      speed: this.speed,
      mach: this.mach,
      pull: this.pull / GRAVITY,
      slowing: this.stopping !== null && Math.abs(this.speed) > RESTED,
    };
  }

  step(dt: number, _physics: unknown, friction: number, air: number, sound = Infinity): void {
    this.sound = air > 0 ? sound : Infinity;
    if (!this.onRails) return;
    const { body, driver } = this;
    if (driver?.boost && this.loaded && this.stopping === null) this.launched = true;
    const speed = body.velocity[2];
    const z = this.frame.position[2];
    this.measure(dt, speed, z);
    this.at = z;
    this.distance += Math.abs(speed) * dt;
    this.roll += (speed / this.model.wheels[0]!.radius) * dt;

    const wanted = driver?.forward ?? 0;
    const isSpent = this.run.burn > 0 && !this.pushing && speed < LAZY;
    // En la zona de frenado ya la para la vía.
    const isLoose = !this.launched && (this.stopping === null || this.run.burn === 0);
    const isBraking = driver
      ? driver.brake || (wanted !== 0 && wanted * speed < -RESTED)
      : isLoose || isSpent;
    if (this.stopping !== null || (driver && isBraking)) this.launched = false;
    let next = speed;
    // Un motor pequeño la mueve despacio, para colocarla.
    if (wanted !== 0 && !isBraking && wanted * speed < SHUNT)
      next += clamp(wanted * SHUNT - speed, -SHUNT_PUSH * dt, SHUNT_PUSH * dt);
    const slowing = (isBraking ? BRAKE * friction : ROLLING) * GRAVITY * dt;
    next -= clamp(next, -slowing, slowing);
    const area = SLEEK * (this.size / SLED_SIZE) ** 2;
    next -= (0.5 * air * machDrag(this.mach) * area * next * Math.abs(next) * dt) / body.mass;
    next = this.arrest(next, dt);
    if (next !== speed) body.addVelocity([0, 0, next - speed], ZERO);
  }

  /** La zona de frenado y los dos topes. */
  private arrest(speed: number, dt: number): number {
    const z = this.frame.position[2];
    if (z < SLED_LEAST) return Math.max(0, speed);
    const { braking } = this.rail;
    const left = railEnd(this.rail) - SPARE - z;
    if (left > braking - SPARE) {
      this.stopping = null;
      // Tan deprisa que en un paso cruzaría media zona: que no se la salte.
      return Math.min(speed, (left - braking / 2) / dt);
    }
    if (left <= 0) return Math.min(0, speed);
    this.stopping ??= Math.max(LEAST, speed ** 2 / (2 * left));
    return Math.min(speed, Math.sqrt(2 * this.stopping * left), left / dt);
  }

  private measure(dt: number, speed: number, z: number): void {
    const before = this.before ?? speed;
    const change = (speed - before) / dt;
    this.before = speed;
    this.pull += (change - this.pull) * Math.min(1, dt / SMOOTH);
    const { run } = this;
    if (run.state === 'ready' && this.launched) run.state = 'running';
    if (run.state !== 'running') return;
    const start = { time: run.time, covered: run.covered };
    run.time += dt;
    run.covered += Math.abs(z - this.at);
    if (this.pushing) run.burn += dt;
    // La parte del paso en la que se cruza cada marca.
    const mark = (at: number, share: number): Mark => ({
      at,
      time: start.time + dt * share,
      speed: before + (speed - before) * share,
    });
    // Con mucho empuje se cruzan varias en un solo paso.
    for (const pace of PACES.slice(run.paces.length)) {
      if (speed * 3.6 < pace) break;
      const share = (pace / 3.6 - before) / Math.max(speed - before, 1e-9);
      run.paces = [...run.paces, mark(pace, clamp(share, 0, 1))];
    }
    for (const split of SPLITS.slice(run.splits.length)) {
      if (run.covered < split) break;
      const share = (split - start.covered) / Math.max(run.covered - start.covered, 1e-9);
      run.splits = [...run.splits, mark(split, clamp(share, 0, 1))];
    }
    if (run.time >= (run.curve.at(-1)?.[0] ?? -1) + this.every) {
      run.curve = [...run.curve, [run.time, speed, this.pull / GRAVITY] as const];
      if (run.curve.length > SAMPLES) {
        run.curve = run.curve.filter((_, i) => i % 2 === 0);
        this.every *= 2;
      }
    }
    run.top = Math.max(run.top, speed);
    run.push = Math.max(run.push, this.pull / GRAVITY);
    run.braking = Math.max(run.braking, -this.pull / GRAVITY);
    // Ya ha corrido y se ha parado.
    if (Math.abs(speed) < RESTED && !this.pushing && run.time > STARTS) {
      run.state = 'done';
      this.launched = false;
    }
  }
}
