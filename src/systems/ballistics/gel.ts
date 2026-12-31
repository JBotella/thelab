import { add, clamp, dot, scale, subtract, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { CELL, figureOf, jointsOf, PARTS, REAL, toPiece, type Figure } from './figure';
import { GEL_ID, stuffOf, type Stuff } from './stuff';

/** Parte de un cubito por debajo de la que ya no sujeta nada. */
const HOLDS = 0.35;
/** Cubitos por debajo de los que un trozo es una salpicadura. */
export const CRUMB = 6;

/** J/m³ que cuesta abrir el gel mientras pasa la bala, y rasgarlo para siempre desde tantos J/m. */
const STRETCHES = 1.9e6;
const TEARS = 1.5e7;
const TEARS_FROM = 5000;

/** kPa a los que una onda lo enturbia, lo empieza a rasgar y lo deshace; y m que se mete. */
const CLOUDS = 300;
const RIPS = 2500;
const SHREDS = 8000;
const SINKS = 0.09;

/** °C de sus llamas en la piel, y s que tarda en arder un cubito: más deprisa que de verdad. */
const FLAME = 420;
const LASTS = 45;
/** °C a los que como mucho se pone lo que ni se funde ni arde. */
const HOTTEST = 1100;
/** Lo que prende a su alrededor en cada segundo: arriba, a los lados y abajo. */
const CLIMBS = 1;
const CREEPS = 0.2;
const SINKS_FIRE = 0.07;
/** s de llama que lo prenden. */
const KINDLES = 3;
/** Parte de su calor que pasa por segundo al aire. */
const COOLS = 0.003;

/** m/s que pierde de golpe para que se le note, para que reviente por donde da, y para que se le arranque algo. */
const BRUISES = 4;
const BURSTS = 14;
const PULLS_OFF = 22;
/** m alrededor de una unión que ceden con un tirón. */
const YIELDS = 0.09;
/** m a los que un golpe se nota la tercera parte. */
const DENTS = 0.09;
/** Por dónde ha pasado una bala, en m del cuerpo de 1,75. */
export interface Track {
  readonly from: Vec3;
  readonly to: Vec3;
  /** m de radio del canal que queda, y del que se abre un instante. */
  readonly radius: number;
  readonly burst: number;
  /** Cruza la piel al entrar, y al salir. */
  readonly enters: boolean;
  readonly leaves: boolean;
  /** La bala se ha quedado al final. */
  readonly slug: number | null;
}

/** m² del canal que deja y del que abre algo de ese calibre que pierde `force` J/m. */
export function cavityOf(force: number, diameter: number) {
  const own = (Math.PI * diameter ** 2) / 4;
  return {
    stays: own + Math.max(0, force - TEARS_FROM) / TEARS,
    opens: Math.max(own, force / STRETCHES),
  };
}

/** m de radio desde los que un canal vacía cubitos enteros. */
const CARVES = CELL * 0.55;

/** Hacia dónde están los 26 cubitos que tocan a uno. */
const AROUND: readonly Vec3[] = [-1, 0, 1]
  .flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x, y, z])))
  .filter((way) => way.some((n) => n !== 0));

/** Un trozo de gel: el maniquí entero, o lo que se ha soltado de él. */
export class Gel {
  /** De 0 a 1, lo que queda de cada cubito. */
  readonly left: Float32Array;
  readonly celsius: Float32Array;
  /** s de llama que lleva; desde 1, arde. */
  readonly fire: Float32Array;
  /** De 0 a 1: lo quemado que está, y lo enturbiado por los golpes. */
  readonly char: Float32Array;
  readonly haze: Float32Array;
  tracks: readonly Track[] = [];
  /** Cambia cada vez que hay que volver a dibujarlo. */
  version = 0;
  /** Ha perdido gel desde la última vez que se miró si se ha partido. */
  torn = false;
  /** kg fundidos que han goteado. */
  dripped = 0;
  private warm = false;
  readonly body: Figure;
  private readonly neighbours: readonly number[];

