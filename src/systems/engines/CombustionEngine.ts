import type { CombustionModel } from '@/entities/types';
import type { FuelTank } from './fuel';
import { CYCLE } from './strokes';

/** J que da un litro de gasolina al arder, y la parte que llega al eje. */
const ENERGY = 32e6;
const EFFICIENCY = 0.3;
/** kg de CO₂ por litro quemado. */
const CO2 = 2.3;
/** kg/m³ del aire con el que da todo su par. */
const NORMAL_AIR = 1.2;
/** Parte de la velocidad máxima a la que da más par, y la que le queda parado. */
const BEST = 0.6;
const STANDING = 0.55;
/** Parte del par que se gasta en mover sus propias piezas; también frena, al soltar el acelerador. */
const FRICTION = 0.08;
/** Cuánto insiste en alcanzar la velocidad pedida antes de agotar su par. */
const GAIN = 8;
/** Parte de lo que le falta que recupera el regulador en cada segundo. */
const RECOVERY = 6;

/** Medidas de un motor en marcha. */
export interface EngineReading {
  /** L */
  readonly fuel: number;
  /** L/s */
  readonly burning: number;
  /** N·m y W que entrega en el eje. */
  readonly torque: number;
  readonly power: number;
  /** kg de CO₂ desde que arrancó. */
  readonly co2: number;
  /** L quemados desde que arrancó. */
  readonly burnt: number;
  /** No arde nada sin oxígeno. */
  readonly choked: boolean;
  /** Está quemando gasolina. */
  readonly running: boolean;
  /** rad/s de su eje, lleve algo o no. */
  readonly speed: number;
  /** rad que ha girado su cigüeñal: dice en qué tiempo está. */
  readonly angle: number;
}

/** Hacia qué velocidad empuja el eje, y con cuántos N·m por cada rad/s que le falte. */
export interface ShaftCommand {
  readonly speed: number;
  readonly gain: number;
}

/** Par que puede dar a cierta parte de su velocidad máxima, respecto al mayor. */
export function torqueCurve(pace: number): number {
  const away = (Math.max(pace, 0) - BEST) / BEST;
  return Math.max(0, 1 - (1 - STANDING) * away ** 2);
}

/**
 * Motor de gasolina con regulador: el acelerador pide una velocidad y quema lo que haga falta para
 * mantenerla. A diferencia del eléctrico, parado tiene poca fuerza, y sin combustible o sin aire
 * no funciona. El arranque y el embrague no se simulan.
 */
export class CombustionEngine {
  private burnt = 0;
  private burning = 0;
  private torque = 0;
  private power = 0;
  private choked = false;
  private running = false;
  private speed = 0;
  private angle = 0;
  /** rad/s de más que pide el regulador para que la carga no lo deje corto. */
  private trim = 0;
  command: ShaftCommand = { speed: 0, gain: 0 };
  /** Gripado: no arranca hasta que se repare. */
  seized = false;

  constructor(
    private readonly model: CombustionModel,
    private readonly tank: FuelTank,
  ) {}

  get reading(): EngineReading {
    const { burning, torque, power, burnt, choked, running, speed, angle } = this;
    const [fuel, co2] = [this.tank.litres, burnt * CO2];
    return { fuel, burning, torque, power, co2, burnt, choked, running, speed, angle };
  }

  /** N·m que se gastan en moverlo a él. */
  get friction(): number {
    return FRICTION * this.model.torque;
  }

  /** Lo pone a girar, si hay con qué. N·m que puede dar a esa velocidad. */
  private ignite(on: boolean, turning: number, air: number): number {
    const { speed: top, torque: most } = this.model;
    const breath = Math.min(air / NORMAL_AIR, 1);
    this.choked = on && breath < 0.05;
    this.running = on && !this.seized && !this.choked && this.tank.litres > 0;
    return this.running ? most * breath * torqueCurve(turning / top) : 0;
  }

  /**
   * En un coche: el embrague lo deja girar a `spin` rad/s, y da la parte `effort` del par que
   * tiene a esa velocidad. Devuelve los N·m.
   */
  drive(dt: number, on: boolean, spin: number, effort: number, air: number): number {
    const torque = effort * this.ignite(on, spin, air);
    this.turn(dt, spin, torque);
    return torque;
  }

  /** `throttle`, de 0 a 1. `spin`: rad/s de su eje; null si no lleva nada. */
  step(dt: number, throttle: number, spin: number | null, air: number): void {
    const { speed: top, torque: most } = this.model;
    const asked = top * throttle;
    const available = this.ignite(throttle > 0, spin ?? asked, air);
    const goal = this.running ? asked : 0;
    const turning = spin ?? goal;
    const drag = this.friction;
    // Solo corrige cuando le sobra par: si va a tope, pedirle más no sirve.
    const steady = this.running && Math.abs(goal - turning) * GAIN * most < available * top;
    if (!this.running || spin === null) this.trim = 0;
    else if (steady) {
      const most = top / GAIN;
      this.trim = Math.min(most, Math.max(-most, this.trim + (goal - turning) * RECOVERY * dt));
    }
    const wanted = Math.max(0, goal + this.trim);
    const missing = wanted - turning;
    // Si le falta velocidad, empuja con el par que tenga; si le sobra, solo la frena su rozamiento.
    const limit = missing > 0 ? available : drag;
    const gain = Math.min((GAIN * most) / top, limit / Math.max(Math.abs(missing), 1e-6));
    this.command = { speed: wanted, gain };
    this.turn(dt, turning, spin === null ? 0 : Math.max(0, gain * missing));
  }

  /** Un paso girando a `speed` y dando `torque`: lo que quema es ese trabajo más su rozamiento. */
  private turn(dt: number, speed: number, torque: number): void {
    const pace = Math.max(speed, 0);
    this.speed = speed;
    this.angle = (this.angle + speed * dt) % CYCLE;
    this.torque = torque;
    this.power = torque * pace;
    const work = this.power + this.friction * pace;
    this.burning = this.running ? work / (ENERGY * EFFICIENCY) : 0;
    const burnt = Math.min(this.burning * dt, this.tank.litres);
    this.tank.litres -= burnt;
    this.burnt += burnt;
  }
}
