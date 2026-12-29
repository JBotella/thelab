import { depthAt, profileSurface, profileVolume } from '@/core/shell';
import { getPart } from '@/entities/registry';
import type { ChemicalModel, EntityId, EntityRecord } from '@/entities/types';
import { boilingPoint } from '@/systems/gases/pressure';
import { Mixture, ROOM, type Portion } from './Mixture';

export type VesselModel = Extract<ChemicalModel, { kind: 'vessel' }>;

/** Pa por debajo de los que no arde nada. */
const THIN = 10_000;
/** kW por m² y grado que pierde un recipiente hacia el aire. */
const COOLING = 0.015;

const vesselOf = ({ type, params }: EntityRecord): VesselModel | null => {
  const model = getPart(type).chemical?.(params);
  return model?.kind === 'vessel' ? model : null;
};

function createMixture(model: VesselModel): Mixture {
  const litres = profileVolume(model.interior.profile) * 1000;
  const { fill, substance, concentration, indicator } = model;
  return new Mixture(litres, litres * fill, substance, concentration, indicator);
}

const initial = new WeakMap<EntityRecord, Mixture | null>();

/** Lo que contiene un recipiente antes de ponerse en marcha; null si no lo es. No se modifica. */
export function initialMixture(entity: EntityRecord): Mixture | null {
  let mixture = initial.get(entity);
  if (mixture === undefined) {
    const model = vesselOf(entity);
    mixture = model && createMixture(model);
    initial.set(entity, mixture);
  }
  return mixture;
}

interface Member {
  readonly entity: EntityRecord;
  readonly model: VesselModel;
  readonly mixture: Mixture;
  /** kJ recibidos desde el último paso. */
  heat: number;
  /** Lo que ha dejado caer en el último paso. */
  poured: Portion | null;
}

/** Recipientes de un mecanismo. Cada uno reacciona por su cuenta; solo se pasan líquido al caer. */
export class Glassware {
  private readonly members = new Map<EntityId, Member>();

  constructor(
    entities: readonly EntityRecord[],
    /** °C del laboratorio: a la que empiezan los líquidos y hacia la que se enfrían. */
    public ambient = ROOM,
    /** Hay aire con el que arder. */
    public air = true,
  ) {
    for (const entity of entities) {
      const model = vesselOf(entity);
      if (!model) continue;
      const mixture = createMixture(model);
      mixture.settleAt(ambient);
      this.members.set(entity.id, { entity, model, mixture, heat: 0, poured: null });
    }
  }

  /** `openingOf`: de 0 a 1, lo abierta que está la llave de una pieza. */
  step(
    dt: number,
    openingOf: (entity: EntityRecord) => number,
    /** Pa que hay donde está; null, los de la sala. */
    vacuumOf: (id: EntityId) => number | null = () => null,
  ): void {
    for (const member of this.members.values()) {
      const { entity, model, mixture } = member;
      const { profile } = model.interior;
      const surface = profileSurface(profile, depthAt(profile, mixture.level));
      const lost = COOLING * surface * (mixture.temperature - this.ambient) * dt;
      const pascals = vacuumOf(entity.id);
      const hasAir = this.air && (pascals === null || pascals > THIN);
      const boils = pascals === null ? undefined : Math.min(100, boilingPoint(pascals));
      mixture.step(dt, member.heat - lost, hasAir, boils);
      member.heat = 0;
      const { outlet } = model;
      const opening = outlet ? openingOf(entity) : 0;
      const litres = outlet ? ((mixture.capacity * opening) / outlet.seconds) * dt : 0;
      member.poured = litres > 0 && mixture.volume > 0 ? mixture.take(litres) : null;
    }
  }

  mixtureOf(id: EntityId): Mixture | null {
    return this.members.get(id)?.mixture ?? null;
  }

  pour(id: EntityId, portion: Portion): void {
    this.members.get(id)?.mixture.add(portion);
  }

  /** Julios. */
  heat(id: EntityId, energy: number): void {
    const member = this.members.get(id);
    if (member) member.heat += energy / 1000;
  }

  /** Se ha roto: se queda sin nada. */
  empty(id: EntityId): void {
    this.members.get(id)?.mixture.take(Infinity);
  }

  /** Los que han explotado en el último paso. */
  get blasts() {
    return [...this.members.values()].flatMap(({ entity, mixture }) =>
      mixture.blast ? [{ id: entity.id, ...mixture.blast }] : [],
    );
  }

  /** Lo que ha salido de cada llave en el último paso. */
  get poured() {
    return [...this.members.values()].flatMap(({ entity, model, poured }) =>
      poured ? [{ id: entity.id, point: model.outlet!.position, portion: poured }] : [],
    );
  }
}
