import { IDENTITY_TRANSFORM, type Transform, type Vec3 } from '@/core/math';
import type { SurfaceHit } from '@/editor/placement';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import { PhysicsWorld, type BodyHandle } from '@/engine/physics/PhysicsWorld';
import { FixedStepper } from '@/engine/simulation/FixedStepper';
import type { SimulationPhase } from '@/engine/simulation/phase';
import { getEntityShapes } from '@/entities/registry';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import type { Level } from '@/game/level/types';
import { Player, type PlayerIntent } from '@/game/player/Player';
import { getMaterial } from '@/materials/catalog';

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 6;
const PICK_DISTANCE = 100;
/** Por debajo, una pieza ha salido del laboratorio y deja de simularse. */
const FALL_LIMIT = -30;

interface Actor {
  readonly entity: EntityRecord;
  readonly handle: BodyHandle;
  /** null: la pieza no se mueve, por estar sujeta o porque se está construyendo. */
  readonly dynamic: DynamicBody | null;
}

/**
 * Partida en ejecución. Se deriva del documento del mundo y puede destruirse y recrearse
 * en cualquier momento. No depende de React ni de Three.js: los tests la ejecutan en Node.
 *
 * La simulación nunca modifica el documento. Por eso detenerla o reiniciarla consiste en
 * volver a crear los cuerpos a partir de él.
 */
export class GameRuntime {
  readonly player: Player;
  private readonly stepper = new FixedStepper(STEP, MAX_STEPS_PER_FRAME);
  private readonly actors = new Map<EntityId, Actor>();
  private currentPhase: SimulationPhase = 'stopped';
  private time = 0;
  /** Fracción del paso en curso, para interpolar el render. */
  private alpha = 0;
  private playerMayBeBlocked = false;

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

  get phase(): SimulationPhase {
    return this.currentPhase;
  }

  /** Segundos simulados desde el inicio. */
  get elapsed(): number {
    return this.time;
  }

  /** Alguna pieza se ha movido en el último paso. */
  get moving(): boolean {
    for (const { dynamic } of this.actors.values()) if (dynamic?.moving) return true;
    return false;
  }

  /**
   * Aplica al motor solo las diferencias. Como los registros son inmutables, basta comparar
   * referencias para saber qué ha cambiado.
   */
  syncEntities(entities: WorldDocument['entities']): void {
    for (const [id, { entity, handle }] of this.actors) {
      if (entities[id] === entity) continue;
      this.physics.removeBody(handle);
      this.actors.delete(id);
    }
    for (const entity of Object.values(entities)) {
      if (!this.actors.has(entity.id)) this.actors.set(entity.id, this.createActor(entity));
    }
  }

  setGravity(gravity: Vec3): void {
    this.physics.setGravity(gravity);
  }

  setPhase(phase: SimulationPhase): void {
    if (phase === this.currentPhase) return;
    const rebuild = phase === 'stopped' || this.currentPhase === 'stopped';
    this.currentPhase = phase;
    if (rebuild) return this.restart();
    for (const { dynamic } of this.actors.values()) {
      if (phase === 'paused') dynamic?.freeze();
      else dynamic?.unfreeze();
    }
  }

  /** Devuelve cada pieza a donde se construyó, sin cambiar de fase. */
  restart(): void {
    const entities = [...this.actors.values()].map(({ entity, handle }) => {
      this.physics.removeBody(handle);
      return entity;
    });
    this.actors.clear();
    for (const entity of entities) this.actors.set(entity.id, this.createActor(entity));
    this.time = 0;
    // Una pieza puede reaparecer donde ahora está el jugador.
    this.playerMayBeBlocked = true;
  }

  /** Dónde se ve ahora una pieza. */
  poseOf(id: EntityId): Transform | null {
    const actor = this.actors.get(id);
    if (!actor) return null;
    return actor.dynamic?.poseAt(this.alpha) ?? actor.entity.transform;
  }

  /** m/s */
  speedOf(id: EntityId): number {
    const velocity = this.actors.get(id)?.dynamic?.velocity;
    return velocity ? Math.hypot(...velocity) : 0;
  }

  /** Superficie que se ve en una dirección (unitaria) desde un punto. */
  pick(origin: Vec3, direction: Vec3): SurfaceHit | null {
    const hit = this.physics.castRay(origin, direction, PICK_DISTANCE);
    if (!hit) return null;
    const { point, normal, body } = hit;
    for (const { entity, handle } of this.actors.values()) {
      if (handle === body) return { point, normal, target: entity };
    }
    return { point, normal, target: null };
  }

  /** Avanza la partida. */
  advance(delta: number, intent: PlayerIntent): void {
    this.alpha = this.stepper.advance(delta, (dt) => {
      this.player.beforeStep(dt, intent);
      this.physics.step(dt);
      this.player.afterStep();
      if (this.playerMayBeBlocked) this.player.escapeObstacles();
      this.playerMayBeBlocked = false;

      if (this.currentPhase === 'running') this.time += dt;
      for (const { dynamic } of this.actors.values()) {
        if (!dynamic) continue;
        dynamic.capture();
        if (dynamic.moving && dynamic.height < FALL_LIMIT) dynamic.disable();
      }
    });
  }

  /** Ojos del jugador en el instante que se dibuja. */
  get eye(): Vec3 {
    return this.player.eyeAt(this.alpha);
  }

  dispose(): void {
    this.physics.dispose();
  }

  private createActor(entity: EntityRecord): Actor {
    const { transform, materialId, anchored } = entity;
    const { physical } = getMaterial(materialId);
    const shapes = getEntityShapes(entity);
    if (anchored || this.currentPhase === 'stopped') {
      const handle = this.physics.addStaticBody(transform, shapes, physical);
      return { entity, handle, dynamic: null };
    }
    const dynamic = this.physics.addDynamicBody(transform, shapes, physical);
    if (this.currentPhase === 'paused') dynamic.freeze();
    return { entity, handle: dynamic.handle, dynamic };
  }
}