  constructor(
    readonly height: number,
    readonly posture = 0,
    readonly stuff: Stuff = stuffOf(GEL_ID),
    source?: Gel,
    own?: ReadonlySet<number>,
  ) {
    this.body = figureOf(posture);
    const [x, y, z] = this.body.stride;
    this.neighbours = [-z, -y, -x, x, y, z];
    const copy = (from: Float32Array | undefined) =>
      from ? Float32Array.from(from) : new Float32Array(this.body.solid.length);
    this.left = copy(source?.left);
    this.celsius = copy(source?.celsius);
    this.fire = copy(source?.fire);
    this.char = copy(source?.char);
    this.haze = copy(source?.haze);
    this.warm = source?.warm ?? false;
    if (!source) {
      for (const cell of this.body.cells) this.left[cell] = 1;
      this.celsius.fill(20);
    } else if (own) {
      this.keep(own);
      const holds = (at: Vec3) => {
        const cell = this.cellAt(at);
        return cell !== null && this.left[cell]! > 0;
      };
      this.tracks = source.tracks.filter(({ from, to }) => holds(from) || holds(to));
    }
  }

  /** Los canales finos que aún tienen gel alrededor: los anchos ya son un hueco en la piel. */
  get channels(): Track[] {
    return this.tracks.filter(
      ({ from, to, radius }) => radius <= CARVES && this.isInside(scale(add(from, to), 0.5)),
    );
  }

  /** Solo se queda con esos cubitos. */
  keep(own: ReadonlySet<number>): void {
    for (const cell of this.body.cells) if (!own.has(cell)) this.left[cell] = this.fire[cell] = 0;
    this.version++;
  }

  /** Veces más grande que el de 1,75 m. */
  get size(): number {
    return this.height / REAL;
  }

  /** kg de un cubito entero. */
  private get cellMass(): number {
    return (CELL * this.size) ** 3 * this.stuff.density;
  }

  get mass(): number {
    return this.massOf(null);
  }

  /** Las partes del cuerpo de las que queda algo. */
  get parts(): number[] {
    const has = new Set<number>();
    for (const cell of this.body.cells)
      if (this.left[cell]! > HOLDS) has.add(this.body.part[cell]!);
    return [...has].sort((a, b) => a - b);
  }

  /** kg de una de sus partes. */
  massOf(part: number | null): number {
    let sum = 0;
    for (const cell of this.body.cells) if (this.isOf(cell, part)) sum += this.left[cell]!;
    return sum * this.cellMass;
  }

  /** De 0 a 1. */
  get share(): number {
    return this.mass / (this.body.cells.length * this.cellMass);
  }

  get isBurning(): boolean {
    return (
      this.warm && this.body.cells.some((cell) => this.fire[cell]! >= 1 && this.left[cell]! > 0)
    );
  }

  get hottest(): number {
    let most = -Infinity;
    for (const cell of this.body.cells)
      if (this.left[cell]! > 0) most = Math.max(most, this.celsius[cell]!);
    return most;
  }

  /** El cubito en el que cae un punto; null si queda fuera, o en el borde de la cuadrícula. */
  private cellAt(at: Vec3): number | null {
    const { corner, count, stride } = this.body;
    let cell = 0;
    for (const axis of [0, 1, 2] as const) {
      const n = Math.floor((at[axis] - corner[axis]) / CELL);
      if (n < 1 || n >= count[axis] - 1) return null;
      cell += n * stride[axis];
    }
    return cell;
  }

  /** Los puntos de la piel en los que hay llama. */
  flames(): { readonly at: Vec3; readonly part: number }[] {
    return this.body.cells
      .filter((cell) => this.fire[cell]! >= 1 && this.left[cell]! > 0)
      .map((cell) => ({ at: this.body.centers[cell]!, part: this.body.part[cell]! }));
  }

