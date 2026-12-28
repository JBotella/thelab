import type { Vec3 } from '@/core/math';

/** Rampa y pista de aterrizaje, a lo largo de z. */
export interface JumpTrack {
  readonly x: number;
  readonly halfWidth: number;
  /** z en la que acaba la rampa, y m que mide. */
  readonly lip: number;
  readonly ramp: number;
}

export interface JumpMoment {
  readonly position: Vec3;
  /** Ninguna rueda toca nada. */
  readonly airborne: boolean;
  /** m/s */
  readonly speed: number;
  /** De pie: 1; de lado, 0; boca abajo, −1. */
  readonly upright: number;
}

export interface JumpReading {
  /** `checking`: acaba de caer, y aún puede volcar. */
  readonly state: 'ready' | 'air' | 'checking' | 'done';
  /** m hasta la rampa; negativos, si ya ha pasado. */
  readonly left: number;
  /** m desde el borde de la rampa, s en el aire y m que ha subido sobre el suelo. */
  readonly distance: number;
  readonly time: number;
  readonly height: number;
  /** m/s al salir. */
  readonly speed: number;
  /** Ha caído de pie y así se ha quedado; null si aún no se sabe. */
  readonly clean: boolean | null;
}

/** m que baja del centro de un coche parado al suelo. */
const RIDE = 0.45;
/** m tras el borde en los que la cola aún puede rozar la rampa. */
const CLEAR = 8;
/** m que hay que volar para que cuente, y s que se espera a ver si vuelca. */
const LEAST = 3;
const SETTLES = 2;
const STANDS = 0.7;
/** m/s que solo se ganan hacia arriba en un paso si se choca con algo, aunque no sea con las ruedas. */
const KNOCK = 1.5;

const READY = { state: 'ready', distance: 0, time: 0, height: 0, speed: 0, clean: null } as const;

/** Mide un salto: empieza al dejar la rampa y acaba al tocar algo. */
export class Jump {
  private run: Omit<JumpReading, 'left'> = READY;
  private left: number | null = null;
  private settling = 0;
  /** Altura y m/s hacia arriba en el paso anterior. */
  private last = { y: 0, rising: 0 };

  constructor(private readonly track: JumpTrack) {}

  get reading(): JumpReading | null {
    return this.left === null ? null : { ...this.run, left: this.left };
  }

  reset(): void {
    this.run = READY;
    this.left = null;
  }

  step(dt: number, { position, airborne, speed, upright }: JumpMoment): void {
    const [x, y, z] = position;
    const { lip, ramp, halfWidth, x: center } = this.track;
    const beyond = z - lip;
    this.left = -beyond - ramp;
    if (this.left > 0) this.run = READY;
    const rising = (y - this.last.y) / dt;
    const isHit = rising - this.last.rising > KNOCK;
    this.last = { y, rising };
    const { run } = this;
    if (run.state === 'ready') {
      const isAtLip = beyond > -1 && beyond < CLEAR && Math.abs(x - center) < halfWidth;
      if (isAtLip && airborne) this.run = { ...READY, state: 'air', speed, height: y - RIDE };
      return;
    }
    if (run.state === 'air') {
      const distance = Math.hypot(Math.max(0, beyond), x - center);
      const moved = { ...run, distance, height: Math.max(run.height, y - RIDE) };
      const isDown = beyond < CLEAR ? y < RIDE + 0.1 : !airborne || isHit || y < RIDE;
      if (!isDown) {
        this.run = { ...moved, time: run.time + dt };
        return;
      }
      this.settling = 0;
      this.run = distance < LEAST ? READY : { ...moved, state: 'checking' };
      return;
    }
    if (run.state === 'checking') {
      this.settling += dt;
      if (this.settling >= SETTLES) this.run = { ...run, state: 'done', clean: upright > STANDS };
    }
  }
}
