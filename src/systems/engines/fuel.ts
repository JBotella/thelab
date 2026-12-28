import type { ConnectionRecord } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, FuelModel } from '@/entities/types';

/** Gasolina de un depósito, en L. Cambia mientras funciona. */
export interface FuelTank {
  readonly capacity: number;
  litres: number;
}

/** L/s que pasan por una manguera, como poco. */
const FLOW = 0.05;
/** Parte de la diferencia de nivel entre dos bidones que se iguala en cada segundo. */
const LEVELLING = 0.5;

export const fuelModelOf = ({ type, params }: Pick<EntityRecord, 'type' | 'params'>) =>
  getPart(type).fuel?.(params) ?? null;

/**
 * Lo que queda en cada depósito. Vive fuera de los mecanismos: apagar un motor y volver a
 * encenderlo no lo llena.
 */
export class FuelStore {
  private readonly tanks = new Map<EntityId, { model: string; tank: FuelTank }>();

  /** null si la pieza no lleva gasolina. */
  tankOf(entity: EntityRecord): FuelTank | null {
    const model: FuelModel | null = fuelModelOf(entity);
    if (!model) return null;
    // Al cambiarle el tamaño o lo que trae, empieza de nuevo.
    const key = `${model.capacity}:${model.fill}`;
    const known = this.tanks.get(entity.id);
    if (known?.model === key) return known.tank;
    const tank = { capacity: model.capacity, litres: model.fill };
    this.tanks.set(entity.id, { model: key, tank });
    return tank;
  }

  /** Vuelve a como se construyó. */
  forget(id: EntityId): void {
    this.tanks.delete(id);
  }

  /** Vuelven a como se construyeron todos menos los de `kept`. */
  reset(kept: ReadonlySet<EntityId>): void {
    for (const id of this.tanks.keys()) if (!kept.has(id)) this.tanks.delete(id);
  }
}

/** Pasa a `to` lo que quepa de `from`, como mucho `most` litros. */
export function pour(from: FuelTank, to: FuelTank, most = Infinity): number {
  const moved = Math.max(0, Math.min(most, from.litres, to.capacity - to.litres));
  from.litres -= moved;
  to.litres += moved;
  return moved;
}

interface Hose {
  readonly from: FuelTank;
  readonly to: FuelTank;
  /** De un bidón a un motor hay una bomba; entre iguales, solo se iguala el nivel. */
  readonly pumped: boolean;
}

/** Las mangueras de un mecanismo. */
export class FuelLines {
  private readonly hoses: Hose[] = [];

  constructor(
    entities: Readonly<Record<EntityId, EntityRecord>>,
    connections: readonly ConnectionRecord[],
    store: FuelStore,
  ) {
    for (const { kind, a, b } of connections) {
      if (kind !== 'hose' || b === null) continue;
      const [one, other] = [entities[a]!, entities[b]!];
      const [first, second] = [store.tankOf(one), store.tankOf(other)];
      if (!first || !second) continue;
      const burns = [one, other].map(({ type }) => getPart(type).engine !== undefined);
      const isReversed = burns[0]! && !burns[1]!;
      this.hoses.push({
        from: isReversed ? second : first,
        to: isReversed ? first : second,
        pumped: burns[0] !== burns[1],
      });
    }
  }

  step(dt: number): void {
    for (const { from, to, pumped } of this.hoses) {
      if (pumped) {
        // Un motor enorme pide más que uno de cortacésped.
        pour(from, to, Math.max(FLOW, to.capacity / 10) * dt);
        continue;
      }
      const gap = from.litres / from.capacity - to.litres / to.capacity;
      const [full, empty] = gap > 0 ? [from, to] : [to, from];
      const share = Math.min(1, LEVELLING * dt);
      pour(full, empty, Math.abs(gap) * Math.min(from.capacity, to.capacity) * 0.5 * share);
    }
  }
}
