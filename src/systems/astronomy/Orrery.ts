import {
  add,
  clamp,
  compose,
  distance,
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
import { centersOf, DAY, launch, orbitOf, Orbits, type CelestialBody, type Orbit } from './Orbits';

/** Radios de la mesa sobre ella en los que se puede dejar un astro. */
const HEADROOM = 1;
/** Radios de la mesa a partir de los que un astro que se escapa deja de verse. */
const SIGHT = 1.6;
/** s que tardan los astros en subir de la mesa al plano de las órbitas. */
const RISES = 0.8;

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

export interface AstroReading {
  readonly state: 'orbit' | 'absorbed' | 'lost';
  /** Alrededor de quién gira, o quién se lo ha tragado; null si es el centro. */
  readonly around: EntityId | null;
  readonly orbit: Orbit | null;
}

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
    const models = new Map(astros.map((astro) => [astro.id, celestialOf(astro)!]));
    launch(bodies, (id) => models.get(id)!);
    this.orbits = new Orbits(bodies);
    this.capture();
    this.previous = this.current;
  }

  has(id: EntityId): boolean {
    return this.start.has(id);
  }

  /** `share`: su mando, que acelera o detiene el tiempo. */
  step(dt: number, share: number): void {
    this.wasRisen = this.risen;
    this.risen = clamp(this.risen + dt / RISES, 0, 1);
    this.previous = this.current;
    const wanted = dt * share * orreryOf(this.table)!.rate * DAY;
    if (wanted <= 0) return;
    const passed = this.orbits.advance(wanted);
    this.days += passed / DAY;
    this.pace = lerp(this.pace, passed / wanted, 0.05);
    this.capture();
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
    const into = this.orbits.absorbed.get(id);
    if (into !== undefined) return { state: 'absorbed', around: into, orbit: null };
    const body = this.orbits.bodies.find((one) => one.id === id);
    if (!body) return null;
    const center = centersOf(this.orbits.bodies).get(id);
    return {
      state: this.isGone(id) ? 'lost' : 'orbit',
      around: center?.leader.id ?? null,
      orbit: center ? orbitOf(body, center) : null,
    };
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
    const { span, radius } = orreryOf(this.table)!;
    this.current = new Map(this.current);
    for (const { id, position } of this.orbits.bodies) {
      this.current.set(id, scale(position, radius / span));
    }
  }
}
