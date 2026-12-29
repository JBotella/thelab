import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { createApparatus, type Apparatus, type Surroundings } from '@/systems/apparatus';

/** Los aparatos del laboratorio: los crea, los hace funcionar y los olvida al volver a empezar. */
export class Workbench {
  private readonly items = new Map<EntityId, Apparatus>();

  constructor(private readonly world: Surroundings) {}

  of(id: EntityId): Apparatus | null {
    return this.items.get(id) ?? null;
  }

  get all(): readonly Apparatus[] {
    return [...this.items.values()];
  }

  /** Vuelven a empezar: todos, o los que cumplen algo. */
  reset(isReset: (id: EntityId) => boolean = () => true): void {
    for (const id of this.items.keys()) if (isReset(id)) this.items.delete(id);
  }

  step(dt: number, entities: readonly EntityRecord[]): void {
    const present = new Set<EntityId>();
    for (const entity of entities) {
      const build = getPart(entity.type).apparatus;
      if (!build) continue;
      present.add(entity.id);
      const known = this.items.get(entity.id);
      if (known?.entity === entity) continue;
      const model = build(entity.params);
      // Moverla o cambiarle un ajuste no borra lo que lleva hecho.
      if (known?.model.kind === model.kind) Object.assign(known, { entity, model });
      else this.items.set(entity.id, createApparatus(entity, model));
    }
    this.reset((id) => !present.has(id));
    const { all } = this;
    for (const apparatus of all) apparatus.step(dt, this.world, all);
  }
}
