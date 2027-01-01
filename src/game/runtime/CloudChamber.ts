import {
  MAGNET,
  passes,
  SHIELDS,
  SOURCES,
  strayTrack,
  trackOf,
  type Track,
} from '@/systems/quantum/radiation';

/** Golpes por segundo del contador sin ninguna fuente. */
const STRAY = 0.6;
/** Rastros por segundo que se dibujan como mucho, y los que hay siempre. */
const DRAWN = { alpha: 9, beta: 12, gamma: 3.5 } as const;
const STRAYS = 1.1;
/** s que se cuentan para dar una medida. */
export const COUNTS = 5;
/** Rastros que esperan a que los dibujen. */
const QUEUE = 40;

/** La cámara de niebla y su contador Geiger. */
export class CloudChamber {
  /** Índices en SOURCES y en SHIELDS. */
  source = 0;
  shield = 0;
  hasMagnet = false;
  /** Los que nadie ha dibujado aún. */
  private fresh: Track[] = [];
  /** Golpes del contador: todos, y los de esta medida. */
  clicks = 0;
  private counted = 0;
  private time = 0;
  /** Lo medido con la fuente de ahora: golpes por segundo con cada blindaje. */
  measured: readonly (number | null)[] = SHIELDS.map(() => null);

  constructor(private readonly random: () => number = Math.random) {}

  /** Golpes por segundo de verdad, los que daría contar sin parar. */
  get rate(): number {
    const source = SOURCES[this.source]!;
    return STRAY + source.rate * passes(source, SHIELDS[this.shield]!);
  }
  /** s que lleva contando, hasta COUNTS. */
  get elapsed(): number {
    return Math.min(this.time, COUNTS);
  }
  private get field(): number {
    return this.hasMagnet ? MAGNET : 0;
  }

  choose(change: { source?: number; shield?: number; hasMagnet?: boolean }): void {
    if (change.source !== undefined) this.measured = SHIELDS.map(() => null);
    Object.assign(this, change);
    if (change.hasMagnet === undefined) {
      this.time = 0;
      this.counted = 0;
    }
  }

  /** Cuántas cosas que pasan `mean` veces de media han pasado ahora. */
  private many(mean: number): number {
    const limit = Math.exp(-mean);
    let n = 0;
    for (let product = this.random(); product > limit; product *= this.random()) n++;
    return n;
  }

  step(dt: number): void {
    const source = SOURCES[this.source]!;
    const shield = SHIELDS[this.shield]!;
    const hits = this.many(this.rate * dt);
    this.clicks += hits;
    if (this.time < COUNTS) {
      this.time += dt;
      this.counted += hits;
      if (this.time >= COUNTS)
        this.measured = this.measured.map((old, i) =>
          i === this.shield ? this.counted / COUNTS : old,
        );
    }
    for (let i = this.many(STRAYS * dt); i > 0; i--)
      this.fresh.push(strayTrack(this.field, this.random));
    if (source.ray && source.ray !== 'muon') {
      // De las gammas solo se ven las que arrancan un electrón; de las alfas, también las paradas.
      const share = source.ray === 'gamma' ? passes(source, shield) : 1;
      for (let i = this.many(DRAWN[source.ray] * share * dt); i > 0; i--) {
        const track = trackOf(source, shield, this.field, this.random);
        if (track) this.fresh.push(track);
      }
    }
    if (this.fresh.length > QUEUE) this.fresh.splice(0, this.fresh.length - QUEUE);
  }

  takeTracks(): readonly Track[] {
    const { fresh } = this;
    this.fresh = [];
    return fresh;
  }
}
