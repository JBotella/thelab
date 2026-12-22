import { dot, IDENTITY, invert, multiply, type Quat, type Vec3 } from '@/core/math';

export interface Turning {
  readonly rotation: Quat;
  /** rad/s de media en el último paso, todos. */
  meanSpin?(axis: Vec3, dt: number): number;
}

/** Cuenta los radianes que gira una rueda respecto a su soporte desde el principio, con sus vueltas. */
export class TurnCounter {
  /** Radianes, con sus vueltas. */
  turned = 0;

  /** `axis`: en la posición inicial. */
  constructor(private readonly axis: Vec3) {}

  /** Mide el giro real y no el previsto. */
  measure(wheel: Turning | null, carrier: Turning | null, dt: number): void {
    const [x, y, z, w] = multiply(
      invert(carrier?.rotation ?? IDENTITY),
      wheel?.rotation ?? IDENTITY,
    );
    const angle = 2 * Math.atan2(dot([x, y, z], this.axis), w);
    // El ángulo da saltos de una vuelta: se toma el más cercano al que debería tener. Un motor con
    // mucha fuerza puede darle más de media vuelta en un paso.
    const mean =
      (wheel?.meanSpin?.(this.axis, dt) ?? 0) - (carrier?.meanSpin?.(this.axis, dt) ?? 0);
    const expected = this.turned + mean * dt;
    const full = 2 * Math.PI;
    this.turned = angle + Math.round((expected - angle) / full) * full;
  }
}
