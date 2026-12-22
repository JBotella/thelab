import { dot, IDENTITY, invert, multiply, type Quat, type Vec3 } from '@/core/math';

export interface Turning {
  readonly rotation: Quat;
  /** rad/s que ha girado en el último paso sin que se vea en su pose. */
  unseenSpin?(axis: Vec3): number;
  /** rad/s de media en el último paso, todos. */
  meanSpin?(axis: Vec3, dt: number): number;
}

/** Cuenta los radianes que gira una rueda respecto a su soporte desde el principio, con sus vueltas. */
export class TurnCounter {
  private seen = 0;
  private unseen = 0;

  /** `axis`: en la posición inicial. */
  constructor(private readonly axis: Vec3) {}

  get turned(): number {
    return this.seen + this.unseen;
  }

  /** Mide el giro real y no el previsto. */
  measure(wheel: Turning | null, carrier: Turning | null, dt: number): void {
    const [x, y, z, w] = multiply(
      invert(carrier?.rotation ?? IDENTITY),
      wheel?.rotation ?? IDENTITY,
    );
    const angle = 2 * Math.atan2(dot([x, y, z], this.axis), w);
    // Solo lo tiene lo que gira en un eje fijo, que no cambia de dirección.
    const unseen = (wheel?.unseenSpin?.(this.axis) ?? 0) - (carrier?.unseenSpin?.(this.axis) ?? 0);
    // El ángulo da saltos de una vuelta: se toma el más cercano al que debería tener. Un motor con
    // mucha fuerza puede darle más de media vuelta en un paso.
    const mean =
      (wheel?.meanSpin?.(this.axis, dt) ?? 0) - (carrier?.meanSpin?.(this.axis, dt) ?? 0);
    const expected = this.seen + (mean - unseen) * dt;
    const full = 2 * Math.PI;
    this.seen = angle + Math.round((expected - angle) / full) * full;
    this.unseen += unseen * dt;
  }
}
