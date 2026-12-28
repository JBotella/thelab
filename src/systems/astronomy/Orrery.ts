import {
  add,
  clamp,
  compose,
  cross,
  distance,
  dot,
  IDENTITY,
  lerp,
  rotate,
  scale,
  toLocal,
  type Transform,
  type Vec3,
} from '@/core/math';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { shadeOn, type Shade } from './eclipses';
import {
  AU,
  centersOf,
  DAY,
  launch,
  orbitOf,
  Orbits,
  type CelestialBody,
  type Orbit,
} from './Orbits';

/** Radios de la mesa sobre ella en los que se puede dejar un astro. */
const HEADROOM = 1;
/** Radios de la mesa a partir de los que un astro que se escapa deja de verse. */
const SIGHT = 1.6;
/** s que tardan los astros en subir de la mesa al plano de las órbitas. */
const RISES = 0.8;
/** m: más lejos, un astro es un punto y no tapa nada que se note. */
const HILL_FAR = 5e9;
/** s de verdad entre dos miradas a las sombras, y las que da tiempo a hacer en un paso. */
const WATCHES = 3600;
const MOST_LOOKS = 24;

const orreryOf = ({ type, params }: EntityRecord) => getPart(type).orrery?.(params);
const celestialOf = ({ type, params }: EntityRecord) => getPart(type).celestial?.(params);

/** El astro está puesto sobre esa mesa. */
export function isOnTable(table: EntityRecord, astro: EntityRecord): boolean {
  const model = orreryOf(table)!;
  const [x, y, z] = toLocal(table.transform, astro.transform.position);
  const above = y - model.top;
  return Math.hypot(x, z) <= model.radius && above > -0.02 && above < model.radius * HEADROOM;
}

/** Cada astro, con la mesa en la que está. Uno suelto es solo una bola. */
export function tablesOf(entities: readonly EntityRecord[]): Map<EntityId, EntityRecord> {
  const tables = entities.filter(orreryOf);
  if (tables.length === 0) return new Map();
  return new Map(
    entities.filter(celestialOf).flatMap((astro) => {
      const table = tables.find((one) => isOnTable(one, astro));
      return table ? [[astro.id, table] as const] : [];
    }),
  );
}

/** De dónde viene la luz en una mesa sin estrella: de una muy lejana, hacia su +X. */
export const FAR_SUN: Vec3 = [1, 0, 0];

/** Cómo se ve una luna desde su planeta. */
export interface Phase {
  /** Parte iluminada, de 0 a 1. */
  readonly lit: number;
  /** Va hacia luna llena. */
  readonly waxing: boolean;
}

/** `lunar`: el planeta le quita la luz a su luna. `solar`: la luna se la quita a su planeta. */
export type Eclipse = 'lunar' | 'solar';

export interface AstroReading {
  readonly state: 'orbit' | 'absorbed' | 'lost';
  /** Alrededor de quién gira, o quién se lo ha tragado; null si es el centro. */
  readonly around: EntityId | null;
  readonly orbit: Orbit | null;
  /** Solo las lunas. */
  readonly phase: Phase | null;
  readonly eclipse: Eclipse | null;
  /** Los que lleva. */
  readonly eclipses: Readonly<Record<Eclipse, number>>;
}

/** Sin estrella en la mesa, el Sol de verdad, a la distancia de la Tierra. */
export const FAR_SUN_ID = 'far-sun';
const FAR_SUN_RADIUS = 6.957e8;
/** Cuando dos astros se van a tapar vistos desde donde se mira, s de verdad que pasan en uno. */
const SLOW = 1800;
/** rad entre ellos a los que empieza a ir despacio. */
const NEARLY = 0.022;

/** Un astro visto desde otro. Las direcciones, unitarias, con la eclíptica en el plano XY. */
export interface Sighting {
  readonly id: EntityId;
  readonly way: Vec3;
  /** Hacia dónde le queda la luz. */
  readonly sun: Vec3;
  /** rad del centro al borde. */
  readonly size: number;
  readonly isStar: boolean;
  /** Dónde cae en la sombra del astro desde el que se mira; null, si no está detrás de él. */
  readonly shade: Shade | null;
}

/** De la mesa, con +Y hacia arriba, a la eclíptica, con +Z hacia su norte. */
const toEcliptic = ([x, y, z]: Vec3): Vec3 => [x, -z, y];

