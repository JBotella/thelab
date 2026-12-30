import { clamp } from '@/core/math';
import type { PlayerIntent } from '@/game/player/Player';
import { moveGas, type Flown } from './FlightControls';

/** s que tarda la palanca en volver casi al centro al dejar quieto el ratón. */
const SPRING = 0.3;
/** Desde aquí se da por centrada. */
const CENTRED = 0.05;
/** Gas y m con los que, recién despegado, sigue subiendo un poco: y con cuánta pendiente, en rad. */
const PUSHING = 0.5;
const CLIMB_OUT = 0.06;

/**
 * Mandos de un simulador: el ratón es la palanca, que vuelve sola al centro. Adelante baja el morro y
 * atrás lo sube; a los lados, alabea. Centrada, el avión sigue como estaba. El gas se queda puesto.
 */
export class StickControls {
  isActive = false;
  gas = 0;
  /** De -1 a 1: alabeo a la derecha, y morro arriba. */
  x = 0;
  y = 0;
  /** rad de pendiente que mantiene con la palanca centrada. */
  private held: number | null = null;

  start(): void {
    this.isActive = true;
  }

  stop(): void {
    this.isActive = false;
    this.gas = this.x = this.y = 0;
    this.held = null;
  }

  /** Lo que se mueve el ratón: a la derecha, y hacia uno. */
  push(right: number, back: number): void {
    this.x = clamp(this.x + right, -1, 1);
    this.y = clamp(this.y + back, -1, 1);
  }

  step(dt: number, intent: PlayerIntent, flown: Flown, rudder: number): PlayerIntent {
    const { forward, strafe } = intent;
    this.gas = moveGas(this.gas, forward, dt);
    const isDown = flown.grounded > 0;
    const isCentred = Math.abs(this.y) < CENTRED;
    if (isDown || !isCentred) this.held = isDown ? CLIMB_OUT : null;
    else this.held ??= flown.course.pitch;
    // Sin gas no puede mantener la subida del despegue.
    if (isDown && this.gas < PUSHING) this.held = null;
    const stick = {
      pitch: isCentred ? 0 : this.y,
      roll: clamp((Math.abs(this.x) < CENTRED ? 0 : this.x) + strafe, -1, 1),
      yaw: rudder,
      held: this.held ?? 0,
    };
    const back = Math.exp(-dt / SPRING);
    this.x *= back;
    this.y *= back;
    return {
      ...intent,
      // Con el gas cerrado y en el suelo, la tecla de atrás frena.
      forward: this.gas > 0 ? this.gas : isDown ? Math.min(0, forward) : 0,
      // En el suelo gira la rueda de delante.
      strafe: rudder || strafe,
      dive: false,
      stick,
    };
  }
}
