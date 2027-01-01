/** Catapulta de contrapeso, vista de lado: lanza hacia +X. En m, kg y s. */
export interface TrebuchetModel {
  /** Altura del eje sobre el suelo. */
  readonly axle: number;
  /** Brazo largo, el de la honda, y corto, el del contrapeso. */
  readonly long: number;
  readonly short: number;
  /** kg del brazo entero, repartidos por igual. */
  readonly beam: number;
  /** Contrapeso: kg, y m de las barras de las que cuelga. */
  readonly weight: number;
  readonly hanger: number;
  /** m de honda. */
  readonly sling: number;
  /** kg de lo que se lanza. */
  readonly load: number;
  /** Grados sobre el horizonte a los que se suelta la honda. */
  readonly release: number;
  readonly gravity: number;
}

type Point = readonly [x: number, y: number];

export interface TrebuchetPose {
  /** Las puntas del brazo, el contrapeso y la carga, desde el suelo bajo el eje. */
  readonly tip: Point;
  readonly butt: Point;
  readonly weight: Point;
  readonly load: Point;
  /** m/s de la carga. */
  readonly velocity: Point;
  readonly isReleased: boolean;
}

/** Cómo ha salido la carga. */
export interface Thrown {
  readonly load: Point;
  readonly velocity: Point;
  /** J que había dado el contrapeso. */
  readonly given: number;
}

/** Entre dos posturas. */
export function mixPose(now: TrebuchetPose, next: TrebuchetPose, share: number): TrebuchetPose {
  // Armarla otra vez no es un movimiento.
  if (now.isReleased && !next.isReleased) return next;
  const mix = (a: Point, b: Point): Point => [
    a[0] + (b[0] - a[0]) * share,
    a[1] + (b[1] - a[1]) * share,
  ];
  return {
    ...now,
    tip: mix(now.tip, next.tip),
    butt: mix(now.butt, next.butt),
    weight: mix(now.weight, next.weight),
    load: mix(now.load, next.load),
  };
}

/** Dónde está un punto respecto al brazo: m desde su punta hacia el eje, y m a un lado o al otro. */
export function besideBeam(tip: Point, butt: Point, [x, y]: Point) {
  const [dx, dy] = [butt[0] - tip[0], butt[1] - tip[1]];
  const long = Math.hypot(dx, dy);
  const [px, py] = [x - tip[0], y - tip[1]];
  return { along: (px * dx + py * dy) / long, aside: (dx * py - dy * px) / long };
}

/** Pasos por segundo de dentro: la honda da un latigazo que con menos se pierde. */
const PACE = 6000;
/** Con la honda vacía ya no hace falta tanto. */
const EMPTY_PACE = 2000;
/** kg de la bolsa vacía, que se queda en la honda, y lo que la frena el aire, en 1/s. */
const POUCH = 3;
const FLAPS = 0.5;
/** m del centro del brazo a los que se queda la bolsa al dar en él. */
export const REBUFF = 0.3;
/** Lo que roza el eje, en 1/s. */
const RUBS = 0.25;

/**
 * Mueve cuatro masas unidas por barras que no ceden. Cada paso las deja moverse solas, las vuelve a
 * poner a su distancia y saca la velocidad de lo que se han movido de verdad.
 */
export class Trebuchet {
  isFired = false;
  isReleased = false;
  thrown: Thrown | null = null;
  /** s desde que se disparó. */
  age = 0;
  /** Las puntas, el contrapeso y la carga: posición y velocidad seguidas. */
  private readonly at = new Float64Array(8);
  private readonly pace = new Float64Array(8);
  private readonly inverse: [number, number, number, number];
  /** m que baja el contrapeso, para saber cuánta energía da. */
  private readonly started: number;

  constructor(readonly model: TrebuchetModel) {
    const { axle, long, short, beam, weight, hanger, sling, load } = model;
    // La carga espera en el suelo, por delante de la punta del brazo; la honda pasa por debajo.
    const low = Math.min(axle - 0.25, long * 0.94);
    const back = Math.sqrt(long ** 2 - low ** 2);
    const [tx, ty] = [-back, axle - low];
    const [bx, by] = [(back * short) / long, axle + (low * short) / long];
    const reach = Math.sqrt(Math.max(0, sling ** 2 - ty ** 2));
    this.at.set([tx, ty, bx, by, bx, by - hanger, tx + reach, 0]);
    this.started = by - hanger;
    // El brazo, como dos masas en sus puntas que cuestan de girar lo mismo que él.
    const whole = long + short;
    const spin = (beam * (long ** 2 - long * short + short ** 2)) / 3;
    const [far, near] = [spin / (long * whole), spin / (short * whole)];
    this.inverse = [1 / far, 1 / near, 1 / weight, 1 / load];
  }

  get pose(): TrebuchetPose {
    const { at, pace } = this;
    return {
      tip: [at[0]!, at[1]!],
      butt: [at[2]!, at[3]!],
      weight: [at[4]!, at[5]!],
      load: [at[6]!, at[7]!],
      velocity: [pace[6]!, pace[7]!],
      isReleased: this.isReleased,
    };
  }

