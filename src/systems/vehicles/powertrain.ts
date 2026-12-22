import type { Circuit } from '@/systems/electricity/Circuit';
import type { CombustionEngine } from '@/systems/engines/CombustionEngine';

/** Lo que se le pide a un motor en este paso. */
export interface Demand {
  /** De 0 a 1. */
  readonly throttle: number;
  readonly braking: boolean;
  /** Hay alguien al volante: el de gasolina está arrancado. */
  readonly manned: boolean;
  /** kg/m³ */
  readonly air: number;
}

/** Lo que gasta un motor ahora. */
export interface MotorUse {
  /** rad/s */
  readonly spin: number;
  /** L/s de gasolina. */
  readonly burning: number;
  /** W que toma de la batería; negativos, los que le devuelve al frenar. */
  readonly watts: number;
}

/** Un motor puesto en un coche. */
export interface Powertrain {
  readonly kind: 'petrol' | 'electric';
  /** rad/s a los que gira como mucho. */
  readonly topSpin: number;
  readonly use: MotorUse;
  /**
   * N·m que da su eje, que las ruedas llevan a `turning` rad/s: positivo si empuja, negativo si
   * frena.
   */
  run(dt: number, demand: Demand, turning: number): number;
}

/** Acelerador al ralentí. */
const IDLE = 0.2;

export class PetrolTrain implements Powertrain {
  readonly kind = 'petrol';

  constructor(
    private readonly engine: CombustionEngine,
    readonly topSpin: number,
  ) {}

  get use(): MotorUse {
    const { burning, speed } = this.engine.reading;
    return { spin: speed, burning, watts: 0 };
  }

  run(dt: number, { throttle, manned, air }: Demand, turning: number): number {
    const idling = IDLE * this.topSpin;
    // Por debajo del ralentí, el embrague patina: el motor gira más que las ruedas.
    const spin = manned ? Math.max(turning, idling) : 0;
    this.engine.step(dt, manned ? Math.max(throttle, IDLE) : 0, spin, air);
    if (!manned) return 0;
    const { speed, gain } = this.engine.command;
    const torque = gain * (speed - spin);
    return torque < 0 && turning < idling ? 0 : torque;
  }
}

/** Partes de su par máximo que da a fondo, y con las que frena al levantar el pie y al frenar. */
const FULL = 0.25;
const COASTING = 0.03;
const BRAKING = 0.2;

/** Con un regulador entre la batería y el motor. Al frenar hace de generador y la recarga. */
export class ElectricTrain implements Powertrain {
  readonly kind = 'electric';
  private spin = 0;

  constructor(
    private readonly circuit: Circuit,
    private readonly id: string,
    readonly topSpin: number,
  ) {
    // Con el regulador desde el primer paso: directo a la batería, daría un tirón.
    circuit.driveMotor(id, 0, 0);
  }

  get use(): MotorUse {
    const reading = this.circuit.readingOf(this.id);
    const watts = reading ? reading.voltage * reading.current : 0;
    return { spin: this.spin, burning: 0, watts };
  }

  run(_dt: number, { throttle, braking, manned }: Demand, turning: number): number {
    this.spin = turning;
    let effort = throttle * FULL;
    if (braking) effort = -BRAKING;
    else if (throttle === 0) effort = -COASTING;
    return this.circuit.driveMotor(this.id, manned ? effort : 0, turning);
  }
}
