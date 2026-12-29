import { cross, dot, subtract, type Vec3 } from '@/core/math';

/** Un aro por el que hay que pasar. */
export interface Ring {
  readonly at: Vec3;
  /** Hacia dónde se cruza: unitario y horizontal. */
  readonly way: Vec3;
}

export interface RingCourse {
  readonly rings: readonly Ring[];
  /** m, por dentro. */
  readonly radius: number;
}

export interface RingsReading {
  readonly state: 'ready' | 'flying' | 'done';
  /** El siguiente, desde 0, y cuántos hay contando la vuelta al primero. */
  readonly next: number;
  readonly total: number;
  /** s desde el primero. */
  readonly time: number;
  /** m hasta el siguiente; m que está por encima (o por debajo, negativo), y a qué lado, en m. */
  readonly away: number;
  readonly above: number;
  readonly aside: number;
}

const UP: Vec3 = [0, 1, 0];
/** m por debajo de los que ya no se vuela, s en tierra que acaban la vuelta, y los que se ve el resultado. */
const LANDED = 2;
const GIVES_UP = 5;
const LINGERS = 25;

/** Circuito de aros: el reloj corre desde que se pasa el primero, y se para al volver a pasarlo. */
export class Rings {
  private state: RingsReading['state'] = 'ready';
  private next = 0;
  private time = 0;
  private last: Vec3 | null = null;
  /** s en tierra, o desde que se acabó la vuelta. */
  private idle = 0;

  constructor(private readonly course: RingCourse) {}

  reset(): void {
    this.state = 'ready';
    this.next = 0;
    this.time = 0;
    this.last = null;
    this.idle = 0;
  }

  step(dt: number, position: Vec3): void {
    const { last } = this;
    this.last = position;
    if (this.state === 'flying') this.time += dt;
    // En el suelo un rato, o con la vuelta acabada hace mucho, se da por dejado.
    this.idle = position[1] < LANDED || this.state === 'done' ? this.idle + dt : 0;
    if (this.idle > (this.state === 'done' ? LINGERS : GIVES_UP)) {
      this.reset();
      this.last = position;
    }
    if (!last) return;
    // Acabada una vuelta, pasar otra vez por el primero empieza otra.
    const target = this.state === 'done' ? 0 : this.next;
    if (!this.passes(this.ringAt(target), last, position)) return;
    if (this.state !== 'flying') {
      this.state = 'flying';
      this.time = 0;
      this.next = 1;
    } else if (++this.next > this.course.rings.length) {
      this.state = 'done';
      this.idle = 0;
      this.next = 0;
    }
  }

  readingAt(position: Vec3): RingsReading {
    const { at, way } = this.ringAt(this.next);
    const to = subtract(at, position);
    return {
      state: this.state,
      next: this.next,
      total: this.course.rings.length + 1,
      time: this.time,
      away: Math.hypot(...to),
      above: to[1],
      // A la derecha de quien lo cruza.
      aside: dot(to, cross(way, UP)),
    };
  }

  private ringAt(index: number): Ring {
    const { rings } = this.course;
    return rings[index % rings.length]!;
  }

  /** En este paso lo ha cruzado, por dentro y en su sentido. */
  private passes({ at, way }: Ring, from: Vec3, to: Vec3): boolean {
    const [before, after] = [dot(subtract(from, at), way), dot(subtract(to, at), way)];
    if (before >= 0 || after < 0) return false;
    const share = before / (before - after);
    const crossing = from.map((n, i) => n + (to[i]! - n) * share - at[i]!);
    return Math.hypot(...crossing) < this.course.radius;
  }
}
