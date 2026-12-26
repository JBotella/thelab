import type { PropellerModel } from '@/entities/types';

/** Empuje y potencia de una hélice corriente, sin avanzar: T = c · ρ · n² · D⁴ y P = c · ρ · n³ · D⁵. */
const THRUST = 0.12;
const POWER = 0.06;
/** Diámetros que avanza en una vuelta cuando ya no empuja. */
const PITCH = 1.1;
/** Parte del par que sigue pidiendo entonces: el roce de las palas. */
const IDLE_POWER = 0.2;
/** kg/m³ con los que da su potencia nominal. */
const NORMAL_AIR = 1.2;
const TURN = 2 * Math.PI;

/** rad/s a los que un motor de `power` vatios mueve una hélice de radio `radius`. */
export const ratedSpin = (power: number, radius: number) =>
  TURN * Math.cbrt(power / (POWER * NORMAL_AIR * (2 * radius) ** 5));

/** Hélice: echa aire hacia atrás, y el aire la empuja hacia delante. Sin aire no hace nada. */
export class Propeller {
  /** rad/s */
  spin = 0;
  /** rad que ha girado. */
  angle = 0;
  /** N que empuja, y N·m que le devuelve al motor. */
  thrust = 0;
  drag = 0;
  private readonly inertia: number;

  constructor({ radius }: PropellerModel) {
    this.inertia = 1.2 * radius ** 5 + 0.05 * radius ** 2;
  }

  /** `command`: hacia qué giro empuja el motor. `advance`: m/s a los que avanza por el aire. */
  step(
    dt: number,
    radius: number,
    command: { readonly speed: number; readonly gain: number },
    advance: number,
    air: number,
  ): void {
    const turns = this.spin / TURN;
    const diameter = 2 * radius;
    const pace = turns > 0.1 ? Math.max(0, advance) / (turns * diameter) / PITCH : 0;
    // Empujada por el aire más deprisa de lo que avanza, frena, pero poco.
    const bite = Math.max(-0.2, 1 - pace);
    this.thrust = THRUST * air * turns ** 2 * diameter ** 4 * bite;
    const share = IDLE_POWER + (1 - IDLE_POWER) * Math.max(0, bite);
    this.drag = (POWER * air * turns ** 2 * diameter ** 5 * share) / TURN;
    // Implícito en el motor, que tira muy fuerte de algo que pesa poco.
    const push = command.gain * (command.speed - this.spin) - this.drag;
    this.spin = Math.max(0, this.spin + (push * dt) / (this.inertia + command.gain * dt));
    this.angle = (this.angle + this.spin * dt) % TURN;
  }
}