export interface TableReading {
  readonly days: number;
  /** De 0 a 1: parte del ritmo pedido que da tiempo a calcular. */
  readonly pace: number;
  /** Los astros han llegado ya al plano de las órbitas. */
  readonly risen: boolean;
}

/** Mesa de órbitas en marcha, con sus astros. Al crearla están como se han puesto. */
export class Orrery {
  readonly table: EntityRecord;
  private readonly orbits: Orbits;
  private readonly start = new Map<EntityId, Vec3>();
  private previous = new Map<EntityId, Vec3>();
  private current = new Map<EntityId, Vec3>();
  private readonly stars: ReadonlySet<EntityId>;
  private readonly shadows = new Map<EntityId, Eclipse | null>();
  private readonly eclipses = new Map<EntityId, Record<Eclipse, number>>();
  /** Lunas que se dibujan apartadas de su planeta: de cuál, y cuántas veces más lejos. */
  private readonly spreads = new Map<EntityId, { host: EntityId; times: number }>();
  private days = 0;
  private pace = 1;
  /** De 0 a 1. */
  private risen = 0;
  private wasRisen = 0;

  constructor(table: EntityRecord, astros: readonly EntityRecord[]) {
    this.table = table;
    const { span, radius } = orreryOf(table)!;
    const bodies = astros.map((astro): CelestialBody => {
      const { mass, radius: own } = celestialOf(astro)!;
      const local = toLocal(table.transform, astro.transform.position);
      this.start.set(astro.id, local);
      const [x, , z] = scale(local, span / radius);
      return { id: astro.id, mass, radius: own, position: [x, 0, z], velocity: [0, 0, 0] };
    });
    this.settleMoons(bodies, astros);
    const models = new Map(astros.map((astro) => [astro.id, celestialOf(astro)!]));
    this.stars = new Set([...models].flatMap(([id, { kind }]) => (kind === 'star' ? [id] : [])));
    launch(bodies, (id) => models.get(id)!);
    this.orbits = new Orbits(bodies);
    this.capture();
    this.previous = this.current;
  }

  /** Pone a su distancia de verdad las lunas que en la mesa están más lejos de su planeta. */
  private settleMoons(bodies: CelestialBody[], astros: readonly EntityRecord[]): void {
    const isHost = (one: CelestialBody) => {
      const model = celestialOf(astros.find(({ id }) => id === one.id)!)!;
      return model.kind === 'planet' && !model.away;
    };
    const hosts = bodies.filter(isHost);
    bodies.forEach((body, i) => {
      const away = celestialOf(astros[i]!)!.away ?? 0;
      if (away === 0) return;
      const host = hosts.sort(
        (a, b) => distance(a.position, body.position) - distance(b.position, body.position),
      )[0];
      if (!host) return;
      const apart = add(body.position, scale(host.position, -1));
      const shown = Math.hypot(...apart);
      if (shown === 0) return;
      bodies[i] = { ...body, position: add(host.position, scale(apart, away / shown)) };
      this.spreads.set(body.id, { host: host.id, times: shown / away });
    });
  }

  /** Se dibuja más lejos de su planeta de lo que está. */
  isSpread(id: EntityId): boolean {
    return this.spreads.has(id);
  }

  has(id: EntityId): boolean {
    return this.start.has(id);
  }

  /** `share`: su mando, que acelera o detiene el tiempo. */
  step(dt: number, share: number): void {
    this.wasRisen = this.risen;
    this.risen = clamp(this.risen + dt / RISES, 0, 1);
    this.previous = this.current;
    let wanted = dt * share * orreryOf(this.table)!.rate * DAY;
    if (this.isNearEclipse()) wanted = Math.min(wanted, dt * SLOW);
    if (wanted <= 0) return;
    const passed = this.advance(wanted);
    this.days += passed / DAY;
    this.pace = lerp(this.pace, passed / wanted, 0.05);
    this.capture();
  }

  /** Con lunas, a pasos cortos: un eclipse dura unas horas. */
  private advance(wanted: number): number {
    const parts = this.moons.length > 0 ? clamp(Math.ceil(wanted / WATCHES), 1, MOST_LOOKS) : 1;
    let passed = 0;
    for (let i = 0; i < parts; i++) {
      passed += this.orbits.advance(wanted / parts);
      this.watch();
    }
    return passed;
  }

  /** Cada luna, con su planeta. */
  private get moons(): { moon: CelestialBody; planet: CelestialBody }[] {
    const centers = centersOf(this.orbits.bodies);
    return this.orbits.bodies.flatMap((moon) => {
      const planet = centers.get(moon.id)?.leader;
      const isMoon = planet && !this.stars.has(moon.id) && !this.stars.has(planet.id);
      return isMoon ? [{ moon, planet }] : [];
    });
  }

