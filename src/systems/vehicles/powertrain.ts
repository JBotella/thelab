import { clamp } from '@/core/math';
import type { Circuit } from '@/systems/electricity/Circuit';
import type { CombustionEngine } from '@/systems/engines/CombustionEngine';

/** Lo que se le pide a un motor en este paso. */
export interface Demand {
  /** De 0 a 1. */
  readonly throttle: number;
  readonly braking: boolean;
  readonly reverse: boolean;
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
  readonly use: MotorUse;
  /**
   * N·m que llegan a las ruedas, de `radius` metros, que giran a `wheelSpin` rad/s: positivo si
   * empuja, negativo si frena. Cada motor lleva su cambio.
   */
  run(dt: number, demand: Demand, wheelSpin: number, radius: number): number;
}

/** m/s que daría en la primera marcha con el motor a tope. */
const FIRST_GEAR = 40 / 3.6;
/** Vueltas del motor por cada una de las ruedas, en la primera. */
const firstRatio = (topSpin: number, radius: number) => (topSpin * radius) / FIRST_GEAR;

/** Parte de sus rpm máximas a las que se queda sin acelerar. */
const IDLE = 0.2;
/** s que tarda en subir de cero a sus rpm máximas, y en bajar. */
const REV_UP = 0.8;
const REV_DOWN = 1.2;
/** Cuánto insiste en no pasarse de velocidad en marcha atrás, que solo tiene una marcha. */
const LIMITER = 8;

/**
 * Las rpm las manda el acelerador, no las ruedas: a fondo sube hasta su máximo y al soltarlo baja al
 * ralentí. El cambio, sin escalones, y el embrague, que patina al salir, ponen el resto.
 */
export class PetrolTrain implements Powertrain {
  readonly kind = 'petrol';
  private spin = 0;

  constructor(
    private readonly engine: CombustionEngine,
    private readonly topSpin: number,
  ) {}

  get use(): MotorUse {
    const { burning, speed } = this.engine.reading;
    return { spin: speed, burning, watts: 0 };
  }

  run(dt: number, demand: Demand, wheelSpin: number, radius: number): number {
    const { throttle, reverse, manned, air } = demand;
    const { topSpin, engine } = this;
    const first = firstRatio(topSpin, radius);
    const inFirst = wheelSpin * first;
    let effort = throttle > 0 ? 1 : 0;
    if (reverse) effort *= clamp((LIMITER * (throttle * topSpin - inFirst)) / topSpin, 0, 1);
    const torque = engine.drive(dt, manned, this.spin, effort, air);
    const goal = engine.reading.running ? topSpin * Math.max(throttle, IDLE) : 0;
    const change = goal - this.spin;
    this.spin += clamp(change, (-topSpin * dt) / REV_DOWN, (topSpin * dt) / REV_UP);
    // La marcha más corta que no lo pasa de vueltas. Si ni en la primera lo alcanza, patina.
    const ratio = inFirst > this.spin ? this.spin / wheelSpin : first;
    if (torque > 0) return torque * ratio;
    return inFirst > this.spin && throttle === 0 ? -engine.friction * ratio : 0;
  }
}

/** Partes de su par máximo que da a fondo, y con las que frena al levantar el pie y al frenar. */
const FULL = 0.25;
const COASTING = 0.03;
const BRAKING = 0.2;
/** Parte de su giro máximo en la que lo mantiene el cambio: ahí da casi toda su potencia. */
const CRUISING = 0.8;

/** Con un regulador entre la batería y el motor. Al frenar hace de generador y la recarga. */
export class ElectricTrain implements Powertrain {
  readonly kind = 'electric';
  private spin = 0;

  constructor(
    private readonly circuit: Circuit,
    private readonly id: string,
    private readonly topSpin: number,
  ) {
    // Con el regulador desde el primer paso: directo a la batería, daría un tirón.
    circuit.driveMotor(id, 0, 0);
  }

  get use(): MotorUse {
    const reading = this.circuit.readingOf(this.id);
    const watts = reading ? reading.voltage * reading.current : 0;
    return { spin: this.spin, burning: 0, watts };
  }

  run(
    _dt: number,
    { throttle, braking, manned }: Demand,
    wheelSpin: number,
    radius: number,
  ): number {
    // Siempre engranado: gira con las ruedas, y el cambio alarga la marcha para que no se pase.
    const pace = Math.max(1, (wheelSpin * radius) / (FIRST_GEAR * CRUISING));
    const ratio = firstRatio(this.topSpin, radius) / pace;
    const turning = wheelSpin * ratio;
    this.spin = turning;
    let effort = throttle * FULL;
    if (braking) effort = -BRAKING;
    else if (throttle === 0) effort = -COASTING;
    return this.circuit.driveMotor(this.id, manned ? effort : 0, turning) * ratio;
  }
}
