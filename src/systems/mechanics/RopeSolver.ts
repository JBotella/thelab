import {
  add,
  cross,
  dot,
  IDENTITY,
  invert,
  multiply,
  rotate,
  scale,
  subtract,
  type Quat,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { ConnectionId } from '@/entities/connections';
import type { EntityId } from '@/entities/types';
import { ropeShape, type RopeShape, type RopeStop } from './ropes';

/** Lo que el solver necesita de un cuerpo; lo implementa DynamicBody. */
export interface PulledBody {
  readonly rotation: Quat;
  readonly velocity: Vec3;
  readonly angularVelocity: Vec3;
  /** Centro de masas, en el mundo. */
  readonly center: Vec3;
  readonly inverseMass: number;
  /** m/s² que le dará el motor de física en el paso además de la gravedad, como el agua. */
  readonly pushed?: Vec3;
  /** Inversa de la inercia en el mundo, aplicada a un vector. */
  applyInverseInertia(v: Vec3): Vec3;
  addVelocity(linear: Vec3, angular: Vec3): void;
  /** Si solo puede desplazarse en esta dirección, sin girar, como un carro en su viga. Unitaria. */
  readonly rail?: Vec3;
}

/** Una cuerda lista para simular. */
export interface RopeSetup {
  readonly id: ConnectionId;
  readonly stops: readonly RopeStop[];
  /** N a los que se rompe. */
  readonly strength: number;
  /** Por parada, el cuerpo del que tira, tal como puede moverse ahora; null si no se mueve. */
  bodyAt(stop: number): PulledBody | null;
  /** Por parada, el cuerpo que la lleva y cuyo giro se mide; null si no se mueve. */
  readonly bodies: readonly (PulledBody | null)[];
  /**
   * Por parada, si es una rueda que gira en un eje: el cuerpo que lo sostiene (null, el
   * escenario). undefined si no gira respecto a nada.
   */
  readonly carriers: readonly (PulledBody | null | undefined)[];
  /** Eje de cada parada al empezar, en el mundo. */
  readonly axes: readonly Vec3[];
}

export interface RopeReading {
  /** N */
  readonly tension: number;
  readonly broken: boolean;
  /** m de cuerda que han salido de los tambores desde el principio; negativo si han recogido. */
  readonly paidOut: number;
}

const ITERATIONS = 12;
/** Parte del estiramiento que se corrige en cada paso. */
const CORRECTION = 0.3;
/** m/s; una cuerda que se acorta de golpe no lanza la carga. */
const MAX_CORRECTION_SPEED = 1.5;

/** Giro alrededor de un eje, del que salta de vuelta en vuelta al más cercano a `previous`. */
function angleAround(turn: Quat, axis: Vec3, previous: number): number {
  const angle = 2 * Math.atan2(dot([turn[0], turn[1], turn[2]], axis), turn[3]);
  const full = 2 * Math.PI;
  return angle + Math.round((previous - angle) / full) * full;
}

/** Cuánto empuja una cuerda a un cuerpo por cada N·s de tensión. */
interface Lever {
  readonly body: PulledBody;
  linear: Vec3;
  angular: Vec3;
}

class ActiveRope {
  private readonly restLength: number;
  /** Radianes que ha girado cada rueda respecto a su soporte. */
  private readonly turned: number[];
  /** m de cuerda que suelta cada tambor por radián; 0 si no es un tambor. */
  private readonly feed: number[];
  private levers: Lever[] = [];
  private inverseMass = 0;
  private bound = 0;
  private falling = 0;
  private impulse = 0;
  private shape: RopeShape;
  tension = 0;
  broken = false;

  constructor(
    private readonly setup: RopeSetup,
    private readonly poseOf: (id: EntityId) => Transform,
  ) {
    this.shape = ropeShape(setup.stops, poseOf);
    this.restLength = this.shape.length;
    this.turned = setup.stops.map(() => 0);
    // Hacia qué lado suelta cuerda cada tambor al girar en positivo.
    this.feed = setup.stops.map(({ wheel }, k) => {
      if (!wheel?.winch) return 0;
      const contact = this.shape.handles[k]!;
      const span = k === 0 ? this.shape.spans[0]! : this.shape.spans[k - 1]!;
      const out = k === 0 ? subtract(span[1], span[0]) : subtract(span[0], span[1]);
      const center = this.centerOf(k);
      const along = dot(cross(setup.axes[k]!, subtract(contact, center)), out);
      return Math.sign(along) * wheel.radius;
    });
  }

  get paidOut(): number {
    return this.feed.reduce((sum, feed, k) => sum + feed * this.turned[k]!, 0);
  }

  get current(): RopeShape {
    return this.shape;
  }

  prepare(dt: number, gravity: Vec3): void {
    this.levers = [];
    this.impulse = 0;
    if (this.broken) return;
    const { stops } = this.setup;
    this.shape = ropeShape(stops, this.poseOf);
    const { handles, spans } = this.shape;
    const directions = spans.map(([from, to]) => {
      const span = subtract(to, from);
      const size = Math.hypot(...span);
      return size < 1e-9 ? ([0, 0, 0] as Vec3) : scale(span, 1 / size);
    });
    const byBody = new Map<PulledBody, Lever>();
    stops.forEach((_, k) => {
      const body = this.setup.bodyAt(k);
      if (!body) return;
      // Hacia donde se alarga la cuerda si la parada se mueve en esa dirección.
      const free = subtract(directions[k - 1] ?? [0, 0, 0], directions[k] ?? [0, 0, 0]);
      const { rail } = body;
      const pull = rail ? scale(rail, dot(free, rail)) : free;
      const arm = rail ? ([0, 0, 0] as Vec3) : cross(subtract(handles[k]!, body.center), pull);
      const lever = byBody.get(body) ?? { body, linear: [0, 0, 0], angular: [0, 0, 0] };
      lever.linear = add(lever.linear, pull);
      lever.angular = add(lever.angular, arm);
      byBody.set(body, lever);
    });
    this.levers = [...byBody.values()];
    this.inverseMass = this.levers.reduce(
      (sum, { body, linear, angular }) =>
        sum +
        body.inverseMass * dot(linear, linear) +
        dot(angular, body.applyInverseInertia(angular)),
      0,
    );
    // Lo que el motor de física sumará en el paso: la gravedad tira de la cuerda, y el agua empuja.
    this.falling = this.levers.reduce(
      (sum, { body, linear }) =>
        sum +
        (body.inverseMass > 0 ? dot(scale(add(gravity, body.pushed ?? [0, 0, 0]), dt), linear) : 0),
      0,
    );
    const stretch = this.shape.length - (this.restLength + this.paidOut);
    // Floja, puede tensarse en este paso; tensa, se corrige poco a poco.
    this.bound =
      stretch < 0 ? -stretch / dt : -Math.min((CORRECTION * stretch) / dt, MAX_CORRECTION_SPEED);
  }

  solve(): void {
    if (this.broken || this.inverseMass === 0) return;
    const growing = this.levers.reduce(
      (sum, { body, linear, angular }) =>
        sum + dot(body.velocity, linear) + dot(body.angularVelocity, angular),
      this.falling,
    );
    const wanted = (growing - this.bound) / this.inverseMass;
    const total = Math.max(0, this.impulse + wanted);
    const change = total - this.impulse;
    this.impulse = total;
    if (change === 0) return;
    for (const { body, linear, angular } of this.levers) {
      body.addVelocity(
        scale(linear, -change * body.inverseMass),
        scale(body.applyInverseInertia(angular), -change),
      );
    }
  }

  finish(dt: number): void {
    this.tension = this.impulse / dt;
    if (this.tension > this.setup.strength) this.broken = true;
  }

  /** Mide lo que ha girado cada rueda, ya con el paso dado. */
  measure(): void {
    const { carriers, bodies, axes } = this.setup;
    this.turned.forEach((previous, k) => {
      const carrier = carriers[k];
      if (carrier === undefined || this.feed[k] === 0) return;
      const turn = multiply(invert(carrier?.rotation ?? IDENTITY), bodies[k]?.rotation ?? IDENTITY);
      this.turned[k] = angleAround(turn, axes[k]!, previous);
    });
  }

  private centerOf(k: number): Vec3 {
    const { entity, point } = this.setup.stops[k]!;
    if (entity === null) return point;
    const { position, rotation } = this.poseOf(entity);
    return add(position, rotate(rotation, point));
  }
}

/**
 * Cuerdas que pasan por poleas y se enrollan en tambores, algo que el motor de física no tiene.
 *
 * Cada cuerda es una sola restricción: la suma de sus tramos no puede pasar de su largo. Así la
 * tensión es la misma en todos, y una polea que cuelga de dos tramos recibe el doble. La ventaja
 * de un polipasto no está programada: sale de ahí.
 */
export class RopeSolver {
  private readonly ropes: ActiveRope[];
  private readonly ids: ConnectionId[];

  constructor(
    setups: readonly RopeSetup[],
    poseOf: (id: EntityId) => Transform,
    private readonly gravity: () => Vec3,
  ) {
    this.ropes = setups.map((setup) => new ActiveRope(setup, poseOf));
    this.ids = setups.map(({ id }) => id);
  }

  beforeStep(dt: number): void {
    const gravity = this.gravity();
    for (const rope of this.ropes) rope.prepare(dt, gravity);
    for (let i = 0; i < ITERATIONS; i++) for (const rope of this.ropes) rope.solve();
    for (const rope of this.ropes) rope.finish(dt);
  }

  afterStep(): void {
    for (const rope of this.ropes) rope.measure();
  }

  readingOf(id: ConnectionId): RopeReading | null {
    const rope = this.ropes[this.ids.indexOf(id)];
    if (!rope) return null;
    const { tension, broken, paidOut } = rope;
    return { tension: broken ? 0 : tension, broken, paidOut };
  }

  /** Para dibujarla: tal como quedó en el último paso. */
  shapeOf(id: ConnectionId): RopeShape | null {
    return this.ropes[this.ids.indexOf(id)]?.current ?? null;
  }
}