  /** `part`: solo cuenta esa parte del cuerpo; con null, todas. */
  isInside(at: Vec3, part: number | null = null): boolean {
    const cell = this.cellAt(at);
    // En la piel, el centro del cubito puede caer fuera: vale el de al lado.
    if (cell === null) return false;
    const { solid, part: parts } = this.body;
    const has = (one: number) =>
      solid[one] === 1 && this.left[one]! > HOLDS && (part === null || parts[one] === part);
    const isThere = solid[cell] ? has(cell) : this.neighbours.some((step) => has(cell + step));
    return isThere && this.body.skinAt(at) <= 0;
  }

  /** Los tramos de gel que cruza una recta: m desde `from` a los que entra y a los que sale. */
  spans(
    from: Vec3,
    along: Vec3,
    reach: number,
    part: number | null = null,
  ): (readonly [number, number])[] {
    const step = CELL / 6;
    const found: (readonly [number, number])[] = [];
    // Hasta que no llega a su caja no hay nada que mirar.
    const near = Math.max(0, dot(subtract(this.body.middle, from), along) - 1.1);
    let since: number | null = null;
    for (let t = near; t < Math.min(reach, near + 2.2); t += step) {
      const isIn = this.isInside(add(from, scale(along, t)), part);
      if (isIn) since ??= t;
      else if (since !== null) {
        found.push([since, t]);
        since = null;
      }
    }
    // Se acaba el tramo sin haber salido.
    if (since !== null) found.push([since, Math.min(reach, near + 2.2)]);
    return found;
  }

  private isOf(cell: number, part: number | null): boolean {
    return part === null || this.body.part[cell] === part;
  }

  private lose(cell: number, share: number): void {
    const before = this.left[cell]!;
    if (before <= 0 || share <= 0) return;
    const after = before - share;
    this.left[cell] = after < 0.15 ? 0 : after;
    if (this.left[cell]! <= HOLDS && before > HOLDS) this.torn = true;
  }

  /** Una bala abre un canal. */
  pierce(track: Track): void {
    const { from, to, radius } = track;
    this.tracks = [...this.tracks, track].slice(-60);
    const way = subtract(to, from);
    const long = Math.max(dot(way, way), 1e-9);
    // Lo ancho del canal se reparte entre los cubitos que pisa.
    const reach = radius + CELL * 0.6;
    for (const cell of this.body.cells) {
      const at = subtract(this.body.centers[cell]!, from);
      const t = clamp(dot(at, way) / long, 0, 1);
      const away = Math.hypot(...subtract(at, scale(way, t)));
      if (away < reach) {
        const thin = Math.min(1, (Math.PI * radius ** 2) / CELL ** 2);
        this.lose(cell, radius > CARVES ? clamp((reach - away) / CELL, 0, 1) : thin);
      }
      const shaken = 1 - away / (track.burst + CELL);
      if (shaken > 0) this.haze[cell] = Math.min(1, this.haze[cell]! + shaken * 0.35);
    }
    this.version++;
  }

  /** Una onda de choque que sale de `from`; `peakAt`, kPa a tantos m del cuerpo. Devuelve el pico. */
  blast(from: Vec3, peakAt: (metres: number) => number, part: number | null = null): number {
    let most = 0;
    const { tough } = this.stuff;
    for (const cell of this.body.cells) {
      if (this.left[cell]! <= 0 || !this.isOf(cell, part)) continue;
      const peak = peakAt(Math.hypot(...subtract(this.body.centers[cell]!, from)));
      most = Math.max(most, peak);
      if (peak < CLOUDS) continue;
      const felt = (peak / tough) * Math.exp((-this.body.depth[cell]! * this.size) / SINKS);
      this.haze[cell] = Math.min(1, this.haze[cell]! + clamp(felt / RIPS, 0, 1) * 0.7);
      // No se rasga igual por todas partes.
      const uneven = 0.7 + 0.6 * scatter(cell);
      this.lose(cell, ((felt * uneven - RIPS) / (SHREDS - RIPS)) * 1.2);
    }
    if (most >= CLOUDS) this.version++;
    return most;
  }

