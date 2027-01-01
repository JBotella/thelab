import {
  add,
  compose,
  clamp,
  cross,
  distance,
  dot,
  invert,
  multiply,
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
import type { BodyHandle, PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { type Ammo } from '@/entities/ballistics/data';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { getMaterial } from '@/materials/catalog';
import { cavityOf, CRUMB, Gel, type Track } from '@/systems/ballistics/gel';
import {
  GEL_DENSITY,
  jointsOf,
  PARTS,
  REAL,
  toFigure,
  toPiece,
  TRUNK_PART,
} from '@/systems/ballistics/figure';
import type { CrashRecord, CrashSample } from '@/systems/ballistics/injury';
import { stuffOf } from '@/systems/ballistics/stuff';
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
/** m/s que le tiene que dar para tirarlo. */
const SHOVED = 0.6;
/** m a los que prende lo de al lado. */
const NEAR = 0.06;

/** J/m² por debajo de los que una bala rebota en la piel. */
const BOUNCES = 2e5;
/** m/s que cambia en un paso para que sea un golpe, los que lo dan por acabado, y s que dura como mucho. */
const KNOCKS = 1.2;
const ENDS = 0.5;
const LONGEST = 0.15;
/** s en los que se promedia lo que aprieta la aceleración. */
const FEELS = 0.05;
const G = 9.81;
/** g desde los que se empieza a medir un choque, s que se miden, y pasos de antes que se enseñan. */
const CRASHES = 6;
const MEASURES = 0.35;
const LEADS = 4;
/** s en los que otro golpe es del mismo choque. */
const AFTERMATH = 3;
const METERS = [0, 1, TRUNK_PART] as const;
/** Coseno de lo que se inclina antes de perder el equilibrio. */
const TIPS = Math.cos(0.24);
/** Por segundo, lo que frenan sus uniones, y lo que se acercan a un tope: no chocan de golpe con él. */
const STIFF = 5;
const STOPS = 16;
/** rad/s a los que como mucho vuelve de un tope. */
const RETURNS = 6;
/** Lo que tira de la columna hacia su sitio a quien va atado a un asiento, y lo que la frena: 1/s² y 1/s. */
const BACK = 60;
const BACK_SLOWS = 13;
/** rad/s por debajo de los que se la deja en paz, para que acabe quieto. */
const SETTLED = 0.03;
/** Lo que presenta al aire una parte, por su coeficiente, comparado con la cara de un cubo igual. */
const FACES = 1.2;
/** Las opciones del cinturón. */
const [THREE_POINTS, NO_BELT] = [1, 2];
/** N que aguanta cada banda antes de ceder, y la parte que sujeta. */
const LAP = { part: TRUNK_PART, force: 9000 } as const;
const SHOULDER = { part: 1, force: 6000 } as const;
/** Partes de su altura que da de sí antes de endurecerse, cuánto, y a las que se rompe. */
const GIVES = 0.14;
const HARDENS = 5;
/** Con airbag, la banda del pecho cede antes: el resto lo frena él. */
const EASED = 0.4;
const SNAPS = 0.6;
/** Las partes que chocan con el vehículo en el que van: la cabeza y el pecho. */
const STRIKES: readonly number[] = [0, 1];
/** El asiento: m que puede irse sin dejar de apoyarse en él, 1/s con los que lo devuelve, y N que aguanta. */
const SEAT = { ahead: 0.35, above: 0.12, back: 12, force: 30_000 } as const;
/** 1/s con los que vuelve a su sitio, y N·m con los que el asiento lo mantiene derecho. */
const TAKES_BACK = 5;
const SITS_BACK = 4;
const HUGS = 260;
/** El airbag: s en los que está lleno, m por delante de su sitio que ocupa, y N con los que frena. */
const BAG = {
  opens: 0.015,
  empties: 0.7,
  from: 0.02,
  to: 0.9,
  firm: 0.3,
  holds: [
    { part: 0, force: 1400 },
    { part: 1, force: 7500 },
  ],
} as const;
/** El casco: m de espuma, y m/s² con los que cede. */
const FOAM = 0.03;
const FOAM_GIVES = 700;
/** Parte de un golpe que le llega a la cabeza con él. */
const SHELL = 0.45;
/** s entre dos veces que se rehace el cuerpo de uno que arde. */
const REMAKES = 0.8;
const AXES: readonly Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

export const isDummy = ({ type }: Pick<EntityRecord, 'type'>) => type === 'ballistics.dummy';

/** Los cuerpos propios de un trozo: el de la pieza no está. */
const bodiesOf = ({ body, limbs }: Lump): DynamicBody[] => [
  ...(body ? [body] : []),
  ...[...(limbs?.values() ?? [])].map((limb) => limb.body),
];

/** Un cuerpo con una parte del maniquí. */
export interface Limb {
  readonly body: DynamicBody;
  /** Cómo estaba girado al soltarse: su cuerpo nace sin girar. */
  readonly turned: Transform;
}

/** El maniquí, o un trozo suyo, y dónde está. */
export interface Lump {
  readonly gel: Gel;
  /** null: es la pieza, y se mueve con ella. */
  readonly body: DynamicBody | null;
  readonly turned: Transform;
  /** La parte que va en `body` cuando se dobla. */
  readonly trunk: number;
  /** Es el maniquí, y no algo que se le ha soltado: es lo que se mide. */
  readonly main: boolean;
  /** Las demás, cada una por su lado. null: va todo de una pieza. */
  readonly limbs: ReadonlyMap<number, Limb> | null;
}

/** Gel que salta: cuánto, de 0 a 1, y hacia dónde. */
export interface Splash {
  readonly id: EntityId;
  readonly at: Vec3;
  readonly along: Vec3;
  readonly amount: number;
  readonly materialId: string;
}

/** Cómo está un maniquí en un momento, para volver a verlo. */
export interface DummyFrame {
  readonly lumps: readonly Lump[];
  /** Dónde está cada parte de los que van sueltos. */
  readonly poses: ReadonlyMap<Lump, readonly Transform[]>;
  readonly bag: number | null;
  readonly isBelted: boolean;
  readonly isSnapped: boolean;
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
  velocity: Vec3;
  spin: Vec3;
  /** Lo que ha cambiado desde que empezó el golpe, s que lleva, y dónde ha sido. */
  knock: { change: Vec3; time: number; at: Vec3 | null; hard: number } | null;
}

/** Los acelerómetros: cabeza, pecho y cadera. */
interface Meter {
  /** m/s de cada una en el paso anterior. */
  before: readonly (Vec3 | null)[];
  /** m/s de la cadera en los últimos pasos. */
  paces: readonly number[];
  /** Los últimos pasos sin golpe: el principio de la gráfica. */
  recent: CrashSample[];
  running: { readonly id: number; readonly speed: number; samples: CrashSample[] } | null;
  done: CrashRecord | null;
  /** s a los que acabó de medirse. */
  at: number;
}
const newMeter = (): Meter => ({
  before: [],
  paces: [],
  recent: [],
  running: null,
  done: null,
  at: -Infinity,
});

interface Dummy {
  readonly height: number;
  readonly posture: number;
  readonly materialId: string;
  readonly rides: Map<DynamicBody, Ride>;
  /** Lo que le ha pasado en su asiento desde que ha chocado; null si no iba en uno, o si aún no. */
  ride: { snapped: boolean; age: number } | null;
  /** La cabeza dentro del casco: a cuánto va, y m que ha aplastado la espuma. */
  inside: { velocity: Vec3; pressed: Vec3 } | null;
  /** s del último repaso de su cuerpo. */
  remade: number;
  /** El choque que se está midiendo, o el último. */
  meter: Meter;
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
  /** kg/m³ del aire ahí, y m/s a los que va. */
  readonly airAt: (point: Vec3) => { readonly density: number; readonly wind: Vec3 };
  /** Va sujeto a otra pieza, como a un asiento. */
  readonly isStrapped: (id: EntityId) => boolean;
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
  private clock = 0;
  private crashes = 0;
  private splashes: Splash[] = [];

  /** Los trozos de uno; el primero, si queda algo, es la pieza. */
  lumpsOf(id: EntityId): readonly Lump[] {
    return this.all.get(id)?.lumps ?? [];
  }

  /** De quién es una parte doblada o un trozo suelto: su cuerpo no lleva el nombre de la pieza. */
  ownerOf(body: BodyHandle): EntityId | null {
    for (const [id, { lumps }] of this.all)
      if (lumps.some((lump) => bodiesOf(lump).some(({ handle }) => handle === body))) return id;
    return null;
  }

  /** El caído que tenga una parte a menos de `within` m de ahí. */
  nearest(point: Vec3, within: number): EntityId | null {
    let [found, least]: [EntityId | null, number] = [null, within];
    for (const [id, { lumps }] of this.all)
      for (const { center } of lumps.flatMap(bodiesOf)) {
        const away = distance(center, point);
        if (away < least) [found, least] = [id, away];
      }
    return found;
  }

  statsOf(entity: EntityRecord): DummyReading {
    const dummy = this.of(entity);
    const own = dummy.lumps.find(({ main }) => main)?.gel;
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
    return (this.all.get(id)?.lumps ?? []).some(
      ({ gel, body, limbs }) => body || limbs || gel.version > 0,
    );
  }

  takeSplashes(): Splash[] {
    return this.splashes.splice(0);
  }

  /** Crea el que falte, y uno nuevo si ha cambiado de talla. */
  of(entity: EntityRecord): Dummy {
    const height = entity.params.height!;
    const posture = entity.params.posture!;
    const known = this.all.get(entity.id);
    const { materialId } = entity;
    if (known?.height === height && known.posture === posture && known.materialId === materialId)
      return known;
    const fresh: Dummy = {
      height,
      posture,
      materialId,
      rides: new Map(),
      ride: null,
      inside: null,
      remade: -Infinity,
      meter: newMeter(),
      lumps: [
        {
          gel: new Gel(height, posture, stuffOf(materialId)),
          body: null,
          turned: { position: ZERO, rotation: [0, 0, 0, 1] },
          trunk: TRUNK_PART,
          main: true,
          limbs: null,
        },
      ],
      stats: { shots: 0, absorbed: 0, depth: null, peak: 0, force: 1, hardest: 1, knock: 0 },
    };
    this.all.set(entity.id, fresh);
    return fresh;
  }

  forget(id: EntityId, physics: PhysicsWorld): void {
    for (const lump of this.all.get(id)?.lumps ?? []) this.scrap(lump, physics);
    this.all.delete(id);
  }

  /** Quita sus cuerpos; el de la pieza no es suyo. */
  private scrap({ body, limbs }: Lump, physics: PhysicsWorld): void {
    if (body) physics.removeBody(body.handle);
    for (const limb of limbs?.values() ?? []) physics.removeBody(limb.body.handle);
  }

  private *each(scene: DummyScene): Generator<{ entity: EntityRecord; dummy: Dummy }> {
    for (const entity of Object.values(scene.world.entities))
      if (isDummy(entity)) yield { entity, dummy: this.of(entity) };
  }

  /** Dónde está un trozo, o una de sus partes si se dobla. `alpha`: entre los dos últimos pasos. */
  poseOf(
    { body, turned, limbs }: Lump,
    own: Transform,
    alpha = 1,
    part?: number | null,
  ): Transform {
    const limb = part === undefined || part === null ? undefined : limbs?.get(part);
    if (limb) return compose(limb.body.poseAt(alpha), limb.turned);
    return body ? compose(body.poseAt(alpha), turned) : own;
  }

  /** Cómo están todos ahora. */
  *frames(
    entities: Readonly<Record<EntityId, EntityRecord>>,
    scene: DummyScene,
  ): Iterable<readonly [EntityId, DummyFrame]> {
    for (const [id, { lumps }] of this.all) {
      const entity = entities[id];
      if (!entity) continue;
      const poses = new Map<Lump, Transform[]>();
      for (const lump of lumps) {
        if (!lump.body && !lump.limbs) continue;
        const own = scene.poseOf(entity);
        poses.set(
          lump,
          PARTS.map((_, part) => this.poseOf(lump, own, 1, part)),
        );
      }
      const [bag, isBelted, isSnapped] = [this.bagOf(id), scene.isStrapped(id), this.isSnapped(id)];
      yield [id, { lumps, poses, bag, isBelted, isSnapped }];
    }
  }

  /** Las partes que se mueven cada una por su lado; null, todo junto. */
  private partsOf({ trunk, limbs }: Lump): (number | null)[] {
    return limbs ? [trunk, ...limbs.keys()] : [null];
  }

  /** Lo que lleva una de sus partes, si no va parado. */
  private bodyOf(lump: Lump, part: number | null, id: EntityId, scene: DummyScene) {
    const limb = part === null ? undefined : lump.limbs?.get(part);
    return limb?.body ?? lump.body ?? scene.bodyOf(id);
  }

  // ---------- Balas ----------
  /** Lo que se encontraría una bala, trozo a trozo. */
  hitsAlong(from: Vec3, along: Vec3, reach: number, scene: DummyScene): GelHit[] {
    const found: GelHit[] = [];
    for (const { entity, dummy } of this.each(scene)) {
      for (const lump of dummy.lumps) {
        if (!lump.body && scene.isGone(entity.id)) continue;
        const { gel } = lump;
        const all = this.partsOf(lump).flatMap((part): Span[] => {
          const pose = this.poseOf(lump, scene.poseOf(entity), 1, part);
          const start = toFigure(gel.body, toLocal(pose, from), dummy.height);
          const way = rotate(invert(pose.rotation), along);
          return gel
            .spans(start, way, reach / gel.size, part)
            .map(([enters, leaves]) => ({ enters, leaves, start, way, part }));
        });
        // Doblado, dos partes se pueden pisar: no cuenta dos veces.
        const spans: Span[] = [];
        for (const span of all.sort((a, b) => a.enters - b.enters)) {
          const enters = Math.max(span.enters, spans.at(-1)?.leaves ?? -Infinity);
          if (span.leaves - enters > 0.001) spans.push({ ...span, enters });
        }
        if (spans.length === 0) continue;
        const near = spans[0]!.enters * gel.size;
        found.push({
          id: entity.id,
          near,
          metres: spans.at(-1)!.leaves * gel.size - near,
          pass: (ammo, speed) =>
            this.pass({ entity, dummy, lump, along, spans }, ammo, speed, scene),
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
      along,
      spans,
    }: {
      readonly entity: EntityRecord;
      readonly dummy: Dummy;
      readonly lump: Lump;
      readonly along: Vec3;
      readonly spans: readonly Span[];
    },
    ammo: Ammo,
    arrives: number,
    scene: DummyScene,
  ) {
    const { gel } = lump;
    const { stuff } = gel;
    const tracks: (Track & { readonly part: number | null })[] = [];
    let speed = arrives;
    let depth = 0;
    for (const [n, { enters, leaves, start, way, part }] of spans.entries()) {
      // De una parte a la de al lado no se sale al aire.
      const goesOn = n > 0 && enters - spans[n - 1]!.leaves < 0.01;
      const follows = n < spans.length - 1 && spans[n + 1]!.enters - leaves < 0.01;
      if (speed <= 0) break;
      const thick = (leaves - enters) * gel.size;
      const bounces =
        stuff.isGel && energyOf(ammo.mass, speed) / ((Math.PI * ammo.diameter ** 2) / 4) < BOUNCES;
      const impact = strike(ammo, stuff.plate, thick, speed);
      if (bounces) {
        speed = 0;
        break;
      }
      const long = Math.max(impact.depth, 0.004);
      const reach = gelReach(ammo, Math.max(stuff.density, GEL_DENSITY));
      const arrived = speed;
      // El canal es más ancho donde va más deprisa: se dibuja a tramos.
      const parts = Math.max(1, Math.ceil(long / 0.05));
      for (let i = 0; i < parts; i++) {
        const [a, b] = [(long * i) / parts, (long * (i + 1)) / parts];
        const fades = (metres: number) => arrived * Math.exp(-metres / reach);
        const force = (energyOf(ammo.mass, fades(a)) - energyOf(ammo.mass, fades(b))) / (b - a);
        const { stays, opens } = stuff.isGel
          ? cavityOf(force, ammo.diameter)
          : holeOf(ammo.diameter, stuff.plate.kind === 'brittle');
        const at = (metres: number) => add(start, scale(way, enters + metres / gel.size));
        tracks.push({
          from: at(a),
          to: at(b),
          radius: Math.sqrt(stays / Math.PI) / gel.size,
          burst: Math.sqrt(opens / Math.PI) / gel.size,
          enters: i === 0 && !goesOn,
          leaves: i === parts - 1 && impact.through && !follows,
          slug: i === parts - 1 && !impact.through ? ammo.diameter / gel.size : null,
          part,
        });
      }
      depth += impact.depth;
      speed = impact.leaves;
    }
    const leaves = speed;
    const absorbed = energyOf(ammo.mass, arrives) - energyOf(ammo.mass, leaves);
    const land = () => {
      if (this.all.get(entity.id) !== dummy || !dummy.lumps.some((one) => one.gel === gel)) return;
      for (const track of tracks) gel.pierce(track);
      Object.assign(dummy.stats, {
        shots: dummy.stats.shots + 1,
        absorbed: dummy.stats.absorbed + absorbed,
        depth: depth * 1000,
      });
      const splash = (track: (typeof tracks)[number], end: 'from' | 'to', toward: Vec3) =>
        this.splashes.push({
          id: entity.id,
          materialId: dummy.materialId,
          at: toWorld(
            this.poseOf(lump, scene.poseOf(entity), 1, track.part),
            toPiece(gel.body, track[end], dummy.height),
          ),
          along: toward,
          amount: Math.min(1, track.radius * gel.size * 18),
        });
      for (const track of tracks) {
        if (track.enters) splash(track, 'from', scale(along, -1));
        if (track.leaves) splash(track, 'to', along);
      }
      const push = scale(along, ammo.mass * (arrives - leaves));
      // A la pieza entera la empuja quien dispara.
      const limb = lump.limbs?.get(spans[0]!.part ?? -1)?.body ?? lump.body;
      limb?.addVelocity(scale(push, limb.inverseMass), ZERO);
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
        const { gel } = lump;
        const middle = lump.body?.center ?? scene.poseOf(entity).position;
        const wave = strength(middle);
        if (wave <= 0) continue;
        const before = gel.share;
        const parts = this.partsOf(lump);
        for (const part of parts) {
          const pose = this.poseOf(lump, scene.poseOf(entity), 1, part);
          const local = toFigure(gel.body, toLocal(pose, from), dummy.height);
          const peak = gel.blast(
            local,
            (metres) => peakAt(Math.max(0.03, metres * gel.size)),
            part,
          );
          dummy.stats.peak = Math.max(dummy.stats.peak, peak);
        }
        const lost = before - gel.share;
        const away = subtract(middle, from);
        const heading = scale(away, 1 / Math.max(Math.hypot(...away), 0.05));
        if (lost > 0.002) {
          const at = add(from, scale(heading, Math.min(0.15, Math.hypot(...away))));
          const amount = Math.min(1, 0.4 + lost * 4);
          const { materialId } = dummy;
          this.splashes.push({ id: entity.id, materialId, at, along: heading, amount });
        }
        const own = lump.body ? null : scene.bodyOf(entity.id);
        if (own && !own.isFrozen && !lump.limbs && Math.hypot(...own.velocity) > SHOVED) {
          // La onda ya lo ha empujado entero: a cada parte le llega según lo cerca que está.
          const share = (at: Vec3) =>
            clamp(Math.hypot(...away) / Math.max(0.1, distance(at, from)), 0.4, 2.2);
          this.loosen(entity, dummy, lump, scene, (at) => scale(own.velocity, share(at)));
        } else {
          for (const part of parts) {
            const body = part === null ? lump.body : (lump.limbs?.get(part)?.body ?? lump.body);
            if (!body) continue;
            const toward = subtract(body.center, from);
            const area = (gel.massOf(part) / gel.stuff.density) ** (2 / 3);
            const speed = Math.min(FASTEST, strength(body.center) * area * body.inverseMass);
            const unit = scale(toward, 1 / Math.max(Math.hypot(...toward), 0.05));
            body.addVelocity(scale(add(unit, [0, 0.35, 0]), speed), ZERO);
          }
        }
        // Lo que lo empuja la onda no es un golpe contra nada.
        dummy.rides.clear();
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
          const { size } = lump.gel;
          const reach = Math.min(model.reach, length + BEYOND);
          for (const part of this.partsOf(lump)) {
            const pose = this.poseOf(lump, scene.poseOf(entity), 1, part);
            const start = toFigure(lump.gel.body, toLocal(pose, from), dummy.height);
            const way = rotate(invert(pose.rotation), along);
            const away = lump.gel.spans(start, way, reach / size, part)[0]?.[0];
            if (away === undefined || away * size >= (best?.away ?? Infinity)) continue;
            const at = add(start, scale(way, away));
            best = { lump, at, away: away * size, id: entity.id };
          }
        }
      }
      if (!best || (!best.lump.body && !scene.wake(best.id))) continue;
      const { gel } = best.lump;
      gel.warmAt(best.at, model.radius / gel.size, model.power * TAKEN * dt, dt);
    }
  }

  /** Un láser que acaba en un punto del mundo: a quien tenga la piel ahí. */
  warm(point: Vec3, joules: number, scene: DummyScene): void {
    for (const { entity, dummy } of this.each(scene)) {
      for (const lump of dummy.lumps) {
        if (!lump.body && scene.isGone(entity.id)) continue;
        for (const part of this.partsOf(lump)) {
          const pose = this.poseOf(lump, scene.poseOf(entity), 1, part);
          const at = toFigure(lump.gel.body, toLocal(pose, point), dummy.height);
          if (!lump.gel.at(at, part)) continue;
          if (lump.body || scene.wake(entity.id)) lump.gel.warmAt(at, 0, joules);
          return;
        }
      }
    }
  }

  /** Apaga lo que está cerca. Devuelve los que ardían. */
  douse(isNear: (at: Vec3) => boolean, dt: number, ambient: number, scene: DummyScene): void {
    for (const { lump, toRoom } of this.placed(scene))
      lump.gel.douse((at, part) => isNear(toRoom(at, part)), dt, ambient);
  }

  private *placed(scene: DummyScene) {
    for (const { entity, dummy } of this.each(scene)) {
      for (const lump of dummy.lumps) {
        if (!lump.body && scene.isGone(entity.id)) continue;
        const own = scene.poseOf(entity);
        const poses = PARTS.map((_, part) => this.poseOf(lump, own, 1, part));
        const toRoom = (at: Vec3, part: number) =>
          toWorld(poses[part]!, toPiece(lump.gel.body, at, dummy.height));
        yield { entity, dummy, lump, poses, toRoom };
      }
    }
  }

  /** El centro de lo que arde de cada trozo. */
  fires(scene: DummyScene): Vec3[] {
    if (!this.isBurning) return [];
    return [...this.placed(scene)].flatMap(({ lump, toRoom }) => {
      const flames = lump.gel.flames();
      if (flames.length === 0) return [];
      const sum = flames.reduce<Vec3>((all, { at, part }) => add(all, toRoom(at, part)), ZERO);
      return [scale(sum, 1 / flames.length)];
    });
  }

  /** Lo que arde de alguno está cerca de una caja, o la toca. */
  burnsBeside(
    { min, max }: { readonly min: Vec3; readonly max: Vec3 },
    scene: DummyScene,
  ): boolean {
    for (const { lump, toRoom } of this.placed(scene)) {
      if (!lump.gel.isBurning) continue;
      for (const { at, part } of lump.gel.flames())
        if (toRoom(at, part).every((n, i) => n > min[i]! - NEAR && n < max[i]! + NEAR)) return true;
    }
    return false;
  }

  /** °C de la piel en un punto del mundo; null si ahí no hay. */
  celsiusAt(id: EntityId, own: Transform, point: Vec3) {
    const dummy = this.all.get(id);
    const lump = dummy?.lumps.find(({ main }) => main);
    if (!lump) return null;
    for (const part of this.partsOf(lump)) {
      const pose = this.poseOf(lump, own, 1, part);
      const found = lump.gel.at(toFigure(lump.gel.body, toLocal(pose, point), dummy!.height), part);
      if (found) return found;
    }
    return null;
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
    for (const { entity, lump, poses, toRoom } of this.placed(scene)) {
      const { gel } = lump;
      for (const { isNear, celsius } of around)
        if (celsius > 70) gel.expose((at, part) => isNear(toRoom(at, part)), celsius, dt);
      gel.step(dt, ambient, hasAir, (part) => rotate(invert(poses[part]!.rotation), [0, 1, 0]));
      if (gel.isBurning && !lump.body) scene.wake(entity.id);
    }
  }

  // ---------- Golpes ----------
  /** Lo que nota cada parte al moverse: si se frena de golpe, se ha dado contra algo. */
  feel(dt: number, scene: DummyScene, weight: Vec3): void {
    for (const { entity, dummy } of this.each(scene)) {
      const seen = new Set<DynamicBody>();
      for (const lump of [...dummy.lumps]) {
        if (!lump.body && scene.isGone(entity.id)) continue;
        for (const part of this.partsOf(lump)) {
          const body = this.bodyOf(lump, part, entity.id, scene);
          if (body) seen.add(body);
          this.feelOne({ entity, dummy, lump, part, body }, dt, scene, weight);
        }
      }
      this.measure(entity, dummy, dt, scene, weight);
      for (const body of dummy.rides.keys()) if (!seen.has(body)) dummy.rides.delete(body);
      this.balance(entity, dummy, scene);
    }
  }

  crashOf(id: EntityId): CrashRecord | null {
    return this.all.get(id)?.meter.done ?? null;
  }

  /** Lo que marcan los acelerómetros en este paso. Desde un golpe, se guarda un rato. */
  private measure(
    entity: EntityRecord,
    dummy: Dummy,
    dt: number,
    scene: DummyScene,
    weight: Vec3,
  ): void {
    const { meter } = dummy;
    const main = dummy.lumps.find((lump) => lump.main);
    const now = METERS.map((part): Vec3 | null => {
      const body = main && this.bodyOf(main, part, entity.id, scene);
      if (!main || !body || body.isFrozen || !main.gel.parts.includes(part)) return null;
      const pose = this.poseOf(main, scene.poseOf(entity), 1, part);
      const [, y] = CENTERS[dummy.posture]![part]!;
      const at = toWorld(pose, toPiece(main.gel.body, [0, y, 0], dummy.height));
      return add(body.velocity, cross(body.angularVelocity, subtract(at, body.center)));
    });
    if (entity.params.helmet) now[0] = this.cushion(dummy, now[0] ?? null, dt);
    const [head, chest, hips] = now.map((velocity, i) => {
      const before = meter.before[i];
      if (!velocity || !before) return 0;
      return Math.hypot(...subtract(subtract(velocity, before), scale(weight, dt))) / dt / G;
    }) as [number, number, number];
    // Un morro que se aplasta empieza a frenar antes de que se note: cuenta a lo que iba justo antes.
    meter.paces = [...meter.paces, Math.hypot(...(meter.before[2] ?? ZERO))].slice(-LEADS);
    meter.before = now;
    if (!meter.running) {
      if (Math.max(head, chest, hips) < CRASHES) {
        meter.recent = [...meter.recent, [0, head, chest, hips] as const].slice(-LEADS);
        return;
      }
      const { recent } = meter;
      const samples = recent.map(([, ...felt], i): CrashSample => [
        (i - recent.length) * dt,
        ...felt,
      ]);
      meter.running = { id: ++this.crashes, speed: Math.max(...meter.paces), samples };
      meter.recent = [];
    }
    const { running } = meter;
    const last = running.samples.at(-1)?.[0] ?? -dt;
    running.samples.push([last + dt, head, chest, hips]);
    if (last + dt < MEASURES) return;
    // Rebotar después no borra el golpe de verdad.
    const isNew =
      this.clock - meter.at > AFTERMATH && running.speed > (meter.done?.speed ?? 0) * 0.5;
    if (!meter.done || isNew) [meter.done, meter.at] = [running, this.clock];
    meter.running = null;
  }

  /** A cuánto va la cabeza dentro del casco: la espuma se aplasta y la frena más despacio. */
  private cushion(dummy: Dummy, shell: Vec3 | null, dt: number): Vec3 | null {
    if (!shell) return (dummy.inside = null);
    const { velocity, pressed } = dummy.inside ?? { velocity: shell, pressed: ZERO };
    const gap = subtract(shell, velocity);
    const size = Math.hypot(...gap);
    const next = add(velocity, scale(gap, size > 0 ? Math.min(1, (FOAM_GIVES * dt) / size) : 0));
    const crushed = add(scale(pressed, 0.9), scale(subtract(next, shell), dt));
    // Aplastada del todo, ya no la separa nada del golpe: solo se retrasa lo que le quedaba.
    const deep = Math.hypot(...crushed);
    const lags = subtract(next, shell);
    const room = Math.max(0, FOAM - Math.hypot(...pressed) * 0.9) / dt;
    const share = Math.min(1, room / Math.max(Math.hypot(...lags), 1e-9));
    dummy.inside =
      deep > FOAM
        ? { velocity: add(shell, scale(lags, share)), pressed: scale(crushed, FOAM / deep) }
        : { velocity: next, pressed: crushed };
    return dummy.inside.velocity;
  }

  private feelOne(
    {
      entity,
      dummy,
      lump,
      part,
      body,
    }: {
      readonly entity: EntityRecord;
      readonly dummy: Dummy;
      readonly lump: Lump;
      readonly part: number | null;
      readonly body: DynamicBody | null;
    },
    dt: number,
    scene: DummyScene,
    weight: Vec3,
  ): void {
    const { stats, rides } = dummy;
    const isLimb = part !== null && (lump.limbs?.has(part) ?? false);
    /** Lo que se mueve con la pieza: es lo que se mide. */
    const isOwn = lump.main && !isLimb;
    if (!body || body.isFrozen) {
      if (body) rides.delete(body);
      if (isOwn) stats.force = 1;
      return;
    }
    const pose = this.poseOf(lump, scene.poseOf(entity), 1, part);
    const spin = body.angularVelocity;
    const velocity = isOwn
      ? add(body.velocity, cross(spin, subtract(pose.position, body.center)))
      : body.velocity;
    const ride = rides.get(body);
    if (!ride) {
      rides.set(body, { velocity, spin, knock: null });
      return;
    }
    // Caer no aprieta; estar apoyado, sí.
    const change = subtract(subtract(velocity, ride.velocity), scale(weight, dt));
    const before = { velocity: ride.velocity, spin: ride.spin };
    [ride.velocity, ride.spin] = [velocity, spin];
    const size = Math.hypot(...change);
    // Al darse, el resto del cuerpo sigue como iba.
    if (isOwn && !lump.limbs && size >= KNOCKS) {
      this.loosen(entity, dummy, lump, scene, (at) =>
        add(before.velocity, cross(before.spin, subtract(at, pose.position))),
      );
      // Iba en un asiento: el golpe se lo ha dado el coche, y a él aún no le ha llegado.
      if (dummy.lumps.some((one) => one.main && one.body)) {
        rides.delete(body);
        return;
      }
    }
    if (isOwn) {
      stats.force += (size / dt / G - stats.force) * Math.min(1, dt / FEELS);
      stats.hardest = Math.max(stats.hardest, stats.force);
    }
    if (!ride.knock && size < KNOCKS) return;
    const now = (ride.knock ??= { change: ZERO, time: 0, at: null, hard: 0 });
    now.change = add(now.change, change);
    now.time += dt;
    const contacts =
      isOwn && !lump.body ? scene.contactsOf(entity.id) : scene.physics.contactsOf(body.handle);
    for (const { point, impulse } of contacts) {
      if (impulse <= now.hard) continue;
      [now.hard, now.at] = [impulse, toFigure(lump.gel.body, toLocal(pose, point), dummy.height)];
    }
    if (size > ENDS && now.time < LONGEST) return;
    ride.knock = null;
    const lost = Math.hypot(...now.change);
    if (isOwn) stats.knock = Math.max(stats.knock, lost);
    const toward = rotate(invert(pose.rotation), scale(now.change, -1 / Math.max(lost, 1e-6)));
    const whole = lump.gel.share;
    const reaches = part === 0 && entity.params.helmet ? lost * SHELL : lost;
    lump.gel.crash(reaches, toward, now.at ? { at: now.at } : null, part);
    const gone = whole - lump.gel.share;
    if (gone > 0.001)
      this.splashes.push({
        id: entity.id,
        materialId: dummy.materialId,
        at: body.center,
        along: scale(now.change, 1 / lost),
        amount: Math.min(1, 0.3 + gone * 5),
      });
  }

  /** De pie, o sentado sin atar: si se inclina de más, se desploma. */
  private balance(entity: EntityRecord, dummy: Dummy, scene: DummyScene): void {
    const own = dummy.lumps.find(({ body }) => !body);
    if (!own || own.limbs || scene.isGone(entity.id) || scene.isStrapped(entity.id)) return;
    const body = scene.bodyOf(entity.id);
    if (!body || body.isFrozen) return;
    const pose = scene.poseOf(entity);
    if (rotate(pose.rotation, [0, 1, 0])[1] > TIPS) return;
    const { velocity, angularVelocity, center } = body;
    this.loosen(entity, dummy, own, scene, (at) =>
      add(velocity, cross(angularVelocity, subtract(at, center))),
    );
  }

  // ---------- Doblarse ----------
  /** Deja de ser rígido: cada parte pasa a tener su cuerpo. */
  private loosen(
    entity: EntityRecord,
    dummy: Dummy,
    lump: Lump,
    scene: DummyScene,
    velocityAt: (point: Vec3) => Vec3,
  ): void {
    const own = scene.bodyOf(entity.id);
    if (!own) return;
    const { gel } = lump;
    const parts = gel.parts;
    // La cadera, o si ya no está, lo que más pese.
    const trunk = parts.includes(lump.trunk)
      ? lump.trunk
      : parts.reduce(
          (best, part) => (gel.massOf(part) > gel.massOf(best) ? part : best),
          parts[0]!,
        );
    const pose = scene.poseOf(entity);
    const spin = scene.isStrapped(entity.id) ? ZERO : own.angularVelocity;
    const limbs = new Map<number, Limb>();
    for (const part of parts) {
      if (part === trunk) continue;
      const limb = this.limbFor(gel, part, pose, scene.physics);
      limb.body.addVelocity(velocityAt(limb.body.center), spin);
      limbs.set(part, limb);
    }
    // Atado, su sitio sigue yendo con el vehículo, y a él solo lo sujeta el cinturón.
    const seated = scene.isStrapped(entity.id)
      ? this.limbFor(gel, trunk, pose, scene.physics)
      : null;
    if (seated) {
      seated.body.addVelocity(velocityAt(seated.body.center), spin);
      dummy.ride = { snapped: false, age: 0 };
    }
    const shapes = seated ? [] : gel.shapes(trunk);
    scene.reshape(entity.id, shapes, densityFor(gel.massOf(trunk), shapes));
    const bent: Lump = { ...lump, ...seated, trunk, limbs };
    dummy.lumps = dummy.lumps.map((one) => (one === lump ? bent : one));
    this.join(bent, entity.id, dummy, scene);
  }

  private limbFor(gel: Gel, part: number | null, pose: Transform, physics: PhysicsWorld): Limb {
    const shapes = gel.shapes(part);
    const { physical } = getMaterial(gel.stuff.materialId);
    const density = densityFor(gel.massOf(part), shapes);
    const body = physics.addDynamicBody([
      { transform: pose, shapes, physical: { ...physical, density } },
    ]);
    return { body, turned: { position: ZERO, rotation: pose.rotation } };
  }

  /** Une sus partes por donde se doblan. Al quitar un cuerpo, sus uniones se van con él. */
  private join(lump: Lump, id: EntityId, dummy: Dummy, scene: DummyScene): void {
    const has = new Set(this.partsOf(lump));
    for (const { a, b, at } of jointsOf(dummy.posture)) {
      if (!has.has(a) || !has.has(b)) continue;
      const [first, second] = [this.bodyOf(lump, a, id, scene), this.bodyOf(lump, b, id, scene)];
      if (!first || !second) continue;
      const pose = this.poseOf(lump, lump.body ? NOWHERE : this.ownPose(id, scene), 1, a);
      const point = toWorld(pose, toPiece(lump.gel.body, at, dummy.height));
      scene.physics.articulate(first.handle, second.handle, point);
    }
    if (!lump.main || !lump.body || !dummy.ride) return;
    // En su asiento, las piernas y las manos se meten entre los mandos: solo se dan el pecho y la cabeza.
    const vehicle = scene.bodyOf(id);
    for (const part of has) {
      const body =
        part === null || STRIKES.includes(part) ? null : this.bodyOf(lump, part, id, scene);
      if (vehicle && body) scene.physics.ignore(body.handle, vehicle.handle);
    }
  }

  private ownPose(id: EntityId, scene: DummyScene): Transform {
    return scene.poseOf(scene.world.entities[id]!);
  }

  /** Lo sujeta un cinturón que aún aguanta. */
  private isBelted({ params }: EntityRecord, { ride }: Dummy): boolean {
    return params.belt !== NO_BELT && !ride?.snapped;
  }

  /** El airbag de un maniquí, si se ha hinchado: s que hace, y dónde está su asiento. */
  bagOf(id: EntityId): number | null {
    const dummy = this.all.get(id);
    return dummy?.ride && dummy.posture === 1 ? dummy.ride.age : null;
  }

  isSnapped(id: EntityId): boolean {
    return this.all.get(id)?.ride?.snapped ?? false;
  }

  /** Lo que lo para en su asiento: el cinturón, que cede sin pasar de su fuerza, y el airbag. */
  private restrain(
    entity: EntityRecord,
    dummy: Dummy,
    lump: Lump,
    dt: number,
    scene: DummyScene,
  ): void {
    const { ride } = dummy;
    const vehicle = scene.bodyOf(entity.id);
    if (!ride || !lump.body || !vehicle || vehicle.isFrozen) return;
    ride.age += dt;
    const seat = scene.poseOf(entity);
    /** Dónde va una parte respecto a su sitio, y a cuánto, visto desde el vehículo. */
    const look = (part: number) => {
      const body = this.bodyOf(lump, part, entity.id, scene);
      if (!body || body.isFrozen || !lump.gel.parts.includes(part)) return null;
      const local = toPiece(lump.gel.body, CENTERS[dummy.posture]![part]!, dummy.height);
      const at = toWorld(this.poseOf(lump, NOWHERE, 1, part), local);
      const speed = (one: DynamicBody) =>
        add(one.velocity, cross(one.angularVelocity, subtract(at, one.center)));
      return {
        body,
        away: subtract(at, toWorld(seat, local)),
        moving: subtract(speed(body), speed(vehicle)),
      };
    };
    const push = (body: DynamicBody, impulse: Vec3) => {
      body.addVelocity(scale(impulse, body.inverseMass), ZERO);
      vehicle.addVelocity(scale(impulse, -vehicle.inverseMass), ZERO);
    };
    const { belt, airbag } = entity.params;
    const big = (dummy.height / REAL) ** 2;
    // El asiento lo aguanta por abajo y por detrás mientras siga sobre él, con cinturón o sin él.
    const hips = look(TRUNK_PART);
    if (hips) {
      const { body, away, moving } = hips;
      const back = invert(seat.rotation);
      const [x, y, z] = rotate(back, away);
      const [, falls, slides] = rotate(back, moving);
      const faces = dummy.posture === 1 ? 1 : -1;
      if (Math.hypot(x, z) < SEAT.ahead * dummy.height && y < SEAT.above) {
        const up = clamp(-y, 0, 0.3) * SEAT.back - falls;
        const ahead = -clamp(z * faces, 0, 0.3) * SEAT.back - slides * faces;
        const most = SEAT.force * big * dt;
        const lift = y <= 0.005 && up > 0 ? Math.min(most, up / body.inverseMass) : 0;
        const shove =
          z * faces >= -0.005 && ahead < 0 ? Math.max(-most, ahead / body.inverseMass) : 0;
        push(body, rotate(seat.rotation, [0, lift, shove * faces]));
        // Y con él, todo lo que cuelga de la cadera.
        if (y <= 0.005)
          push(body, scale(scene.physics.gravity, -(lump.gel.mass - 1 / body.inverseMass) * dt));
      }
    }
    const straps = belt === NO_BELT ? [] : belt === THREE_POINTS ? [LAP, SHOULDER] : [LAP];
    for (const { part, force } of straps) {
      const seen = ride.snapped ? null : look(part);
      if (!seen) continue;
      const { body, away, moving } = seen;
      const stretch = Math.hypot(...away);
      if (stretch > SNAPS * dummy.height) {
        ride.snapped = true;
        break;
      }
      const wanted = subtract(scale(away, -TAKES_BACK), moving);
      const needs = Math.hypot(...wanted) / (body.inverseMass + vehicle.inverseMass);
      if (needs < 1e-6) continue;
      // Cede casi sin apretar más; al final de lo que da de sí, ya no.
      const eases = airbag && part !== TRUNK_PART ? EASED : 1;
      const most =
        eases * force * big * (1 + Math.max(0, stretch - GIVES * dummy.height) * HARDENS) * dt;
      push(body, scale(wanted, Math.min(needs, most) / Math.hypot(...wanted)));
    }
    if (straps.length > 0 && !ride.snapped) {
      // Sentado, la cadera no da vueltas sobre el asiento.
      const body = lump.body;
      const bend = turnOf(
        multiply(invert(seat.rotation), this.poseOf(lump, NOWHERE, 1, lump.trunk).rotation),
      );
      const wanted = subtract(
        rotate(seat.rotation, scale(bend, -SITS_BACK)),
        subtract(body.angularVelocity, vehicle.angularVelocity),
      );
      const twist = twistFor(wanted, body, vehicle);
      const share = Math.min(1, (HUGS * big * dt) / Math.max(Math.hypot(...twist), 1e-9));
      body.addVelocity(ZERO, body.applyInverseInertia(scale(twist, share)));
      vehicle.addVelocity(ZERO, vehicle.applyInverseInertia(scale(twist, -share)));
    }
    if (!airbag || dummy.posture !== 1 || ride.age < BAG.opens || ride.age > BAG.empties) return;
    const ahead = rotate(seat.rotation, [0, 0, -1]);
    for (const { part, force } of BAG.holds) {
      const seen = look(part);
      if (!seen) continue;
      const { body, away, moving } = seen;
      const [into, speed] = [dot(away, ahead), dot(moving, ahead)];
      // Solo frena a quien se mete en ella: no devuelve el golpe.
      if (into < BAG.from || into > BAG.to || speed <= 0) continue;
      const firm = clamp(into / BAG.firm, 0.5, 1.4);
      push(body, scale(ahead, -Math.min(speed / body.inverseMass, force * big * firm * dt)));
    }
  }

  /** El aire también frena a cada parte suelta: a la pieza ya la frena su mecanismo. */
  private brake(body: DynamicBody, gel: Gel, dt: number, scene: DummyScene): void {
    if (body.isFrozen) return;
    const { density, wind } = scene.airAt(body.center);
    const flow = subtract(body.velocity, wind);
    const speed = Math.hypot(...flow);
    if (density === 0 || speed < 1) return;
    const area = (1 / (body.inverseMass * gel.stuff.density)) ** (2 / 3) * FACES;
    const slows = 0.5 * density * area * speed * body.inverseMass * dt;
    body.addVelocity(scale(flow, -slows / (1 + slows)), ZERO);
  }

  /** Antes de cada paso: las uniones frenan, y no pasan de sus topes. */
  hold(dt: number, scene: DummyScene): void {
    for (const { entity, dummy } of this.each(scene)) {
      for (const lump of dummy.lumps) {
        if (!lump.limbs || (!lump.body && scene.isGone(entity.id))) continue;
        const isStrapped = lump.main && this.isBelted(entity, dummy) && scene.isStrapped(entity.id);
        if (lump.main) this.restrain(entity, dummy, lump, dt, scene);
        const own = lump.body ? NOWHERE : scene.poseOf(entity);
        for (const limb of lump.limbs.values()) this.brake(limb.body, lump.gel, dt, scene);
        if (lump.body) this.brake(lump.body, lump.gel, dt, scene);
        const has = new Set(this.partsOf(lump));
        for (const { a, b, range, spine } of jointsOf(dummy.posture)) {
          if (!has.has(a) || !has.has(b)) continue;
          const parent = this.bodyOf(lump, a, entity.id, scene);
          const child = this.bodyOf(lump, b, entity.id, scene);
          if (!parent || !child || child.isFrozen || parent.isFrozen) continue;
          const pose = this.poseOf(lump, own, 1, a);
          const bend = turnOf(
            multiply(invert(pose.rotation), this.poseOf(lump, own, 1, b).rotation),
          );
          const relative = subtract(child.angularVelocity, parent.angularVelocity);
          let change: Vec3 = ZERO;
          AXES.forEach((axis, i) => {
            const along = rotate(pose.rotation, axis);
            const rate = dot(relative, along);
            const [low, high] = range[i]!;
            let wanted = rate * Math.exp(-STIFF * dt);
            if (spine && isStrapped) wanted = rate - (BACK * bend[i]! + BACK_SLOWS * rate) * dt;
            // Pasado el tope vuelve, pero sin salir despedido hacia el otro lado.
            wanted = clamp(
              wanted,
              Math.min(RETURNS, (low - bend[i]!) * STOPS),
              Math.max(-RETURNS, (high - bend[i]!) * STOPS),
            );
            change = add(change, scale(along, wanted - rate));
          });
          if (Math.hypot(...change) < SETTLED * 0.1) continue;
          const twist = twistFor(change, child, parent);
          child.addVelocity(ZERO, child.applyInverseInertia(twist));
          parent.addVelocity(ZERO, parent.applyInverseInertia(scale(twist, -1)));
        }
      }
    }
  }

  // ---------- Romperse ----------
  /** Todo él sale a la vez, a esa velocidad. */
  throwAt(id: EntityId, velocity: Vec3, scene: DummyScene): void {
    const dummy = this.all.get(id);
    if (!dummy) return;
    for (const lump of dummy.lumps)
      for (const part of this.partsOf(lump)) {
        const body = this.bodyOf(lump, part, id, scene);
        body?.addVelocity(subtract(velocity, body.velocity), scale(body.angularVelocity, -1));
      }
    // Lo que lo empuja la honda no es un golpe contra nada.
    dummy.rides.clear();
  }

  /** Suelta lo que ya no está unido, y rehace con lo que choca cada trozo. */
  settle(scene: DummyScene): void {
    for (const { entity, dummy } of this.each(scene)) {
      if (!dummy.lumps.some(({ gel }) => gel.torn)) continue;
      // Sin estar en marcha no hay cuerpo que rehacer: se espera a que despierte.
      if (!scene.isGone(entity.id) && !scene.wake(entity.id)) continue;
      const next: Lump[] = [];
      let split = false;
      for (const lump of dummy.lumps) {
        const waits = lump.limbs && lump.gel.isBurning && this.clock - dummy.remade < REMAKES;
        if (!lump.gel.torn || waits) {
          next.push(lump);
          continue;
        }
        next.push(...this.split(entity, dummy, lump, scene));
        split = true;
      }
      if (split) dummy.remade = this.clock;
      const kept = next.filter(({ main }) => main);
      const loose = next.filter(({ main }) => !main).sort((a, b) => b.gel.mass - a.gel.mass);
      for (const lump of loose.slice(LOOSE)) this.scrap(lump, scene.physics);
      dummy.lumps = [...kept, ...loose.slice(0, LOOSE)];
    }
  }

  private split(entity: EntityRecord, dummy: Dummy, lump: Lump, scene: DummyScene): Lump[] {
    const { gel } = lump;
    gel.torn = false;
    const { body: figure } = gel;
    const big = gel.pieces().filter((piece) => piece.size >= CRUMB);
    /** Dónde está y cómo va cada parte ahora mismo. */
    const own = scene.poseOf(entity);
    const now = new Map(
      this.partsOf(lump).map((part) => {
        const body = this.bodyOf(lump, part, entity.id, scene);
        const pose = this.poseOf(lump, own, 1, part);
        const [velocity, spin] = body ? [body.velocity, body.angularVelocity] : [ZERO, ZERO];
        return [part, { pose, velocity, spin, center: body?.center ?? pose.position }] as const;
      }),
    );
    const isBent = lump.limbs !== null;
    // Doblada, la pieza es la que lleva la cadera; rígida, el trozo más grande.
    const keeps = lump.body
      ? undefined
      : isBent
        ? big.find((piece) => [...piece].some((cell) => figure.part[cell] === lump.trunk))
        : big[0];
    const loose = big
      .filter((piece) => piece !== keeps)
      .map((piece) => new Gel(dummy.height, dummy.posture, gel.stuff, gel, piece));

    this.scrap(lump, scene.physics);
    /** Un cuerpo nuevo para una parte, que sigue como iba. */
    const remake = (one: Gel, part: number): Limb => {
      const { pose, velocity, spin, center } = now.get(isBent ? part : null)!;
      const limb = this.limbFor(one, part, pose, scene.physics);
      const arm = subtract(limb.body.center, center);
      limb.body.addVelocity(add(velocity, cross(spin, arm)), spin);
      return limb;
    };
    const found: Lump[] = [];
    if (keeps) {
      gel.keep(keeps);
      const shapes = gel.shapes(isBent ? lump.trunk : null);
      scene.reshape(entity.id, shapes, densityFor(gel.massOf(isBent ? lump.trunk : null), shapes));
      const parts = gel.parts.filter((part) => part !== lump.trunk);
      const limbs = isBent ? new Map(parts.map((part) => [part, remake(gel, part)])) : null;
      const kept = { ...lump, limbs };
      if (limbs) this.join(kept, entity.id, dummy, scene);
      found.push(kept);
    } else {
      // De la pieza solo quedan migas.
      if (!lump.body) scene.destroy(entity.id);
      gel.keep(new Set());
    }
    // Si ya iba suelto, sigue siendo él el trozo con la cadera; sin ella, el más grande.
    const heir =
      lump.main && lump.body
        ? (loose.find((one) => one.parts.includes(lump.trunk)) ?? loose[0])
        : null;
    for (const one of loose) {
      const main = one === heir;
      const sorted = [...one.parts].sort((a, b) => one.massOf(b) - one.massOf(a));
      const trunk = main && sorted.includes(lump.trunk) ? lump.trunk : sorted[0];
      if (trunk === undefined) continue;
      const rest = sorted.filter((part) => part !== trunk);
      const { body, turned } = remake(one, trunk);
      const limbs = new Map(rest.map((part) => [part, remake(one, part)]));
      const piece: Lump = { gel: one, body, turned, trunk, main, limbs };
      this.join(piece, entity.id, dummy, scene);
      found.push(piece);
    }
    return found;
  }

  step(dt: number, isPaused: (id: EntityId) => boolean): void {
    this.clock += dt;
    for (const [id, { lumps }] of this.all) {
      const bodies = lumps.flatMap(({ body, limbs }) => [
        ...(body ? [body] : []),
        ...[...(limbs?.values() ?? [])].map((limb) => limb.body),
      ]);
      for (const body of bodies) {
        if (isPaused(id)) body.freeze();
        else body.unfreeze();
        body.capture(dt);
      }
    }
  }
}

/** Altura en su figura de la cabeza, del pecho y de la cadera, de pie y sentado. */
const CENTERS: readonly Readonly<Record<number, Vec3>>[] = [
  { 0: [0, 1.64, 0], 1: [0, 1.3, 0], [TRUNK_PART]: [0, 1, 0] },
  { 0: [0, 0.78, 0], 1: [0, 0.44, 0], [TRUNK_PART]: [0, 0.14, 0] },
];

/** Sin sitio propio: el suyo lo da su cuerpo. */
const NOWHERE: Transform = { position: ZERO, rotation: [0, 0, 0, 1] };

/** Un tramo de una bala por dentro de una de sus partes, en m de su figura. */
interface Span {
  readonly enters: number;
  readonly leaves: number;
  readonly start: Vec3;
  readonly way: Vec3;
  readonly part: number | null;
}

/** m² que deja una bala en algo que no es gel: lo que rompe como el vidrio salta alrededor. */
function holeOf(diameter: number, isBrittle: boolean) {
  const own = (Math.PI * diameter ** 2) / 4;
  const stays = own * (isBrittle ? 9 : 1.3);
  return { stays, opens: stays };
}

/**
 * El impulso de giro que, dado a uno y al revés al otro, cambia justo en eso el giro entre los dos.
 * Con los tres ejes a la vez: por separado, en un golpe fuerte se pasaría y cada paso lo empeoraría.
 */
function twistFor(change: Vec3, child: DynamicBody, parent: DynamicBody): Vec3 {
  const [a, b, c] = AXES.map((axis) =>
    add(child.applyInverseInertia(axis), parent.applyInverseInertia(axis)),
  ) as [Vec3, Vec3, Vec3];
  const whole = dot(a, cross(b, c));
  if (Math.abs(whole) < 1e-12) return ZERO;
  return [
    dot(change, cross(b, c)) / whole,
    dot(a, cross(change, c)) / whole,
    dot(a, cross(b, change)) / whole,
  ];
}

/** Un giro, en radianes alrededor de cada eje. */
function turnOf([x, y, z, w]: Transform['rotation']): Vec3 {
  const sign = w < 0 ? -1 : 1;
  const long = Math.hypot(x, y, z);
  if (long < 1e-6) return ZERO;
  return scale([x, y, z], (sign * 2 * Math.atan2(long, Math.abs(w))) / long);
}

/** kg/m³ de unas cajas para que pesen eso. */
const densityFor = (mass: number, shapes: readonly PlacedShape[]): number => {
  const volume = shapes.reduce(
    (sum, { shape }) => sum + (shape.kind === 'box' ? shape.width * shape.height * shape.depth : 0),
    0,
  );
  return mass / Math.max(volume, 1e-9);
};
