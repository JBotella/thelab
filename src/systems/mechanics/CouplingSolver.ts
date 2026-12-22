import { add, clamp, dot, rotate, scale, ZERO, type Vec3 } from '@/core/math';
import type { AssemblyIndex, Coupling, Spinner } from './transmission';
import { TurnCounter, type Turning } from './turning';

/** Lo que el solver necesita de un cuerpo; lo implementa DynamicBody. */
export interface SpinningBody extends Turning {
  readonly angularVelocity: Vec3;
  /** Centro de masas, en el mundo. */
  readonly center: Vec3;
  /** Inercia de giro alrededor de un eje que pasa por un punto, en kg·m². */
  inertiaAround(axis: Vec3, point: Vec3): number;
  /** Punto del mundo que ocupa ahora un punto del cuerpo dado en la posición inicial. */
  track(initialPoint: Vec3): Vec3;
  /** Suma velocidad de giro (rad/s) alrededor de un eje que pasa por un punto. */
  addSpin(amount: number, axis: Vec3, point: Vec3): void;
  /** Lo dibuja girado esos radianes alrededor de un punto, sin moverlo de verdad. */
  trim(turn: Vec3, point: Vec3): void;
}

/** Lo que se corrige al dibujar cada cuerpo: su eje por sus radianes. */
type Turns = Map<SpinningBody, { turn: Vec3; point: Vec3 }>;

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

const easeOf = (terms: readonly Term[]) =>
  terms.reduce((sum, { arm, inverseInertia }) => sum + arm * arm * inverseInertia, 0);

class ActiveCoupling {
  /** Giro relativo acumulado de cada rueda respecto a su soporte, en radianes. */
  private readonly turns: readonly [TurnCounter, TurnCounter];
  private terms: Term[] = [];
  private bias = 0;
  private inverseMass = 0;
  /** Solo las ruedas: girar lo que las sostiene las sacaría de sus ejes. */
  private wheels: Term[] = [];
  private wheelMass = 0;

  constructor(
    private readonly coupling: Coupling,
    private readonly bodyAt: (index: AssemblyIndex) => SpinningBody | null,
  ) {
    this.turns = [new TurnCounter(coupling.a.axis), new TurnCounter(coupling.b.axis)];
  }

  prepare(dt: number): void {
    const { a, b, sense } = this.coupling;
    this.terms = this.combine([
      ...this.leversOf(a, a.radius),
      ...this.leversOf(b, -sense * b.radius),
    ]);
    this.inverseMass = easeOf(this.terms);
    const [wheelA] = this.leversOf(a, a.radius);
    const [wheelB] = this.leversOf(b, -sense * b.radius);
    this.wheels = this.combine([wheelA!, wheelB!]);
    this.wheelMass = easeOf(this.wheels);

    const slip = this.turns[0].turned * a.radius - sense * this.turns[1].turned * b.radius;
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
  measure(dt: number): void {
    const { a, b } = this.coupling;
    [a, b].forEach(({ body, carrier }, i) =>
      this.turns[i]!.measure(this.bodyAt(body), this.bodyAt(carrier), dt),
    );
  }

  /** Metros que se han desfasado los dos bordes, contando lo que ya se corrige. */
  private slip(turns: Turns): number {
    const { a, b, sense } = this.coupling;
    const [first, second] = this.turns.map(({ turned }) => turned) as [number, number];
    return this.wheels.reduce(
      (sum, { body, arm, axis }) => sum + arm * dot(turns.get(body)?.turn ?? ZERO, axis),
      first * a.radius - sense * second * b.radius,
    );
  }

  /** Reparte el desfase según lo que cuesta girar cada rueda: los dientes no se atraviesan. */
  align(turns: Turns): void {
    if (this.wheelMass === 0) return;
    const push = -this.slip(turns) / this.wheelMass;
    for (const { body, arm, axis, inverseInertia, point } of this.wheels) {
      const known = turns.get(body)?.turn ?? ZERO;
      const turn = add(known, scale(axis, push * arm * inverseInertia));
      turns.set(body, { turn, point });
    }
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
 * que los dientes choquen, algo inestable y muy caro de simular. Un motor tira de su rueda antes que
 * de las demás, así que siempre hay un pequeño desfase: se dibujan sin él, con cada diente en su hueco.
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

  /** De ida y de vuelta: así lo que pasa en un extremo de un tren largo llega al otro en una pasada. */
  private sweep(visit: (coupling: ActiveCoupling) => void): void {
    const passes = this.couplings.length > 1 ? ITERATIONS : 1;
    for (let i = 0; i < passes; i++) {
      if (i % 2 === 0) this.couplings.forEach(visit);
      else for (let k = this.couplings.length - 1; k >= 0; k--) visit(this.couplings[k]!);
    }
  }

  afterStep(dt: number): void {
    if (this.couplings.length === 0) return;
    for (const coupling of this.couplings) coupling.measure(dt);
    const turns: Turns = new Map();
    this.sweep((coupling) => coupling.align(turns));
    for (const [body, { turn, point }] of turns) body.trim(turn, point);
  }
}