  /**
   * Un golpe que lo frena `change` m/s. `toward`: hacia dónde estaba lo que lo ha frenado, en su
   * cuerpo; `touch`, si ha dado en ello, y dónde: ahí se aplasta. Atado a algo, solo tira de sus uniones.
   */
  crash(
    speed: number,
    toward: Vec3,
    touch: { readonly at: Vec3 | null } | null,
    part: number | null = null,
  ): void {
    // Lo que cuesta romperlo va con la energía, y la energía, con el cuadrado.
    const change = speed / Math.sqrt(this.stuff.tough);
    if (change < BRUISES) return;
    // Cuanto más fuerte es el tirón, más ancho cede: si no, la unión aguantaría por el borde.
    const wide = YIELDS * clamp(change / PULLS_OFF, 1, 2.4);
    const most = Math.max(
      ...this.body.cells.map((cell) =>
        this.left[cell]! > 0 && this.isOf(cell, part)
          ? dot(this.body.centers[cell]!, toward)
          : -Infinity,
      ),
    );
    for (const cell of this.body.cells) {
      if (this.left[cell]! <= 0 || !this.isOf(cell, part)) continue;
      const center = this.body.centers[cell]!;
      const away = touch?.at
        ? Math.hypot(...subtract(center, touch.at))
        : most - dot(center, toward) + CELL * 0.5;
      const near = Math.exp(-away / DENTS);
      this.haze[cell] = Math.min(1, this.haze[cell]! + ((change - BRUISES) / 12) * near);
      const uneven = 0.7 + 0.6 * scatter(cell);
      const joint = this.jointAt(center, wide);
      const squashed = touch ? ((change - BURSTS) / BURSTS) * near : 0;
      const pulled = ((change - PULLS_OFF) / PULLS_OFF) * joint * 2;
      this.lose(cell, Math.max(squashed, pulled) * uneven);
    }
    this.version++;
  }

  /** De 0 a 1, lo cerca que está un punto de una de las uniones que ceden. */
  private jointAt(at: Vec3, wide: number): number {
    let most = 0;
    for (const joint of jointsOf(this.posture))
      most = Math.max(most, 1 - Math.hypot(...subtract(at, joint.at)) / wide);
    return most;
  }

  /** Le da calor: pasa de tibio a fundido, y lo fundido gotea. */
  private heat(cell: number, joules: number): void {
    const capacity = this.cellMass * Math.max(this.left[cell]!, 0.05) * this.stuff.heat;
    const celsius = this.celsius[cell]! + joules / capacity;
    this.warm = true;
    const { melts } = this.stuff;
    if (!melts || celsius <= melts.celsius || this.fire[cell]! >= 1) {
      this.celsius[cell] = Math.min(celsius, melts && !this.stuff.isGel ? melts.celsius : HOTTEST);
      return;
    }
    this.celsius[cell] = melts.celsius;
    const gone = Math.min(
      this.left[cell]!,
      ((celsius - melts.celsius) * capacity) / melts.latent / this.cellMass,
    );
    this.lose(cell, gone);
    this.dripped += gone * this.cellMass;
  }

  private isExposed(cell: number): boolean {
    return this.neighbours.some(
      (step) => !this.body.solid[cell + step] || this.left[cell + step]! <= HOLDS,
    );
  }

  /** Reparte unos J alrededor de un punto. `flame`: s de llama que son, si lo es. */
  warmAt(at: Vec3, radius: number, joules: number, flame = 0): void {
    const near: (readonly [number, number])[] = [];
    let total = 0;
    // Desde la piel, el centro de un cubito puede quedar a casi dos.
    const wide = Math.max(radius, CELL * 1.9);
    for (const cell of this.body.cells) {
      if (this.left[cell]! <= 0) continue;
      const share = 1 - Math.hypot(...subtract(this.body.centers[cell]!, at)) / wide;
      if (share <= 0) continue;
      near.push([cell, share]);
      total += share;
    }
    for (const [cell, share] of near) {
      this.heat(cell, (joules * share) / total);
      if (flame > 0 && this.isExposed(cell)) this.kindle(cell, flame / KINDLES);
    }
  }

