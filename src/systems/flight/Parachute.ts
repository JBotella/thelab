import { clamp, scale, type Vec3 } from '@/core/math';

/** Coeficiente de arrastre de una campana abierta. */
const DRAG = 1.5;
/** Segundos que tarda en llenarse, y en deshincharse. */
const OPENING = 1.2;
const CLOSING = 0.6;
/** m/s de aire que hacen falta para que se hinche y para que siga hinchado. */
const FILLS = 2.5;
const HOLDS = 0.8;

export interface ParachuteReading {
  /** De 0, plegado, a 1. */
  readonly inflation: number;
  /** Hacia dónde queda la campana, unitario. */
  readonly toward: Vec3;
}

/** Paracaídas: mucha superficie que pesa poco. Frena con ½ · ρ · Cd · A · v². */
export class Parachute {
  private inflation = 0;
  private toward: Vec3 = [0, 1, 0];

  constructor(private readonly radius: number) {}

  get reading(): ParachuteReading {
    return { inflation: this.inflation, toward: this.toward };
  }

  /** `velocity`: la suya respecto al aire. `inverseMass`: de lo que frena. Devuelve N. */
  step(dt: number, isOpen: boolean, velocity: Vec3, air: number, inverseMass: number): Vec3 {
    const speed = Math.hypot(...velocity);
    const needed = this.inflation > 0.5 ? HOLDS : FILLS;
    const fills = isOpen && air > 0 && speed > needed;
    const change = fills ? dt / OPENING : -dt / CLOSING;
    this.inflation = clamp(this.inflation + change, 0, 1);
    if (this.inflation === 0 || speed < 1e-3) return [0, 0, 0];
    this.toward = scale(velocity, -1 / speed);
    const area = Math.PI * (this.radius * this.inflation) ** 2;
    const factor = 0.5 * air * DRAG * area * speed;
    // Nunca frena más de lo que va, por grande que sea.
    return scale(velocity, -factor / (1 + factor * inverseMass * dt));
  }
}