  /** Hacia dónde queda la luz desde un sitio, unitario. */
  private sunFrom(position: Vec3): Vec3 {
    const star = this.orbits.bodies
      .filter(({ id }) => this.stars.has(id))
      .sort((a, b) => b.mass - a.mass)[0];
    if (!star) return FAR_SUN;
    const away = add(star.position, scale(position, -1));
    // Desde la propia estrella no hay hacia dónde mirar.
    return scale(away, 1 / Math.max(Math.hypot(...away), 1));
  }

  /** Cuenta los eclipses que empiezan. */
  private watch(): void {
    for (const { moon, planet } of this.moons) {
      const away = add(moon.position, scale(planet.position, -1));
      const sun = this.sunFrom(planet.position);
      const ahead = dot(away, sun);
      const aside = Math.hypot(...add(away, scale(sun, -ahead)));
      let now: Eclipse | null = null;
      // Su sombra se estrecha muy poco en esa distancia: se toma tan ancha como él.
      if (ahead < 0 && aside < planet.radius) now = 'lunar';
      if (ahead > 0 && aside < planet.radius + moon.radius) now = 'solar';
      if (now && this.shadows.get(moon.id) !== now) {
        const known = this.eclipses.get(moon.id) ?? { lunar: 0, solar: 0 };
        this.eclipses.set(moon.id, { ...known, [now]: known[now] + 1 });
      }
      this.shadows.set(moon.id, now);
    }
  }

  private phaseOf(id: EntityId): Phase | null {
    const found = this.moons.find(({ moon }) => moon.id === id);
    if (!found) return null;
    const away = add(found.moon.position, scale(found.planet.position, -1));
    const sun = this.sunFrom(found.planet.position);
    const cosine = dot(away, sun) / Math.hypot(...away);
    // Del Sol hacia ella, en el sentido en que gira: hasta media vuelta, crece.
    return { lit: (1 - cosine) / 2, waxing: cross(sun, away)[1] > 0 };
  }

  /** Se ha estrellado, o ha salido volando de la mesa. */
  isGone(id: EntityId): boolean {
    if (this.orbits.absorbed.has(id)) return true;
    const at = this.current.get(id);
    return at !== undefined && Math.hypot(...at) > orreryOf(this.table)!.radius * SIGHT;
  }

  /** Dónde se ve un astro. `frame`: dónde está ahora la mesa. */
  poseOf(id: EntityId, frame: Transform, alpha: number): Transform | null {
    const [from, to, start] = [this.previous, this.current, this.start].map((m) => m.get(id));
    if (!from || !to || !start) return null;
    const risen = lerp(this.wasRisen, this.risen, alpha);
    const eased = risen * risen * (3 - 2 * risen);
    const [x, y, z] = [0, 1, 2].map((i) => lerp(from[i as 0], to[i as 0], alpha)) as [
      number,
      number,
      number,
    ];
    const { plane } = orreryOf(this.table)!;
    return compose(frame, {
      position: [x, lerp(start[1], plane + y, eased), z],
      rotation: IDENTITY,
    });
  }

  readingOf(id: EntityId): AstroReading | null {
    const eclipses = this.eclipses.get(id) ?? { lunar: 0, solar: 0 };
    const into = this.orbits.absorbed.get(id);
    if (into !== undefined)
      return { state: 'absorbed', around: into, orbit: null, phase: null, eclipse: null, eclipses };
    const body = this.orbits.bodies.find((one) => one.id === id);
    if (!body) return null;
    const center = centersOf(this.orbits.bodies).get(id);
    return {
      state: this.isGone(id) ? 'lost' : 'orbit',
      around: center?.leader.id ?? null,
      orbit: center ? orbitOf(body, center) : null,
      phase: this.phaseOf(id),
      eclipse: this.shadows.get(id) ?? null,
      eclipses,
    };
  }

  /** Desde dónde se está mirando el cielo; null, desde ninguno. */
  watched: EntityId | null = null;

