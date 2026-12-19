import { IDENTITY_TRANSFORM, type Vec3 } from '@/core/math';
import { PhysicsWorld, type BodyHandle } from '@/engine/physics/PhysicsWorld';
import type { SurfaceHit } from '@/editor/placement';
import { FixedStepper } from '@/engine/simulation/FixedStepper';
import { getEntityShapes } from '@/entities/registry';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import type { Level } from '@/game/level/types';
import { Player, type PlayerIntent } from '@/game/player/Player';
import { getMaterial } from '@/materials/catalog';

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 6;
const PICK_DISTANCE = 100;

/**
 * Partida en ejecución. Se deriva del documento del mundo y puede destruirse y recrearse
 * en cualquier momento. No depende de React ni de Three.js: los tests la ejecutan en Node.
 */
export class GameRuntime {
  readonly player: Player;
  private readonly stepper = new FixedStepper(STEP, MAX_STEPS_PER_FRAME);
  private readonly bodies = new Map<EntityId, { entity: EntityRecord; handle: BodyHandle }>();

  private constructor(
    private readonly physics: PhysicsWorld,
    level: Level,
    spawn: Vec3,
  ) {
    for (const { shapes, materialId, solid } of level.pieces) {
      if (!solid) continue;
      physics.addStaticBody(IDENTITY_TRANSFORM, shapes, getMaterial(materialId).physical);
    }
    this.player = new Player(physics, spawn);
  }

  static async create(level: Level, world: WorldDocument): Promise<GameRuntime> {
    const physics = await PhysicsWorld.create(world.simulation.gravity);
    const runtime = new GameRuntime(physics, level, level.spawn.position);
    runtime.syncEntities(world.entities);
    return runtime;
  }

  /**
   * Aplica al motor solo las diferencias. Como los registros son inmutables, basta comparar
   * referencias para saber qué ha cambiado.
   */
  syncEntities(entities: WorldDocument['entities']): void {
    for (const [id, { entity, handle }] of this.bodies) {
      if (entities[id] === entity) continue;
      this.physics.removeBody(handle);
      this.bodies.delete(id);
    }
    for (const entity of Object.values(entities)) {
      if (this.bodies.has(entity.id)) continue;
      const handle = this.physics.addStaticBody(
        entity.transform,
        getEntityShapes(entity),
        getMaterial(entity.materialId).physical,
      );
      this.bodies.set(entity.id, { entity, handle });
    }
  }

  /** Superficie que se ve en una dirección (unitaria) desde un punto. */
  pick(origin: Vec3, direction: Vec3): SurfaceHit | null {
    const hit = this.physics.castRay(origin, direction, PICK_DISTANCE);
    if (!hit) return null;
    const { point, normal, body } = hit;
    for (const { entity, handle } of this.bodies.values()) {
      if (handle === body) return { point, normal, target: entity };
    }
    return { point, normal, target: null };
  }

  /** Avanza la partida y devuelve el factor de interpolación para el render. */
  advance(delta: number, intent: PlayerIntent): number {
    return this.stepper.advance(delta, (dt) => {
      this.player.beforeStep(dt, intent);
      this.physics.step(dt);
      this.player.afterStep();
    });
  }

  dispose(): void {
    this.physics.dispose();
  }
}
