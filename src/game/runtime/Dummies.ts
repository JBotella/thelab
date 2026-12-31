import {
  add,
  compose,
  cross,
  distance,
  invert,
  rotate,
  scale,
  subtract,
  toLocal,
  ZERO,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { PLATES, type Ammo } from '@/entities/ballistics/data';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { getMaterial } from '@/materials/catalog';
import { cavityOf, CRUMB, Gel, MELTS } from '@/systems/ballistics/gel';
import { GEL_DENSITY, PARTS, REAL, toFigure, toPiece } from '@/systems/ballistics/figure';
import { energyOf, gelReach, strike } from '@/systems/ballistics/impact';
import { toWorld } from '@/systems/electricity/terminals';
import type { DummyReading, GelHit } from '@/systems/apparatus/types';
import type { Flame } from './GameRuntime';

/** s entre dos repasos del calor, y trozos sueltos que se guardan de cada uno. */
const EVERY = 0.1;
const LOOSE = 14;
/** Parte de lo que da una llama que se queda en el gel, y m que puede pasar de donde choca. */
const TAKEN = 0.35;
const BEYOND = 0.09;
/** kPa desde los que vale la pena mirar lo que le hace una onda. */
const HARMS = 250;
/** m/s que da como mucho una explosión a un trozo suelto. */
const FASTEST = 25;
/** m a los que prende lo de al lado. */
const NEAR = 0.06;

/** J/m² por debajo de los que una bala rebota en la piel. */
const BOUNCES = 2e5;
const GEL = PLATES.find(({ kind }) => kind === 'gel')!;
/** m/s que cambia en un paso para que sea un golpe, los que lo dan por acabado, y s que dura como mucho. */
const KNOCKS = 1.2;
const ENDS = 0.5;
const LONGEST = 0.15;
/** s en los que se promedia lo que aprieta la aceleración. */
const FEELS = 0.05;
const G = 9.81;

export const isDummy = ({ type }: Pick<EntityRecord, 'type'>) => type === 'ballistics.dummy';

/** El maniquí, o un trozo suyo, y dónde está. */
export interface Lump {
  readonly gel: Gel;
  /** null: es la pieza, y se mueve con ella. */
  readonly body: DynamicBody | null;
  /** Cómo estaba girado al soltarse: su cuerpo nace sin girar. */
  readonly turned: Transform;
}

/** Gel que salta: cuánto, de 0 a 1, y hacia dónde. */
export interface Splash {
  readonly id: EntityId;
  readonly at: Vec3;
  readonly along: Vec3;
  readonly amount: number;
}

export interface DummyStats {
  shots: number;
  /** J que se ha quedado, y mm que ha entrado la última bala. */
  absorbed: number;
  depth: number | null;
  /** kPa del mayor pico que le ha llegado. */
  peak: number;
  /** Lo que aprieta la aceleración ahora y lo que más ha apretado, en g; y m/s que perdió en el peor golpe. */
  force: number;
  hardest: number;
  knock: number;
}

/** Lo que se sigue de un trozo para saber si se ha dado un golpe. */
interface Ride {
  body: DynamicBody;
  velocity: Vec3;
  /** Lo que ha cambiado desde que empezó el golpe, s que lleva, y dónde ha sido. */
  knock: { change: Vec3; time: number; at: Vec3 | null; hard: number } | null;
}

interface Dummy {
  readonly height: number;
  readonly posture: number;
  readonly rides: Map<Lump, Ride>;
  lumps: Lump[];
  stats: DummyStats;
}

export interface DummyScene {
  readonly physics: PhysicsWorld;
  readonly world: WorldDocument;
  readonly poseOf: (entity: EntityRecord) => Transform;
  readonly bodyOf: (id: EntityId) => DynamicBody | null;
  readonly reshape: (id: EntityId, shapes: readonly PlacedShape[], density: number) => void;
  readonly isGone: (id: EntityId) => boolean;
  /** Está en marcha; si no, la despierta. */
  readonly wake: (id: EntityId) => boolean;
  readonly destroy: (id: EntityId) => void;
  readonly isShielded: (from: Vec3, to: Vec3) => boolean;
  /** Dónde toca otras cosas, y con cuántos N·s. */
  readonly contactsOf: (id: EntityId) => { readonly point: Vec3; readonly impulse: number }[];
}

/** Algo que calienta lo que tiene al lado. */
export interface Hot {
  readonly isNear: (at: Vec3) => boolean;
  readonly celsius: number;
}

/** Los maniquíes de gel. Al volver a construir, cada uno vuelve a estar entero. */
export class Dummies {
  private readonly all = new Map<EntityId, Dummy>();
  private wait = 0;
  private splashes: Splash[] = [];

  /** Los trozos de uno; el primero, si queda algo, es la pieza. */
  lumpsOf(id: EntityId): readonly Lump[] {
    return this.all.get(id)?.lumps ?? [];
  }

  statsOf(entity: EntityRecord): DummyReading {
    const dummy = this.of(entity);
    const own = dummy.lumps.find(({ body }) => !body)?.gel;
    return {
      ...dummy.stats,
      share: own?.share ?? 0,
      hottest: Math.max(20, ...dummy.lumps.map(({ gel }) => gel.hottest)),
      burning: dummy.lumps.some(({ gel }) => gel.isBurning),
      missing: own?.missing ?? [...PARTS],
    };
  }

  /** Arde alguno. */
  get isBurning(): boolean {
    return [...this.all.values()].some(({ lumps }) => lumps.some(({ gel }) => gel.isBurning));
  }

  /** Le ha pasado algo. */
  hasChanged(id: EntityId): boolean {
    return (this.all.get(id)?.lumps ?? []).some(({ gel, body }) => body || gel.version > 0);
  }

  takeSplashes(): Splash[] {
    return this.splashes.splice(0);
  }

  /** Crea el que falte, y uno nuevo si ha cambiado de talla. */
  of(entity: EntityRecord): Dummy {
    const height = entity.params.height!;
    const posture = entity.params.posture!;
    const known = this.all.get(entity.id);
    if (known?.height === height && known.posture === posture) return known;
    const fresh: Dummy = {
      height,
      posture,
      rides: new Map(),
      lumps: [
        {
          gel: new Gel(height, posture),
          body: null,
          turned: { position: ZERO, rotation: [0, 0, 0, 1] },
        },
      ],
      stats: { shots: 0, absorbed: 0, depth: null, peak: 0, force: 1, hardest: 1, knock: 0 },
    };
    this.all.set(entity.id, fresh);
    return fresh;
  }

  forget(id: EntityId, physics: PhysicsWorld): void {
    for (const { body } of this.all.get(id)?.lumps ?? []) if (body) physics.removeBody(body.handle);
    this.all.delete(id);
  }

  private *each(scene: DummyScene): Generator<{ entity: EntityRecord; dummy: Dummy }> {
    for (const entity of Object.values(scene.world.entities))
      if (isDummy(entity)) yield { entity, dummy: this.of(entity) };
  }

  /** Dónde está un trozo. `alpha`: entre los dos últimos pasos. */
  poseOf({ body, turned }: Lump, own: Transform, alpha = 1): Transform {
    return body ? compose(body.poseAt(alpha), turned) : own;
  }

  // ---------- Balas ----------
  /** Lo que se encontraría una bala, trozo a trozo. */
  hitsAlong(from: Vec3, along: Vec3, reach: number, scene: DummyScene): GelHit[] {
    const found: GelHit[] = [];
    for (const { entity, dummy } of this.each(scene)) {
      for (const lump of dummy.lumps) {
        if (!lump.body && scene.isGone(entity.id)) continue;
        const pose = this.poseOf(lump, scene.poseOf(entity));
        const { gel } = lump;
        const start = toFigure(lump.gel.body, toLocal(pose, from), dummy.height);
        const way = rotate(invert(pose.rotation), along);
        const spans = gel.spans(start, way, reach / gel.size);
        if (spans.length === 0) continue;
        const near = spans[0]![0] * gel.size;
        found.push({
          id: entity.id,
          near,
          metres: spans.at(-1)![1] * gel.size - near,
          pass: (ammo, speed) =>
            this.pass({ entity, dummy, lump, start, way, along, spans }, ammo, speed, scene),
        });
      }
    }
    return found;
  }

  private pass(
    {
      entity,
      dummy,
      lump,
      start,
      way,
      along,
      spans,
    }: {
      readonly entity: EntityRecord;
      readonly dummy: Dummy;
      readonly lump: Lump;
      readonly start: Vec3;
      readonly way: Vec3;
      readonly along: Vec3;
      readonly spans: readonly (readonly [number, number])[];
    },
    ammo: Ammo,
    arrives: number,
    scene: DummyScene,
  ) {
    const { gel } = lump;
    const tracks: Parameters<Gel['pierce']>[0][] = [];
    let speed = arrives;
    let depth = 0;
    for (const [enters, leaves] of spans) {
      if (speed <= 0) break;
      const thick = (leaves - enters) * gel.size;
      const bounces = energyOf(ammo.mass, speed) / ((Math.PI * ammo.diameter ** 2) / 4) < BOUNCES;
      const impact = strike(ammo, GEL, thick, speed);
      if (bounces) {
        speed = 0;
        break;
      }
      const long = Math.max(impact.depth, 0.004);
      const reach = gelReach(ammo, GEL_DENSITY);
      const arrived = speed;
      // El canal es más ancho donde va más deprisa: se dibuja a tramos.
      const parts = Math.max(1, Math.ceil(long / 0.05));
      for (let i = 0; i < parts; i++) {
        const [a, b] = [(long * i) / parts, (long * (i + 1)) / parts];
        const fades = (metres: number) => arrived * Math.exp(-metres / reach);
        const force = (energyOf(ammo.mass, fades(a)) - energyOf(ammo.mass, fades(b))) / (b - a);
        const { stays, opens } = cavityOf(force, ammo.diameter);
        const at = (metres: number) => add(start, scale(way, enters + metres / gel.size));
        tracks.push({
          from: at(a),
          to: at(b),
          radius: Math.sqrt(stays / Math.PI) / gel.size,
          burst: Math.sqrt(opens / Math.PI) / gel.size,
          enters: i === 0,
          leaves: i === parts - 1 && impact.through,
          slug: i === parts - 1 && !impact.through ? ammo.diameter / gel.size : null,
        });
      }
      depth += impact.depth;
      speed = impact.leaves;
    }
    const leaves = speed;
    const absorbed = energyOf(ammo.mass, arrives) - energyOf(ammo.mass, leaves);
    const land = () => {
      if (this.all.get(entity.id) !== dummy || !dummy.lumps.includes(lump)) return;
      for (const track of tracks) gel.pierce(track);
      Object.assign(dummy.stats, {
        shots: dummy.stats.shots + 1,
        absorbed: dummy.stats.absorbed + absorbed,
        depth: depth * 1000,
      });
      const pose = this.poseOf(lump, scene.poseOf(entity));
      const splash = (track: (typeof tracks)[number], end: 'from' | 'to', toward: Vec3) =>
        this.splashes.push({
          id: entity.id,
          at: toWorld(pose, toPiece(gel.body, track[end], dummy.height)),
          along: toward,
          amount: Math.min(1, track.radius * gel.size * 18),
        });
      for (const track of tracks) {
        if (track.enters) splash(track, 'from', scale(along, -1));
        if (track.leaves) splash(track, 'to', along);
      }
      const push = scale(along, ammo.mass * (arrives - leaves));
      lump.body?.addVelocity(scale(push, lump.body.inverseMass), ZERO);
    };
    return { leaves, depth, land };
  }

  // ---------- Ondas ----------
  /** Una onda así le haría algo. */
  isHarmedBy(
    entity: EntityRecord,
    from: Vec3,
    peakAt: (metres: number) => number,
    scene: DummyScene,
  ) {
    const pose = scene.poseOf(entity);
    const [, y] = toLocal(pose, from);
    const half =
      (this.of(entity).lumps[0]?.gel.body.size[1] ?? 0) * (entity.params.height! / REAL / 2);
    // El punto más cercano de su eje: así cuenta lo mismo por abajo que por arriba.
    const near = toWorld(pose, [0, Math.min(half, Math.max(-half, y)), 0]);
    const away = Math.max(0.03, distance(near, from) - 0.12 * (entity.params.height! / REAL));
    return peakAt(away) > HARMS && !scene.isShielded(from, near);
  }

  /** `strength`: Pa·s de la onda a tantos m. */
  blast(
    from: Vec3,
    peakAt: (metres: number) => number,
    strength: (at: Vec3) => number,
    scene: DummyScene,
  ): void {
    for (const { entity, dummy } of this.each(scene)) {
      for (const lump of dummy.lumps) {
        if (!lump.body && scene.isGone(entity.id)) continue;
        const pose = this.poseOf(lump, scene.poseOf(entity));
        const center = lump.body?.center ?? pose.position;
        const pushed = strength(center);
        if (pushed <= 0) continue;
        const local = toFigure(lump.gel.body, toLocal(pose, from), dummy.height);
        const { gel } = lump;
        const before = gel.share;
        const peak = gel.blast(local, (metres) => peakAt(Math.max(0.03, metres * gel.size)));
        dummy.stats.peak = Math.max(dummy.stats.peak, peak);
        const lost = before - gel.share;
        const away = subtract(center, from);
        // Lo que lo empuja la onda no es un golpe contra nada.
        dummy.rides.delete(lump);
        const heading = scale(away, 1 / Math.max(Math.hypot(...away), 0.05));
        if (lost > 0.002) {
          const at = add(from, scale(heading, Math.min(0.15, Math.hypot(...away))));
          const amount = Math.min(1, 0.4 + lost * 4);
          this.splashes.push({ id: entity.id, at, along: heading, amount });
        }
        if (!lump.body) continue;
        const area = (gel.mass / GEL_DENSITY) ** (2 / 3);
        const speed = Math.min(FASTEST, pushed * area * lump.body.inverseMass);
        lump.body.addVelocity(scale(add(heading, [0, 0.35, 0]), speed), ZERO);
      }
    }
  }

  // ---------- Fuego ----------
  /** Las llamas que le dan: la primera piel que encuentran. */
  lick(flames: Iterable<Flame>, dt: number, scene: DummyScene): void {
    for (const { from, along, length, model } of flames) {
      let best: { lump: Lump; at: Vec3; away: number; id: EntityId } | null = null;
      for (const { entity, dummy } of this.each(scene)) {
        for (const lump of dummy.lumps) {
          if (!lump.body && scene.isGone(entity.id)) continue;
          const pose = this.poseOf(lump, scene.poseOf(entity));
          const start = toFigure(lump.gel.body, toLocal(pose, from), dummy.height);
          const way = rotate(invert(pose.rotation), along);
          const { size } = lump.gel;
          const reach = Math.min(model.reach, length + BEYOND);
          const away = lump.gel.spans(start, way, reach / size)[0]?.[0];
          if (away === undefined || away * size >= (best?.away ?? Infinity)) continue;
          const at = add(start, scale(way, away));
          best = { lump, at, away: away * size, id: entity.id };
        }
      }
      if (!best || (!best.lump.body && !scene.wake(best.id))) continue;
      const { gel } = best.lump;
      gel.warmAt(best.at, model.radius / gel.size, model.power * TAKEN * dt, dt);
    }
  }

  /** Un láser que acaba en él. */
  warm(entity: EntityRecord, point: Vec3, joules: number, scene: DummyScene): void {
    const { height, lumps } = this.of(entity);
    const own = lumps.find(({ body }) => !body);
    if (own && scene.wake(entity.id))
      own.gel.warmAt(
        toFigure(own.gel.body, toLocal(scene.poseOf(entity), point), height),
        0,
        joules,
      );
  }

  /** Apaga lo que está cerca. Devuelve los que ardían. */
  douse(isNear: (at: Vec3) => boolean, dt: number, ambient: number, scene: DummyScene): void {
    for (const { lump, toRoom } of this.placed(scene))
      lump.gel.douse((at) => isNear(toRoom(at)), dt, ambient);
  }

  private *placed(scene: DummyScene) {
    for (const { entity, dummy } of this.each(scene)) {
      for (const lump of dummy.lumps) {
        if (!lump.body && scene.isGone(entity.id)) continue;
        const pose = this.poseOf(lump, scene.poseOf(entity));
        const toRoom = (at: Vec3) => toWorld(pose, toPiece(lump.gel.body, at, dummy.height));
        yield { entity, dummy, lump, pose, toRoom };
      }
    }
  }

  /** El centro de lo que arde de cada trozo. */
  fires(scene: DummyScene): Vec3[] {
    if (!this.isBurning) return [];
    return [...this.placed(scene)].flatMap(({ lump, toRoom }) => {
      const flames = lump.gel.flames();
      if (flames.length === 0) return [];
      return [toRoom(scale(flames.reduce(add, ZERO), 1 / flames.length))];
    });
  }

  /** Lo que arde de alguno está cerca de una caja, o la toca. */
  burnsBeside(
    { min, max }: { readonly min: Vec3; readonly max: Vec3 },
    scene: DummyScene,
  ): boolean {
    for (const { lump, toRoom } of this.placed(scene)) {
      if (!lump.gel.isBurning) continue;
      for (const at of lump.gel.flames())
        if (toRoom(at).every((n, i) => n > min[i]! - NEAR && n < max[i]! + NEAR)) return true;
    }
    return false;
  }

  /** °C de la piel en un punto del mundo; null si ahí no hay. */
  celsiusAt(id: EntityId, own: Transform, point: Vec3) {
    const dummy = this.all.get(id);
    const lump = dummy?.lumps.find(({ body }) => !body);
    return lump ? lump.gel.at(toFigure(lump.gel.body, toLocal(own, point), dummy!.height)) : null;
  }

  /** `hots`: lo que quema a su alrededor. */
  burn(
    elapsed: number,
    ambient: number,
    hasAir: boolean,
    hots: () => readonly Hot[],
    scene: DummyScene,
  ): void {
    this.wait += elapsed;
    if (this.wait < EVERY) return;
    const dt = this.wait;
    this.wait = 0;
    if (![...this.each(scene)].length) return;
    const around = hots();
    for (const { entity, lump, pose, toRoom } of this.placed(scene)) {
      const { gel } = lump;
      for (const { isNear, celsius } of around)
        if (celsius > MELTS * 0.6) gel.expose((at) => isNear(toRoom(at)), celsius, dt);
      gel.step(dt, ambient, hasAir, rotate(invert(pose.rotation), [0, 1, 0]));
      if (gel.isBurning && !lump.body) scene.wake(entity.id);
    }
  }

  // ---------- Golpes ----------
  /** Lo que nota cada trozo al moverse: si se frena de golpe, se ha dado contra algo. */
  feel(dt: number, scene: DummyScene, weight: Vec3): void {
    for (const { entity, dummy, lump, pose } of this.placed(scene)) {
      const body = lump.body ?? scene.bodyOf(entity.id);
      const { stats, rides } = dummy;
      if (!body || body.isFrozen) {
        rides.delete(lump);
        if (!lump.body) stats.force = 1;
        continue;
      }
      const arm = subtract(pose.position, body.center);
      const velocity = lump.body
        ? body.velocity
        : add(body.velocity, cross(body.angularVelocity, arm));
      const ride = rides.get(lump);
      if (!ride || ride.body !== body) {
        rides.set(lump, { body, velocity, knock: null });
        continue;
      }
      // Caer no aprieta; estar apoyado, sí.
      const change = subtract(subtract(velocity, ride.velocity), scale(weight, dt));
      ride.velocity = velocity;
      const size = Math.hypot(...change);
      if (!lump.body) {
        stats.force += (size / dt / G - stats.force) * Math.min(1, dt / FEELS);
        stats.hardest = Math.max(stats.hardest, stats.force);
      }
      const { knock } = ride;
      if (!knock && size < KNOCKS) continue;
      const now = (ride.knock ??= { change: ZERO, time: 0, at: null, hard: 0 });
      now.change = add(now.change, change);
      now.time += dt;
      if (!lump.body) {
        const [hit] = scene.contactsOf(entity.id).sort((a, b) => b.impulse - a.impulse);
        if (hit && hit.impulse > now.hard)
          [now.hard, now.at] = [
            hit.impulse,
            toFigure(lump.gel.body, toLocal(pose, hit.point), dummy.height),
          ];
      }
      if (size > ENDS && now.time < LONGEST) continue;
      ride.knock = null;
      const lost = Math.hypot(...now.change);
      if (!lump.body) stats.knock = Math.max(stats.knock, lost);
      const toward = rotate(invert(pose.rotation), scale(now.change, -1 / Math.max(lost, 1e-6)));
      const before = lump.gel.share;
      lump.gel.crash(lost, toward, lump.body || now.at ? { at: now.at } : null);
      const gone = before - lump.gel.share;
      if (gone > 0.001)
        this.splashes.push({
          id: entity.id,
          at: pose.position,
          along: scale(now.change, 1 / lost),
          amount: Math.min(1, 0.3 + gone * 5),
        });
    }
  }

  // ---------- Romperse ----------
  /** Suelta lo que ya no está unido, y rehace con lo que choca cada trozo. */
  settle(scene: DummyScene): void {
    for (const { entity, dummy } of this.each(scene)) {
      if (!dummy.lumps.some(({ gel }) => gel.torn)) continue;
      // Sin estar en marcha no hay cuerpo que rehacer: se espera a que despierte.
      if (!scene.isGone(entity.id) && !scene.wake(entity.id)) continue;
      const next: Lump[] = [];
      for (const lump of dummy.lumps) {
        if (!lump.gel.torn) {
          next.push(lump);
          continue;
        }
        next.push(...this.split(entity, dummy, lump, scene));
      }
      const kept = next.filter(({ body }) => !body);
      const loose = next.filter(({ body }) => body).sort((a, b) => b.gel.mass - a.gel.mass);
      for (const { body } of loose.slice(LOOSE)) scene.physics.removeBody(body!.handle);
      dummy.lumps = [...kept, ...loose.slice(0, LOOSE)];
    }
  }

  private split(entity: EntityRecord, dummy: Dummy, lump: Lump, scene: DummyScene): Lump[] {
    const { gel } = lump;
    gel.torn = false;
    const pieces = gel.pieces();
    const big = pieces.filter((piece) => piece.size >= CRUMB);
    const pose = this.poseOf(lump, scene.poseOf(entity));
    const old = lump.body ?? scene.bodyOf(entity.id);
    const velocity = old?.velocity ?? ZERO;
    const own = big[0];
    const loose = big.slice(1).map((piece) => new Gel(dummy.height, dummy.posture, gel, piece));
    const found: Lump[] = [];
    const add = (one: Gel, turned: Quat4) =>
      found.push(this.release(one, pose, velocity, turned, scene));
    if (!own) {
      // Solo quedan migas.
      if (lump.body) scene.physics.removeBody(lump.body.handle);
      else scene.destroy(entity.id);
      gel.keep(new Set());
      return [];
    }
    gel.keep(own);
    if (lump.body) {
      scene.physics.removeBody(lump.body.handle);
      add(gel, pose.rotation);
    } else {
      const shapes = gel.shapes();
      scene.reshape(entity.id, shapes, densityFor(gel, shapes));
      found.push(lump);
    }
    for (const one of loose) add(one, pose.rotation);
    return found;
  }

  private release(
    gel: Gel,
    pose: Transform,
    velocity: Vec3,
    rotation: Quat4,
    { physics }: DummyScene,
  ): Lump {
    const shapes = gel.shapes();
    const physical = { ...getMaterial('ballistic-gel').physical, density: densityFor(gel, shapes) };
    const body = physics.addDynamicBody([{ transform: pose, shapes, physical }]);
    body.addVelocity(velocity, ZERO);
    return { gel, body, turned: { position: ZERO, rotation } };
  }

  step(dt: number, isPaused: (id: EntityId) => boolean): void {
    for (const [id, { lumps }] of this.all) {
      for (const { body } of lumps) {
        if (!body) continue;
        if (isPaused(id)) body.freeze();
        else body.unfreeze();
        body.capture(dt);
      }
    }
  }
}

type Quat4 = Transform['rotation'];

/** kg/m³ de unas cajas para que pesen lo que el gel que llevan. */
const densityFor = (gel: Gel, shapes: readonly PlacedShape[]): number => {
  const volume = shapes.reduce(
    (sum, { shape }) => sum + (shape.kind === 'box' ? shape.width * shape.height * shape.depth : 0),
    0,
  );
  return gel.mass / Math.max(volume, 1e-9);
};
