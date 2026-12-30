import type { RocketModel } from '@/entities/types';

/** m/s a los que salen los gases: los de un cohete corriente de combustible sólido. */
export const EXHAUST = 2000;

export interface RocketReading {
  /** Parte del combustible que le queda, y del empuje que está dando; de 0 a 1. */
  readonly left: number;
  readonly power: number;
  /** Solo los motores a reacción: vueltas que llevan, de 0 a 1. */
  readonly pace?: number;
}

/**
 * Cohete. Empuja porque echa masa hacia atrás: F = caudal · velocidad de salida. Lleva su propio
 * oxígeno, así que funciona igual sin aire, y cada vez pesa menos.
 */
export class Rocket {
  /** kg de combustible. */
  propellant: number;
  private power = 0;
  /** Lo ha prendido el fuego. El combustible sólido no se apaga: arde hasta que se acaba. */
  isAblaze = false;

  constructor(private readonly model: RocketModel) {
    this.propellant = model.propellant;
  }

  get reading(): RocketReading {
    const { propellant, power, model } = this;
    return { left: model.propellant > 0 ? propellant / model.propellant : 0, power };
  }

  /** Quema lo de un paso y devuelve los N con los que empuja. `throttle`, de 0 a 1. */
  step(dt: number, asked: number): number {
    // Con el mando a cero también arde: no hay quien lo pare.
    const throttle = this.isAblaze && asked === 0 ? 1 : asked;
    const wanted = (this.model.thrust * throttle * dt) / EXHAUST;
    const burnt = Math.min(wanted, this.propellant);
    this.propellant -= burnt;
    this.power = wanted > 0 ? (throttle * burnt) / wanted : 0;
    return this.model.thrust * this.power;
  }
}
