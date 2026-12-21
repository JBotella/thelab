import { clamp, dot, IDENTITY, invert, multiply, rotate, type Quat, type Vec3 } from '@/core/math';
import type { AssemblyIndex, Coupling, Spinner } from './transmission';

/** Lo que el solver necesita de un cuerpo; lo implementa DynamicBody. */
export interface SpinningBody {
  readonly rotation: Quat;
  readonly angularVelocity: Vec3;
  /** Centro de masas, en el mundo. */
  readonly center: Vec3;
  /** Inercia de giro alrededor de un eje que pasa por un punto, en kg·m². */
  inertiaAround(axis: Vec3, point: Vec3): number;
  /** Punto del mundo que ocupa ahora un punto del cuerpo dado en la posición inicial. */
  track(initialPoint: Vec3): Vec3;
  /** Suma velocidad de giro (rad/s) alrededor de un eje que pasa por un punto. */
  addSpin(amount: number, axis: Vec3, point: Vec3): void;
}

/** Más iteraciones reparten mejor el esfuerzo en trenes largos; cuestan microsegundos. */
const ITERATIONS = 16;
/** Parte del desfase acumulado que se corrige en cada paso. */
const CORRECTION = 0.2;
/** m/s; evita tirones si algo fuerza la transmisión. */
const MAX_CORRECTION_SPEED = 2;

/** Giro de un cuerpo en esta iteración, proyectado sobre el eje de la transmisión. */
interface Term {
  readonly body: SpinningBody;
  /** Unitario, en el mundo. */
  readonly axis: Vec3;
  /** Metros de borde por radián. */
  readonly arm: number;
  readonly inverseInertia: number;
  readonly point: Vec3;
}

interface Lever {
  readonly index: AssemblyIndex;
  readonly arm: number;
  readonly axis: Vec3;
  /** En la posición inicial; null si el cuerpo no está sujeto a ningún eje. */
  readonly pivot: Vec3 | null;
}

class ActiveCoupling {
  /** Giro relativo acumulado de cada rueda respecto a su soporte, en radianes. */
  private readonly turned = [0, 0];
  private terms: Term[] = [];
  private bias = 0;
  private inverseMass = 0;

  constructor(
    private readonly coupling: Coupling,
    private readonly bodyAt: (index: AssemblyIndex) => SpinningBody | null,
  ) {}

  prepare(dt: number): void {
    const { a, b, sense } = this.coupling;
    this.terms = this.combine([
      ...this.leversOf(a, a.radius),
      ...this.leversOf(b, -sense * b.radius),
    ]);
    this.inverseMass = this.terms.reduce((sum, t) => sum + t.arm * t.arm * t.inverseInertia, 0);

    const slip = this.turned[0]! * a.radius - sense * this.turned[1]! * b.radius;
    this.bias = clamp((CORRECTION * slip) / dt, -MAX_CORRECTION_SPEED, MAX_CORRECTION_SPEED);
  }

  solve(): void {
    if (this.inverseMass === 0) return;
    // Diferencia de velocidad entre los dos bordes: es lo que los dientes impiden.
    const speed = this.terms.reduce(
      (sum, { body, arm, axis }) => sum + arm * dot(body.angularVelocity, axis),
      this.bias,
    );
    const impulse = -speed / this.inverseMass;
    for (const { body, arm, axis, inverseInertia, point } of this.terms) {
      body.addSpin(impulse * arm * inverseInertia, axis, point);
    }
  }

  /** Mide el giro real y no el previsto, para que los dientes nunca se desfasen. */
  measure(): void {
    const { a, b } = this.coupling;
    [a, b].forEach(({ body, carrier, axis }, i) => {
      const turn = multiply(
        invert(this.bodyAt(carrier)?.rotation ?? IDENTITY),
        this.bodyAt(body)?.rotation ?? IDENTITY,
      );
      const angle = 2 * Math.atan2(dot([turn[0], turn[1], turn[2]], axis), turn[3]);
      // El ángulo da saltos de una vuelta: se toma el más cercano al anterior.
      const full = 2 * Math.PI;
      const previous = this.turned[i]!;
      this.turned[i] = angle + Math.round((previous - angle) / full) * full;
    });
  }

  /** Giro de la rueda contra su soporte: acción y reacción, alrededor de su eje de ahora. */
  private leversOf(spinner: Spinner, arm: number): Lever[] {
    const { body, carrier, center, carrierPivot } = spinner;
    const support = this.bodyAt(carrier);
    const axis = support ? rotate(support.rotation, spinner.axis) : spinner.axis;
    return [
      { index: body, arm, axis, pivot: center },
      { index: carrier, arm: -arm, axis, pivot: carrierPivot },
    ];
  }

  /**
   * Un cuerpo puede intervenir dos veces, como el soporte común de las dos ruedas. Si los ejes son
   * paralelos se suman; si no, como en los cónicos, quedan como dos términos.
   */
  private combine(levers: readonly Lever[]): Term[] {
    const merged: Lever[] = [];
    for (const lever of levers) {
      const same = merged.findIndex(
        ({ index, axis }) => index === lever.index && Math.abs(dot(axis, lever.axis)) > 0.999,
      );
      const other = merged[same];
      if (!other) merged.push(lever);
      else
        merged[same] = {
          ...other,
          arm: other.arm + lever.arm * Math.sign(dot(other.axis, lever.axis)),
        };
    }
    return merged.flatMap(({ index, arm, axis, pivot }) => {
      const body = this.bodyAt(index);
      if (!body || arm === 0) return [];
      const point = pivot ? body.track(pivot) : body.center;
      return [{ body, arm, axis, point, inverseInertia: 1 / body.inertiaAround(axis, point) }];
    });
  }
}

/**
 * Transmite el giro entre engranajes y entre poleas, que el motor de física no contempla.
 *
 * Antes de cada paso iguala la velocidad de los bordes con impulsos iguales y opuestos, de modo
 * que el par se multiplica por la relación de radios y la energía se conserva. No depende de
 * que los dientes choquen, algo inestable y muy caro de simular.
 */
export class CouplingSolver {
  private readonly couplings: readonly ActiveCoupling[];

  constructor(
    couplings: readonly Coupling[],
    bodyAt: (index: AssemblyIndex) => SpinningBody | null,
  ) {
    this.couplings = couplings.map((coupling) => new ActiveCoupling(coupling, bodyAt));
  }

  beforeStep(dt: number): void {
    for (const coupling of this.couplings) coupling.prepare(dt);
    for (let i = 0; i < ITERATIONS; i++) for (const coupling of this.couplings) coupling.solve();
  }

  afterStep(): void {
    for (const coupling of this.couplings) coupling.measure();
  }
}