  /** J que ha dado el contrapeso al bajar hasta ahora. */
  get given(): number {
    const { weight, gravity } = this.model;
    return weight * gravity * (this.started - this.at[5]!);
  }

  fire(): void {
    this.isFired = true;
  }

  step(dt: number): void {
    if (!this.isFired) return;
    const count = Math.max(1, Math.round(dt * (this.isReleased ? EMPTY_PACE : PACE)));
    for (let i = 0; i < count; i++) this.move(dt / count);
    this.age += dt;
  }

  private move(dt: number): void {
    const { at, pace, inverse, model } = this;
    const { axle, long, short, beam, hanger, sling, gravity } = model;
    const before = Float64Array.from(at);
    const rub = 1 - RUBS * dt;
    // Lo que le tira el peso del propio brazo, repartido entre sus puntas.
    const torque = (beam * (long - short)) / 2 / (long + short);
    const falls = [gravity * torque * inverse[0], -gravity * torque * inverse[1], gravity, gravity];
    for (let i = 0; i < 4; i++) {
      pace[i * 2 + 1]! -= falls[i]! * dt;
      if (i < 2) {
        pace[i * 2]! *= rub;
        pace[i * 2 + 1]! *= rub;
      }
      if (i === 3 && this.isReleased) {
        pace[6]! *= 1 - FLAPS * dt;
        pace[7]! *= 1 - FLAPS * dt;
      }
      at[i * 2]! += pace[i * 2]! * dt;
      at[i * 2 + 1]! += pace[i * 2 + 1]! * dt;
    }
    for (let round = 0; round < 12; round++) {
      this.hinge(axle, long, short);
      this.tie(1, 2, hanger, false);
      this.tie(0, 3, sling, true);
      if (this.isReleased) this.fend(REBUFF);
      if (at[7]! < 0) at[7] = 0;
    }
    for (let i = 0; i < 8; i++) pace[i] = (at[i]! - before[i]!) / dt;
    if (this.isReleased) return;
    // Ya va hacia delante, y tan tumbada como se quería: la honda se abre.
    const [vx, vy] = [pace[6]!, pace[7]!];
    const angle = (Math.atan2(vy, vx) * 180) / Math.PI;
    if (vx <= 1 || at[7]! <= axle * 0.5 || angle > model.release) return;
    this.isReleased = true;
    this.thrown = { load: [at[6]!, at[7]!], velocity: [vx, vy], given: this.given };
    // En la honda queda solo la bolsa, que sigue volteando con el brazo.
    inverse[3] = 1 / POUCH;
  }

  /** Las dos puntas del brazo, en línea con el eje y a su distancia. */
  private hinge(axle: number, long: number, short: number): void {
    const { at, inverse } = this;
    const [ax, ay] = [at[0]! / long, (at[1]! - axle) / long];
    const [bx, by] = [-at[2]! / short, (axle - at[3]!) / short];
    // Cuenta más la que más cuesta girar.
    const [far, near] = [long ** 2 / inverse[0], short ** 2 / inverse[1]];
    const [x, y] = [ax * far + bx * near, ay * far + by * near];
    const size = Math.hypot(x, y);
    at[0] = (x / size) * long;
    at[1] = axle + (y / size) * long;
    at[2] = (-x / size) * short;
    at[3] = axle - (y / size) * short;
  }

  /** La bolsa vacía da en el brazo y se queda en su lado: no lo atraviesa. */
  private fend(reach: number): void {
    const { at } = this;
    const { along, aside } = besideBeam([at[0]!, at[1]!], [at[2]!, at[3]!], [at[6]!, at[7]!]);
    if (along <= 0 || Math.abs(aside) >= reach) return;
    const push = (aside < 0 ? -reach : reach) - aside;
    const long = Math.hypot(at[2]! - at[0]!, at[3]! - at[1]!);
    at[6]! -= ((at[3]! - at[1]!) / long) * push;
    at[7]! += ((at[2]! - at[0]!) / long) * push;
  }

  /** Deja dos masas a esa distancia; si es una cuerda, solo si se han alejado de más. */
  private tie(a: number, b: number, long: number, isRope: boolean): void {
    const { at, inverse } = this;
    const [dx, dy] = [at[b * 2]! - at[a * 2]!, at[b * 2 + 1]! - at[a * 2 + 1]!];
    const far = Math.hypot(dx, dy);
    if (far < 1e-9 || (isRope && far <= long)) return;
    const pull = (far - long) / far / (inverse[a]! + inverse[b]!);
    at[a * 2]! += dx * pull * inverse[a]!;
    at[a * 2 + 1]! += dy * pull * inverse[a]!;
    at[b * 2]! -= dx * pull * inverse[b]!;
    at[b * 2 + 1]! -= dy * pull * inverse[b]!;
  }
}

/** m a los que caería sin aire, desde el suelo bajo el eje. */
export function rangeOf(
  { load: [x, y], velocity: [vx, vy] }: Pick<Thrown, 'load' | 'velocity'>,
  gravity: number,
): number {
  return x + (vx * (vy + Math.sqrt(vy ** 2 + 2 * gravity * Math.max(0, y)))) / gravity;
}
