import { boundsOf } from '@/core/geometry';
import { dampFactor, distance, dot, toLocal, type Transform, type Vec3 } from '@/core/math';
import { getEntityMass, solidVolumeOf } from '@/entities/mass';
import { getEntityShapes, getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { getMaterial } from '@/materials/catalog';
import { SPOT, spotHeating, thermalOf } from '@/materials/thermal';
import { colorOf } from '@/systems/optics/light';
import { chamberCapacity, radiated, type FurnaceModel } from '@/systems/thermal/furnace';
import type { LightPath } from './beams';

/** W/(m²·K) que se lleva el aire quieto. */
const AIR = 10;
/** m que se tiene que mover un rayo para dar en algo frío. */
const COOL_SPOT = 0.004;
/** °C por encima del laboratorio con los que ya se da por frío. */
const COLD = 0.02;
/** J/K de algo que no cambia de temperatura. */
export const STEADY = 1e12;
/** s sin recibir calor para dejar de seguir a una pieza fría. */
const FORGETS = 1;
/** J/(m²·K) de lo que calienta la corriente: solo cuenta su parte de fuera. */
const SKIN = 4000;
/** W/(m²·K) entre una placa y lo que tiene encima. */
const CONTACT = 300;
/** °C de un motor de combustión caliente, y s que tarda en estarlo. */
const ENGINE = 90;
const WARM_UP = 60;
/** Lo que irradia una placa de cocina: es negra, aunque el resto sea de metal. */
const PLATE_EMISSIVITY = 0.95;

/** La mancha que hace una llama. */
export interface HotSpot {
  readonly id: EntityId;
  /** °C de la pieza entera, y los de más en el centro de la mancha. */
  readonly core: number;
  readonly rise: number;
  /** Dónde, en el sistema de la pieza, y su radio en m. */
  readonly at: Vec3;
  readonly radius: number;
  /** Cuánto se apaga con la distancia: ver `fades`. */
  readonly steep: number;
}

/** Una llama que da en una pieza: dónde, su radio, sus °C y los W/K que le pasa. */
export interface Lick {
  readonly at: Vec3;
  readonly radius: number;
  readonly celsius: number;
  readonly gives: number;
  /** °C de los que no baja: el metal arde ahí, y él mismo calienta lo que tiene delante. */
  readonly least?: number;
}

/** La de un rayo se apaga deprisa: a tres radios queda una sexta parte. */
const BEAM = 4;
/** Una llama calienta todo su redondel: en su borde quedan dos terceras partes. */
const FLAME = 1.5;
const fades = (away: number, patch: number, radius: number, steep: number): number =>
  1 / Math.sqrt(1 + (steep * away ** 2 + patch ** 2) / radius ** 2);

interface State {
  entity: EntityRecord;
  /** °C de la pieza entera. */
  core: number;
  /** De 0 a 1, lo que se ha fundido. */
  melted: number;
  /** °C de más en el centro de la mancha, su sitio en la pieza y su radio, en m. */
  rise: number;
  spot: Vec3 | null;
  radius: number;
  /** Lo mismo, donde da una llama. `fed`: le da en este paso. */
  flame: { at: Vec3; radius: number; rise: number; fed: boolean } | null;
  /** s desde que otra pieza o un líquido le dio calor. */
  idle: number;
}

/** Lo que recibe una pieza en un paso, además de los láseres. */
export interface Supply {
  readonly watts: number;
  /** °C de lo que tiene encima, que se lleva el calor. */
  readonly sink?: number;
  /** Un motor en marcha: se queda a su temperatura. */
  readonly engine?: boolean;
  /** W/K que pierde, si no es lo que perdería cualquier pieza al aire: un horno, o lo que tiene dentro. */
  readonly leak?: number;
}

export interface HeatScene {
  readonly entityOf: (id: EntityId) => EntityRecord | undefined;
  readonly beams: readonly LightPath[];
  readonly supplies: ReadonlyMap<EntityId, Supply>;
  /** °C */
  readonly ambient: number;
  readonly hasAir: boolean;
  readonly poseOf: (entity: EntityRecord) => Transform;
}

const isElectric = ({ type, params }: EntityRecord) =>
  ['resistor', 'diode'].includes(getPart(type).electrical?.(params).model.kind ?? '');

/** Una pieza sin más: ni máquina ni aparato. Solo esas se funden; las demás aguantan en su límite. */
function isPlain({ type, params }: EntityRecord): boolean {
  const part = getPart(type);
  const own =
    part.electrical ?? part.control ?? part.engine ?? part.drive ?? part.vehicle ?? part.rocket;
  const other = part.chemical ?? part.meter ?? part.balloon ?? part.emitter ?? part.trolley;
  return !(own ?? other ?? part.servo ?? part.sensor ?? part.hydraulic?.(params));
}

/** °C a los que se funde una pieza, J que cuesta fundirla entera y °C de los que ya no pasa. */
export interface Fusion {
  readonly at: number;
  readonly joules: number;
  readonly boils: number;
}
export const fusionOf = (entity: EntityRecord): Fusion | null => bulkOf(entity).fusion;

/** °C a los que está una pieza que nadie ha calentado ni enfriado: el hielo sale del congelador. */
export const startOf = (entity: EntityRecord, ambient: number): number =>
  fusionOf(entity) ? Math.min(ambient, thermalOf(entity.materialId).starts ?? ambient) : ambient;

export function furnaceOf({ type, params }: EntityRecord): FurnaceModel | null {
  const model = getPart(type).chemical?.(params);
  return model?.kind === 'furnace' ? model : null;
}

/** Lo que hace falta para saber cuánto calor pasa entre dos cosas. */
export interface Node {
  readonly celsius: number;
  /** J/K; infinito, si no llega a cambiar. */
  readonly capacity: number;
  /** m²·K/W desde su cara hasta dentro. */
  readonly inner: number;
}

/**
 * J que pasan de `a` a `b` en `dt`, con `area` m² en común y `film` W/(m²·K) entre las caras. Es la
 * solución exacta: por mucho que dure el paso, no se pasa del equilibrio ni se pierde energía.
 */
export function exchanged(a: Node, b: Node, area: number, film: number, dt: number): number {
  const conductance = area / (1 / film + a.inner + b.inner);
  const shared = 1 / (1 / a.capacity + 1 / b.capacity);
  return (a.celsius - b.celsius) * shared * (1 - Math.exp((-conductance / shared) * dt));
}

const heaterTop = ({ type, params }: EntityRecord) =>
  getPart(type).chemical?.(params).kind === 'heater' ? Math.PI * params.radius! ** 2 : null;

/** Parte de la luz que se queda. Un globo devuelve la de su color: por eso uno rojo aguanta más el rojo. */
export function absorption({ type, params, materialId }: EntityRecord, wavelength: number): number {
  const balloon = getPart(type).balloon?.(params);
  if (!balloon) return thermalOf(materialId).absorbs;
  const light = colorOf(wavelength);
  const total = light.reduce((sum, n) => sum + n, 0);
  return 1 - 0.85 * (dot(light, balloon.color) / Math.max(total, 1e-6));
}

/** Goma de un globo: lo que sube por vatio, y s que tarda. */
const RUBBER = { resistance: 1500, inertia: 0.15 };
const heatingFor = ({ type, materialId }: EntityRecord) =>
  getPart(type).balloon ? RUBBER : spotHeating(materialId);

/** °C que acaba subiendo lo que recibe un rayo: más, cuanto más concentrado llega. */
export const riseFrom = (entity: EntityRecord, path: LightPath): number =>
  (path.power * absorption(entity, path.wavelength) * heatingFor(entity).resistance * SPOT) /
  path.spot;

export const emissivityOf = (entity: EntityRecord): number =>
  heaterTop(entity) === null && !furnaceOf(entity)
    ? thermalOf(entity.materialId).emissivity
    : PLATE_EMISSIVITY;

interface Bulk {
  readonly area: number;
  readonly capacity: number;
  /** m²·K/W de su cara a su centro. */
  readonly inner: number;
  readonly fusion: Fusion | null;
}
const bulks = new WeakMap<EntityRecord, Bulk>();

/** m² de fuera y J/K, por su caja. */
export function bulkOf(entity: EntityRecord): Bulk {
  const known = bulks.get(entity);
  if (known) return known;
  const { min, max } = boundsOf(getEntityShapes(entity));
  const [a, b, c] = max.map((n, i) => n - min[i]!) as [number, number, number];
  const area = heaterTop(entity) ?? 2 * (a * b + b * c + c * a);
  const oven = furnaceOf(entity);
  if (oven) {
    const chamber = { area, capacity: chamberCapacity(oven), inner: 0, fusion: null };
    bulks.set(entity, chamber);
    return chamber;
  }
  const { heat, conductivity } = thermalOf(entity.materialId);
  const whole = getEntityMass(entity) * heat;
  // De lo que calienta la corriente solo cuenta su parte de fuera.
  const capacity = isElectric(entity) ? Math.min(whole, area * SKIN) : whole;
  // El hielo se derrite por fuera, sin esperar a que el calor llegue dentro.
  const isIce = thermalOf(entity.materialId).starts !== undefined;
  const inner = isElectric(entity) || isIce ? 0 : solidVolumeOf(entity) / area / conductivity;
  const { fusion: melts, limit } = thermalOf(entity.materialId);
  const joules = getEntityMass(entity) * (melts?.latent ?? 0);
  const fusion = melts && isPlain(entity) ? { at: limit, joules, boils: melts.boils } : null;
  const bulk = { area, capacity, inner, fusion };
  bulks.set(entity, bulk);
  return bulk;
}

/**
 * K/W entre la mancha de una llama y el resto de la pieza, y J/K de lo que calienta. En algo grueso
 * el calor se abre hacia dentro; en una chapa solo puede irse por los lados, y por eso se pone al
 * rojo enseguida.
 */
export function patchOf(entity: EntityRecord, radius: number) {
  const { min, max } = boundsOf(getEntityShapes(entity));
  const sides = max.map((n, i) => n - min[i]!).sort((a, b) => a - b) as [number, number, number];
  const thick = Math.max(1e-4, Math.min(sides[0], solidVolumeOf(entity) / (sides[1] * sides[2])));
  const reach = Math.sqrt((sides[1] * sides[2]) / Math.PI);
  const own = Math.min(radius, reach);
  const { conductivity, heat } = thermalOf(entity.materialId);
  const inwards = Math.min(
    1 / (Math.PI * conductivity * own),
    thick / (3 * conductivity * Math.PI * own ** 2),
  );
  const outwards = Math.log(reach / own) / (2 * Math.PI * conductivity * thick);
  const depth = Math.min(thick, own / 3);
  const { density } = getMaterial(entity.materialId).physical;
  return {
    resistance: inwards + outwards,
    capacity: density * heat * Math.PI * own ** 2 * depth,
  };
}

/** J/K; mientras se funde o se solidifica, no cambia de temperatura por mucho calor que le llegue. */
const capacityAt = (entity: EntityRecord, fusion: Fusion | null, celsius: number): number =>
  fusion && Math.abs(celsius - fusion.at) < 1e-6 ? STEADY : bulkOf(entity).capacity;

/**
 * Lo calientes que están las piezas: cada una entera, y la mancha donde le da un láser. Lo que no
 * está aquí está a la temperatura del laboratorio.
 */
export class Heat {
  private readonly states = new Map<EntityId, State>();

  /** La pieza vuelve a ser la que se construyó. */
  forget(id: EntityId): void {
    this.states.delete(id);
  }

  /**
   * °C de donde más calienta un rayo; null si está como el laboratorio. La mancha de una llama no
   * cuenta: de prender lo que toca una llama ya se ocupa el fuego, y si no, no habría quien lo apagara.
   */
  peakOf(id: EntityId): number | null {
    const state = this.states.get(id);
    return state ? this.limited(state, state.core + state.rise) : null;
  }

  /** °C de la pieza entera. */
  coreOf(id: EntityId): number | null {
    return this.states.get(id)?.core ?? null;
  }

  /** De 0 a 1, lo que se ha fundido de una pieza. */
  meltedOf(id: EntityId): number {
    return this.states.get(id)?.melted ?? 0;
  }

  nodeOf(entity: EntityRecord, ambient: number): Node {
    const { inner, fusion } = bulkOf(entity);
    const celsius = this.coreOf(entity.id) ?? startOf(entity, ambient);
    return { celsius, capacity: capacityAt(entity, fusion, celsius), inner };
  }

  /** Le llegan julios de otra pieza o de un líquido; negativos, los pierde. */
  give(entity: EntityRecord, joules: number, ambient: number): void {
    const state = this.open(entity, ambient);
    state.idle = 0;
    this.absorb(state, joules);
  }

  /**
   * Gana o pierde julios. Se cuentan desde sólida y a punto de fundirse: por debajo de cero solo
   * sube de temperatura; hasta los que cuesta fundirla, no sube; y a partir de ahí, vuelve a subir.
   */
  private absorb(state: State, joules: number): void {
    const { capacity, fusion } = bulkOf(state.entity);
    if (!fusion) {
      state.core = this.limited(state, state.core + joules / capacity);
      return;
    }
    const { at, joules: latent, boils } = fusion;
    const total = (state.core - at) * capacity + state.melted * latent + joules;
    const above = total < 0 ? total : Math.max(0, total - latent);
    state.core = Math.min(boils, at + above / capacity);
    state.melted = Math.min(1, Math.max(0, total / latent));
  }

  /** El metal de una pieza pasa a ser otro, o a ser más, a esos grados y con esa parte líquida. */
  recast(entity: EntityRecord, celsius: number, melted: number): void {
    const at = fusionOf(entity)?.at ?? celsius;
    // Líquido no puede estar por debajo de donde se funde, ni sólido por encima.
    const core = melted >= 1 ? Math.max(at, celsius) : Math.min(at, celsius);
    this.states.set(entity.id, {
      ...{ entity, core, melted, rise: 0, spot: null, radius: SPOT, flame: null, idle: 0 },
    });
  }

  private open(entity: EntityRecord, ambient: number): State {
    let state = this.states.get(entity.id);
    if (!state) {
      const core = startOf(entity, ambient);
      state = { entity, core, melted: 0, rise: 0, spot: null, radius: SPOT, flame: null, idle: 0 };
      this.states.set(entity.id, state);
    }
    return state;
  }

  get warm(): IterableIterator<EntityId> {
    return this.states.keys();
  }

  private limited({ entity, core }: State, celsius: number): number {
    // Lo ya fundido puede seguir subiendo; la mancha de un láser, no más que lo que la rodea.
    if (fusionOf(entity))
      return Math.max(core, Math.min(celsius, thermalOf(entity.materialId).limit));
    // La cámara de un horno no es del material de su caja.
    return furnaceOf(entity) ? celsius : Math.min(celsius, thermalOf(entity.materialId).limit);
  }

  /**
   * °C de media en un trozo de radio `patch` alrededor de un punto de la pieza. Lejos de la mancha,
   * el calor baja con la distancia: a tres radios queda una sexta parte.
   */
  at(id: EntityId, local: Vec3, patch: number, ambient: number): number {
    const state = this.states.get(id);
    if (!state) return ambient;
    const { core, rise, spot, radius, flame } = state;
    let more = spot && rise > 0 ? rise * fades(distance(local, spot), patch, radius, BEAM) : 0;
    if (flame) more += flame.rise * fades(distance(local, flame.at), patch, flame.radius, FLAME);
    return this.limited(state, core + more);
  }

  get hotSpots(): IterableIterator<HotSpot> {
    return this.listSpots();
  }

  private *listSpots(): Generator<HotSpot> {
    for (const [id, state] of this.states) {
      const { core, flame, spot, radius } = state;
      const above = (rise: number) => this.limited(state, core + rise) - core;
      if (flame && flame.rise >= 1)
        yield {
          id,
          core,
          rise: above(flame.rise),
          at: flame.at,
          radius: flame.radius,
          steep: FLAME,
        };
      if (spot && state.rise >= 1)
        yield { id, core, rise: above(state.rise), at: spot, radius, steep: BEAM };
    }
  }

  /**
   * Una llama le da en un punto: ahí sube mucho antes que el resto. Devuelve sus °C y,
   * cuando ya está a punto de fundirse, los J que sobran: los que funden metal ahí.
   */
  lick(
    entity: EntityRecord,
    { at, radius, celsius, gives, least = -Infinity }: Lick,
    ambient: number,
    dt: number,
  ) {
    const state = this.open(entity, ambient);
    // Al moverla se deja atrás la mancha: la nueva empieza con lo que ya había ahí de la otra.
    const before = state.flame;
    const kept = before ? fades(distance(at, before.at), 0, before.radius, FLAME) : 0;
    state.flame = {
      at,
      radius,
      rise: Math.max((before?.rise ?? 0) * kept, least - state.core, 0),
      fed: true,
    };
    const joules = this.soak(state, celsius, gives, ambient, dt);
    return { joules, peak: this.limited(state, state.core + state.flame.rise) };
  }

  /** Las manchas a las que ya no les da ninguna llama se igualan con el resto. */
  ebb(ambient: number, dt: number): void {
    for (const state of this.states.values()) {
      if (!state.flame) continue;
      if (!state.flame.fed) this.soak(state, ambient, 0, ambient, dt);
      state.flame.fed = false;
      if (state.flame.rise < COLD) state.flame = null;
    }
  }

  /** Le cae algo frío, con `power` W/K: la mancha se apaga. */
  quench(id: EntityId, power: number, dt: number): void {
    const state = this.states.get(id);
    if (!state?.flame) return;
    const { capacity } = patchOf(state.entity, state.flame.radius);
    state.flame.rise *= Math.exp((-power * dt) / capacity);
  }

  /** Lo que sube la mancha: lo que le da la llama, menos lo que se va hacia dentro y al aire. */
  private soak(state: State, celsius: number, gives: number, ambient: number, dt: number): number {
    const { entity, core } = state;
    const flame = state.flame!;
    const { resistance, capacity } = patchOf(entity, flame.radius);
    const film = AIR + radiated(emissivityOf(entity), core + flame.rise, ambient);
    const air = film * Math.PI * flame.radius ** 2;
    const total = gives + 1 / resistance + air;
    const goal = (gives * (celsius - core) - air * (core - ambient)) / total;
    flame.rise += (Math.max(0, goal) - flame.rise) * dampFactor(total / capacity, dt);
    const melts = fusionOf(entity);
    const top = melts ? Math.max(0, melts.at - core) : Infinity;
    if (flame.rise < top) return 0;
    flame.rise = top;
    return Math.max(0, goal - top) * total * dt;
  }

  step(dt: number, scene: HeatScene): void {
    const { entityOf, beams, supplies, ambient } = scene;
    const lit = new Map<EntityId, LightPath[]>();
    for (const path of beams) {
      if (path.power <= 0 || path.end === null || !entityOf(path.end)) continue;
      const own = lit.get(path.end);
      if (own) own.push(path);
      else lit.set(path.end, [path]);
    }
    for (const id of [...lit.keys(), ...supplies.keys()]) this.open(entityOf(id)!, ambient);
    for (const [id, state] of this.states) {
      const entity = entityOf(id);
      const { params, materialId } = state.entity;
      if (!entity || entity.params !== params || entity.materialId !== materialId) {
        this.states.delete(id);
        continue;
      }
      state.entity = entity;
      const paths = lit.get(id) ?? [];
      const supply = supplies.get(id);
      this.warmSpot(dt, state, paths, scene);
      this.warmCore(dt, state, paths, supply, scene);
      state.idle += dt;
      // A una pieza grande el calor le llega en gotas: cada una sola parece nada.
      const isFed = supply && (supply.watts > 0 || supply.engine);
      const isCold =
        state.idle > FORGETS &&
        !state.flame &&
        Math.abs(state.core - ambient) < COLD &&
        state.rise < COLD;
      if (isCold && paths.length === 0 && !isFed) this.states.delete(id);
    }
  }

  private warmSpot(dt: number, state: State, paths: readonly LightPath[], scene: HeatScene): void {
    const { entity } = state;
    const [first] = paths;
    if (first) {
      const spot = toLocal(scene.poseOf(entity), first.points.at(-1)!);
      // Lo que se mueve no se calienta: el rayo encuentra siempre un sitio frío.
      if (state.spot) state.rise *= Math.exp(-distance(spot, state.spot) / COOL_SPOT);
      state.spot = spot;
      state.radius = first.spot;
    }
    const goal = paths.reduce((sum, path) => sum + riseFrom(entity, path), 0);
    state.rise += (goal - state.rise) * dampFactor(1 / heatingFor(entity).inertia, dt);
  }

  private warmCore(
    dt: number,
    state: State,
    paths: readonly LightPath[],
    supply: Supply | undefined,
    { ambient, hasAir }: HeatScene,
  ): void {
    const { entity, core } = state;
    if (supply?.engine) {
      state.core += (ENGINE - core) * dampFactor(1 / WARM_UP, dt);
      return;
    }
    const { area, fusion } = bulkOf(entity);
    const capacity = capacityAt(entity, fusion, core);
    const watts = paths.reduce(
      (sum, path) => sum + path.power * absorption(entity, path.wavelength),
      supply?.watts ?? 0,
    );
    // Lo que irradia, puesto como un rozamiento más: así no oscila por deprisa que se enfríe.
    const film = (hasAir ? AIR : 0) + radiated(emissivityOf(entity), core, ambient);
    const loose = supply?.leak ?? film * area;
    const held = supply?.sink === undefined ? 0 : CONTACT * area;
    const total = loose + held;
    if (total <= 0) return this.absorb(state, watts * dt);
    const goal = (watts + loose * ambient + held * (supply?.sink ?? 0)) / total;
    this.absorb(state, capacity * (goal - core) * dampFactor(total / capacity, dt));
  }
}