  private kindle(cell: number, amount: number): void {
    if (!this.stuff.burns) return;
    this.warm = true;
    if (this.char[cell]! < 1) this.char[cell] = Math.min(0.5, this.char[cell]! + amount * 0.2);
    this.fire[cell] = Math.min(1, this.fire[cell]! + amount);
  }

  /** Lo que está al lado de algo a `celsius`; con más de 500, también le llegan sus llamas. */
  expose(isNear: (at: Vec3, part: number) => boolean, celsius: number, dt: number): void {
    for (const cell of this.body.cells) {
      if (this.left[cell]! <= 0 || this.body.depth[cell]! > CELL * 3) continue;
      if (!this.isExposed(cell) || !isNear(this.body.centers[cell]!, this.body.part[cell]!))
        continue;
      const face = (CELL * this.size) ** 2;
      this.heat(cell, Math.max(0, celsius - this.celsius[cell]!) * face * 60 * dt);
      if (celsius > 500) this.kindle(cell, dt / KINDLES);
    }
  }

  /** Apaga y enfría lo que está cerca. Devuelve si había fuego. */
  douse(isNear: (at: Vec3, part: number) => boolean, dt: number, ambient: number): boolean {
    let was = false;
    if (!this.warm) return was;
    for (const cell of this.body.cells) {
      if (!isNear(this.body.centers[cell]!, this.body.part[cell]!)) continue;
      if (this.fire[cell]! >= 1) was = true;
      this.fire[cell] = Math.max(0, Math.min(this.fire[cell]!, 1) - dt * 2);
      const cooled = 1 - Math.exp(-dt * 1.2);
      this.celsius[cell] = this.celsius[cell]! + (ambient - this.celsius[cell]!) * cooled;
    }
    return was;
  }

  /** El calor se reparte, y el fuego sube. `up`: hacia dónde está arriba, en su cuerpo. */
  step(dt: number, ambient: number, hasAir: boolean, upOf: (part: number) => Vec3): void {
    if (!this.warm) return;
    const { left, celsius, fire } = this;
    const before = Float32Array.from(celsius);
    const [x, y, z] = this.body.stride;
    // También en diagonal: donde la piel se curva, no hay otro camino.
    const catching = PARTS.map((_, part) => {
      const up = upOf(part);
      return AROUND.map((way) => {
        const long = Math.hypot(...way);
        const high = dot(way, up) / long;
        const rate =
          high > 0 ? CREEPS + (CLIMBS - CREEPS) * high : CREEPS + (CREEPS - SINKS_FIRE) * high;
        return { step: way[0] * x + way[1] * y + way[2] * z, rate: rate / long };
      });
    });
    let [hot, burns] = [false, false];
    const lit = this.body.cells.filter((cell) => fire[cell]! >= 1 && left[cell]! > 0);
    for (const cell of this.body.cells) {
      if (left[cell]! <= 0) continue;
      let change = 0;
      for (const step of this.neighbours) {
        const isGel = this.body.solid[cell + step] && left[cell + step]! > HOLDS;
        change += isGel
          ? (before[cell + step]! - before[cell]!) * this.stuff.spreads
          : (ambient - before[cell]!) * COOLS;
      }
      if (fire[cell]! < 1) {
        celsius[cell] = before[cell]! + change * dt;
        if (this.stuff.melts && celsius[cell]! > this.stuff.melts.celsius) this.heat(cell, 0);
        // Sin llama cerca, se le pasa.
        fire[cell] = Math.max(0, fire[cell]! - dt * 0.05);
      }
      if (Math.abs(celsius[cell]! - ambient) > 1) hot = true;
    }
    for (const cell of lit) {
      if (!hasAir || !this.isExposed(cell)) {
        fire[cell] = hasAir ? 0.6 : 0;
        continue;
      }
      burns = true;
      celsius[cell] = FLAME;
      this.char[cell] = Math.min(1, this.char[cell]! + dt / 6);
      this.lose(cell, dt / LASTS);
      for (const { step, rate } of catching[this.body.part[cell]!]!) {
        const next = cell + step;
        if (this.body.solid[next] && left[next]! > 0 && fire[next]! < 1 && this.isExposed(next))
          this.kindle(next, rate * dt);
      }
    }
    if (burns || this.dripped > 0) this.version++;
    this.warm = hot || burns;
  }

