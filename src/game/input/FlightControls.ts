import { clamp, dampFactor } from '@/core/math';
import type { PlayerIntent } from '@/game/player/Player';
import { shortest, type Bearing } from '@/systems/flight/aim';

/** Cómo va lo que se pilota. */
export interface Flown {
  /** Un avión lleva palanca de gas también en el suelo; un coche con alas, solo mientras vuela. */
  readonly isPlane: boolean;
  readonly grounded: number;
  /** m hasta el suelo. */
  readonly altitude: number;
  /** Hacia dónde va o, casi parado, hacia dónde apunta. */
  readonly course: Bearing;
}

/** Partes del gas que cambia la palanca en un segundo. */
const OPENS = 0.7;
const CLOSES = 1;
/** m a partir de los que un coche con alas se lleva como un avión. */
const AIRBORNE = 1.5;
/** 1/s con lo que la vista acompaña al avión mientras se lleva con el teclado. */
const FOLLOWS = 5;
/** rad que se puede apuntar a un lado de su rumbo: más allá, su propia ala tapa la vista. */
const CONE = 0.8;
/** rad a los que se puede apuntar hacia abajo y hacia arriba. */
const LOWEST = -0.7;
const HIGHEST = 0.45;

/** Palanca de gas tras `dt` s de moverla hacia delante o hacia atrás. */
export const moveGas = (gas: number, forward: number, dt: number) =>
  clamp(gas + forward * dt * (forward > 0 ? OPENS : CLOSES), 0, 1);

/**
 * Mandos de vuelo con el ratón: el gas se queda donde se deja, y el avión va hacia donde se mira. La
 * vista es entonces respecto al mundo, no a la cabina. Las teclas mandan mientras se pulsan.
 */
export class FlightControls {
  isActive = false;
  /** De 0 a 1. */
  gas = 0;
  /** Adónde va mientras se mira alrededor. */
  private kept: Bearing | null = null;

  /** Si el ratón ha de llevarlo ahora. `flown`: null si no va en nada con alas. */
  wants(flown: Flown | null): boolean {
    if (!flown) return false;
    if (flown.isPlane) return true;
    return flown.grounded === 0 && (this.isActive || flown.altitude > AIRBORNE);
  }

  start(flown: Flown, forward: number): void {
    this.isActive = true;
    this.kept = null;
    this.gas = flown.grounded === 0 ? Math.max(0, forward) : 0;
  }

  stop(): void {
    this.isActive = false;
    this.kept = null;
    this.gas = 0;
  }

  /** Lo que se pide al avión. Mueve `view` con él si lo llevan las teclas. */
  step(
    dt: number,
    intent: PlayerIntent,
    flown: Flown,
    view: { yaw: number; pitch: number },
    isLooking: boolean,
  ): PlayerIntent {
    const { forward, strafe, jump, dive } = intent;
    this.gas = moveGas(this.gas, forward, dt);
    if (isLooking) this.kept ??= { yaw: view.yaw, pitch: view.pitch };
    else if (this.kept) {
      [view.yaw, view.pitch] = [this.kept.yaw, this.kept.pitch];
      this.kept = null;
    }
    const aim = this.kept ? { ...this.kept } : view;
    const part = dampFactor(FOLLOWS, dt);
    if (strafe !== 0) aim.yaw += shortest(flown.course.yaw - aim.yaw) * part;
    // En el suelo, esas teclas son el freno y nada.
    if (flown.grounded === 0 && jump !== (dive === true))
      aim.pitch += (flown.course.pitch - aim.pitch) * part;
    if (this.kept) this.kept = aim;
    const off = shortest(aim.yaw - flown.course.yaw);
    aim.yaw += clamp(off, -CONE, CONE) - off;
    aim.pitch = clamp(aim.pitch, LOWEST, HIGHEST);
    // Con el gas cerrado y en el suelo, la tecla de atrás frena.
    const back = forward < 0 && flown.grounded > 0 ? forward : 0;
    return {
      ...intent,
      forward: this.gas > 0 ? this.gas : back,
      aim: { yaw: aim.yaw, pitch: aim.pitch },
    };
  }
}