  /** Un eclipse pasaría en un fotograma: si alguien lo mira, la mesa lo enseña despacio. */
  private isNearEclipse(): boolean {
    const here = this.orbits.bodies.find(({ id }) => id === this.watched);
    if (!here || this.stars.has(here.id)) return false;
    const sun = this.sunFrom(here.position);
    return this.orbits.bodies.some((one) => {
      if (one === here || this.stars.has(one.id)) return false;
      const away = add(one.position, scale(here.position, -1));
      const far = Math.hypot(...away);
      const aside = Math.hypot(...cross(away, sun)) / far;
      // Por delante del Sol, o por detrás, en la sombra de donde se mira.
      const isBehind = dot(away, sun) < 0;
      const own = one.radius / far;
      return far < HILL_FAR && aside < NEARLY + own + (isBehind ? here.radius / far : 0);
    });
  }

  /** Lo que se ve desde un astro, de lo más lejano a lo más cercano; null si ya no está. */
  skyFrom(id: EntityId): readonly Sighting[] | null {
    const { bodies } = this.orbits;
    const here = bodies.find((one) => one.id === id);
    if (!here || this.isGone(id)) return null;
    const star = bodies
      .filter((one) => one !== here && this.stars.has(one.id))
      .sort((a, b) => b.mass - a.mass)[0];
    const sun = this.sunFrom(here.position);
    const sunFar = star ? distance(star.position, here.position) : AU;
    const sunRadius = star?.radius ?? FAR_SUN_RADIUS;
    const farSun: Sighting = {
      id: FAR_SUN_ID,
      way: toEcliptic(FAR_SUN),
      sun: toEcliptic(FAR_SUN),
      size: Math.asin(FAR_SUN_RADIUS / AU),
      isStar: true,
      shade: null,
    };
    const shadeOf = (one: CelestialBody): Shade | null => {
      if (this.stars.has(one.id) || this.stars.has(here.id)) return null;
      const away = add(one.position, scale(here.position, -1));
      const shade = shadeOn(away, one.radius, here.radius, sun, sunRadius, sunFar);
      return shade && { ...shade, offset: toEcliptic(shade.offset) };
    };
    const found = bodies
      .filter((one) => one !== here && !this.isGone(one.id))
      .map((one) => ({ one, far: distance(one.position, here.position) }))
      .sort((a, b) => b.far - a.far)
      .map(({ one, far }) => ({
        id: one.id,
        way: toEcliptic(scale(add(one.position, scale(here.position, -1)), 1 / far)),
        sun: toEcliptic(this.sunFrom(one.position)),
        size: Math.asin(Math.min(1, one.radius / far)),
        isStar: this.stars.has(one.id),
        shade: shadeOf(one),
      }));
    return this.stars.size === 0 ? [farSun, ...found] : found;
  }

  get reading(): TableReading {
    return { days: this.days, pace: this.pace, risen: this.wasRisen === 1 };
  }

  /** Velocidad de un astro respecto a su centro, en el sistema del mundo y sin escala. */
  headingOf(id: EntityId, frame: Transform): Vec3 | null {
    const body = this.orbits.bodies.find((one) => one.id === id);
    const center = body && centersOf(this.orbits.bodies).get(id);
    if (!center) return null;
    return rotate(frame.rotation, add(body.velocity, scale(center.velocity, -1)));
  }

  /** El astro que se ve en una dirección, y a cuántos m. */
  pick(
    origin: Vec3,
    direction: Vec3,
    frame: Transform,
    radiusOf: (id: EntityId) => number,
  ): { id: EntityId; far: number } | null {
    let found: { id: EntityId; far: number } | null = null;
    for (const id of this.start.keys()) {
      if (this.isGone(id)) continue;
      const { position } = this.poseOf(id, frame, 1)!;
      const reach = add(position, scale(origin, -1));
      const along = reach.reduce((sum, n, i) => sum + n * direction[i as 0], 0);
      if (along <= 0) continue;
      const miss = distance(position, add(origin, scale(direction, along)));
      // Los pequeños se dejan coger con algo de margen.
      if (miss > Math.max(radiusOf(id), 0.015)) continue;
      if (!found || along < found.far) found = { id, far: along };
    }
    return found;
  }

  private capture(): void {
    const { span, radius, toScale } = orreryOf(this.table)!;
    this.current = new Map(this.current);
    const { bodies } = this.orbits;
    for (const { id, position } of bodies) {
      const spread = toScale ? undefined : this.spreads.get(id);
      const host = spread && bodies.find((one) => one.id === spread.host);
      const apart = host && scale(add(position, scale(host.position, -1)), spread.times);
      const shown = apart ? add(host.position, apart) : position;
      this.current.set(id, scale(shown, radius / span));
    }
  }
}
