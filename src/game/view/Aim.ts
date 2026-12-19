import { Raycaster, Vector2, Vector3, type Camera } from 'three';
import type { Vec3 } from '@/core/math';
import type { Sight } from '@/editor/mounting';
import type { SurfaceHit } from '@/editor/placement';
import type { EntityId } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';

const CENTERED = new Vector2();

/** Lo que señala el ratón en el visor. Las posiciones de pantalla van de -1 a 1. */
export class Aim {
  /** Null fuera del visor. */
  cursor: Vector2 | null = null;
  private readonly raycaster = new Raycaster();

  constructor(
    private readonly surface: HTMLElement,
    private readonly getCamera: () => Camera,
    private readonly runtime: GameRuntime,
  ) {}

  track(event: PointerEvent): void {
    this.cursor = this.toScreen(event);
  }

  leave(): void {
    this.cursor = null;
  }

  toScreen({ clientX, clientY }: PointerEvent): Vector2 {
    const { left, top, width, height } = this.surface.getBoundingClientRect();
    return new Vector2(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2);
  }

  project(point: Vec3): Vector2 {
    const { x, y } = new Vector3(...point).project(this.getCamera());
    return new Vector2(x, y);
  }

  sight(from: Vector2 | null = this.cursor, offset: Vector2 = CENTERED): Sight | null {
    if (!from) return null;
    this.raycaster.setFromCamera(from.clone().add(offset), this.getCamera());
    const { origin, direction } = this.raycaster.ray;
    return { origin: origin.toArray(), direction: direction.toArray() };
  }

  pick(sight: Sight | null, ignored?: ReadonlySet<EntityId>): SurfaceHit | null {
    return sight && this.runtime.pick(sight.origin, sight.direction, ignored);
  }

  /** Sobre algo en marcha no se construye: no está donde dice el documento. */
  pickStill(sight: Sight | null, ignored?: ReadonlySet<EntityId>): SurfaceHit | null {
    const hit = this.pick(sight, ignored);
    return hit?.target && this.isActive(hit.target.id) ? null : hit;
  }

  isActive(id: EntityId): boolean {
    return this.runtime.isActive(id);
  }
}
