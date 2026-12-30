import { clamp } from '@/core/math';
import type { RocketModel } from '@/entities/types';
import type { RocketReading } from './Rocket';

/** kg de queroseno por cada newton y segundo: un cohete gasta doce veces más. */
export const JET_BURN = 4e-5;
/** kg/m³ del aire con el que da su empuje, y parte de él con la que se apaga. */
const NORMAL_AIR = 1.2;
const CHOKES = 0.05;
/** s que tarda en coger vueltas, y en perderlas. */
const SPOOLS = 1.6;
const SLOWS = 1.1;
/** Vueltas a las que gira al ralentí, y por debajo de las que se da por parado. */
const IDLE = 0.25;
const STILL = 0.02;

/**
 * Parte de su empuje que da a esa velocidad. Primero pierde, porque el aire ya le llega deprisa;
 * luego gana, porque entra más apretado; y pasado Mach 1,4 su toma ya no puede tragarlo.
 */
export const ramShare = (mach: number) =>
  (1 - 0.5 * mach + 0.6 * mach ** 2) * clamp((2.4 - mach) / 1, 0, 1);

/**
 * Motor a reacción: traga aire, lo aprieta, le quema queroseno dentro y lo echa hacia atrás más
 * deprisa. El oxígeno y casi toda la masa que lanza los toma del aire: gasta muy poco, pero sin aire
 * no funciona, y tarda en coger vueltas.
 */
export class Turbojet {
  /** kg de queroseno. */
  propellant: number;
  /** Vueltas que lleva, de 0 a 1, y rad que ha girado. */
  pace = 0;
  angle = 0;
  private power = 0;
  /** El fuego no lo enciende: el queroseno va cerrado en su depósito. */
  isAblaze = false;

  constructor(private readonly model: RocketModel) {
    this.propellant = model.propellant;
  }

  get reading(): RocketReading {
    const { propellant, power, model, pace } = this;
    return { left: model.propellant > 0 ? propellant / model.propellant : 0, power, pace };
  }

  /** Avanza un paso y devuelve los N con los que empuja. `asked`, de 0 a 1. */
  step(dt: number, asked: number, air: number, mach: number): number {
    const breath = Math.min(air / NORMAL_AIR, 1.5);
    const isLit = asked > 0 && this.propellant > 0 && breath > CHOKES;
    const goal = isLit ? IDLE + (1 - IDLE) * asked : 0;
    this.pace += (goal - this.pace) * Math.min(1, dt / (goal > this.pace ? SPOOLS : SLOWS));
    if (!isLit && this.pace < STILL) this.pace = 0;
    this.angle = (this.angle + this.pace * 40 * dt) % (2 * Math.PI);
    // Sin quemar, lo que gira ya no empuja.
    const share = isLit ? this.pace ** 2 * breath * ramShare(mach) : 0;
    const thrust = this.model.thrust * share;
    this.power = Math.min(1, share);
    if (isLit)
      this.propellant = Math.max(
        0,
        this.propellant - this.model.thrust * this.pace ** 2 * breath * JET_BURN * dt,
      );
    return thrust;
  }
}