  /** Los trozos en los que ha quedado, de mayor a menor. */
  pieces(): Set<number>[] {
    const { part } = this.body;
    // Una mano apoyada en el muslo lo toca, pero no está unida a él.
    const joined = new Set(
      jointsOf(this.posture).flatMap(({ a, b }) => [a * 100 + b, b * 100 + a]),
    );
    const holds = (from: number, to: number) =>
      part[from] === part[to] || joined.has(part[from]! * 100 + part[to]!);
    const seen = new Uint8Array(this.body.solid.length);
    const found: Set<number>[] = [];
    for (const start of this.body.cells) {
      if (seen[start] || this.left[start]! <= HOLDS) continue;
      const piece = new Set([start]);
      seen[start] = 1;
      for (const cell of piece) {
        for (const step of this.neighbours) {
          const next = cell + step;
          if (seen[next] || !this.body.solid[next] || this.left[next]! <= HOLDS) continue;
          if (!holds(cell, next)) continue;
          seen[next] = 1;
          piece.add(next);
        }
      }
      found.push(piece);
    }
    return found.sort((a, b) => b.size - a.size);
  }

  /** Con lo que choca lo que queda: una caja por cada parte del cuerpo. */
  shapes(only: number | null = null): PlacedShape[] {
    const boxes = new Map<number, { min: number[]; max: number[] }>();
    for (const cell of this.body.cells) {
      if (this.left[cell]! <= HOLDS || !this.isOf(cell, only)) continue;
      const at = this.body.centers[cell]!;
      const part = this.body.part[cell]!;
      const box = boxes.get(part) ?? { min: [...at], max: [...at] };
      boxes.set(part, {
        min: box.min.map((n, i) => Math.min(n, at[i]!)),
        max: box.max.map((n, i) => Math.max(n, at[i]!)),
      });
    }
    return [...boxes.values()].map(({ min, max }) => {
      const [low, high] = [min, max] as unknown as [Vec3, Vec3];
      const [width, height, depth] = subtract(high, low).map((n) => (n + CELL * 0.8) * this.size);
      return {
        shape: { kind: 'box', width: width!, height: height!, depth: depth! },
        position: toPiece(this.body, scale(add(low, high), 0.5), this.height),
        rotation: [0, 0, 0, 1],
      };
    });
  }

  /** Las partes del cuerpo de las que falta más de la mitad. */
  get missing(): string[] {
    const [own, whole] = [new Float32Array(PARTS.length), new Float32Array(PARTS.length)];
    for (const cell of this.body.cells) {
      own[this.body.part[cell]!]! += this.left[cell]! > HOLDS ? 1 : 0;
      whole[this.body.part[cell]!]! += 1;
    }
    return PARTS.filter((_, i) => own[i]! <= whole[i]! * 0.5);
  }

  /** °C de la piel en un punto, y si ahí hay llama. */
  at(
    point: Vec3,
    part: number | null = null,
  ): { readonly celsius: number; readonly burning: boolean } | null {
    let best: { cell: number; away: number } | null = null;
    for (const cell of this.body.cells) {
      if (this.left[cell]! <= 0 || !this.isOf(cell, part)) continue;
      const away = Math.hypot(...subtract(this.body.centers[cell]!, point));
      if (away < (best?.away ?? CELL * 3)) best = { cell, away };
    }
    if (!best) return null;
    return { celsius: this.celsius[best.cell]!, burning: this.fire[best.cell]! >= 1 };
  }
}

/** Siempre el mismo número entre 0 y 1 para cada cubito. */
export const scatter = (n: number): number => Math.abs((Math.sin(n * 127.1) * 43758.5453) % 1);
