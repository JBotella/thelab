import { Raycaster, Vector2, Vector3, type Camera } from 'three';
import type { Bounds } from '@/core/geometry';
import { distance, type Transform, type Vec3 } from '@/core/math';
import type { Sight } from '@/editor/mounting';
import type { SurfaceHit } from '@/editor/placement';
import type { ScreenBox } from '@/editor/selection';
import { aimAtTerminal } from '@/editor/wiring';
import type { ConnectionRecord, LineKind } from '@/entities/connections';
import type { EntityId, EntityRecord, Terminal } from '@/entities/types';
import { parkVehicle } from '@/state/editorActions';
import { useWorldStore } from '@/state/worldStore';
import { scaleAt } from '@/game/level/benches';
import type { Level } from '@/game/level/types';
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
    private readonly level: Level,
  ) {}

  track(event: PointerEvent): void {
    this.cursor = this.toScreen(event);
  }

  leave(): void {
    this.cursor = null;
  }

  toScreen({ clientX, clientY }: MouseEvent): Vector2 {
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

  /** Hacia quien mira. Es la misma en todo el visor, para que nada dé vueltas al mover el ratón. */
  toViewer(): Vec3 {
    const [x, y, z] = this.getCamera().getWorldDirection(new Vector3()).toArray();
    return [-x, -y, -z];
  }

  pick(sight: Sight | null, ignored?: ReadonlySet<EntityId>): SurfaceHit | null {
    return sight && this.runtime.pick(sight.origin, sight.direction, ignored);
  }

  /** Sobre algo en marcha no se construye: no está donde dice el documento. */
  pickStill(sight: Sight | null, ignored?: ReadonlySet<EntityId>): SurfaceHit | null {
    const hit = this.pick(sight, ignored);
    if (hit?.onDoor || hit?.onGate) return null;
    return hit?.target && this.isActive(hit.target.id) ? null : hit;
  }

  /** Si se señala un coche que se quedó en marcha, lo apaga donde está para poder trabajar en él. */
  park(sight: Sight | null, ignored?: ReadonlySet<EntityId>): void {
    const target = this.pick(sight, ignored)?.target;
    const pieces = target && this.runtime.parkedAt(target.id);
    if (pieces) parkVehicle(pieces);
  }

  /** Donde se apoyaría una pieza: también en el agua, que no es sólida pero la sostiene o la moja. */
  pickPlace(sight: Sight | null, ignored?: ReadonlySet<EntityId>): SurfaceHit | null {
    const solid = this.pickStill(sight, ignored);
    const water = sight && this.runtime.pickWater(sight.origin, sight.direction, ignored);
    if (!sight || !water) return solid;
    const closer =
      !solid || distance(sight.origin, water.point) < distance(sight.origin, solid.point);
    return closer ? water : solid;
  }

  /** Borne o boca más cercano a lo que se señala, entre las piezas paradas. */
  pickTerminal(kind: LineKind): { entity: EntityRecord; terminal: Terminal } | null {
    const sight = this.sight();
    if (!sight) return null;
    const entities = Object.values(useWorldStore.getState().world.entities);
    const still = entities.filter(({ id }) => !this.isActive(id));
    return aimAtTerminal(this.pickStill(sight), sight, still, kind);
  }

  /** Recuadro que ocupa en pantalla; null si parte queda detrás de la cámara. */
  outline({ min, max }: Bounds): ScreenBox | null {
    const camera = this.getCamera();
    const corners = Array.from({ length: 8 }, (_, i) =>
      new Vector3(
        i & 1 ? max[0] : min[0],
        i & 2 ? max[1] : min[1],
        i & 4 ? max[2] : min[2],
      ).project(camera),
    );
    // Lo que está detrás se proyecta más allá del plano lejano.
    if (corners.some(({ z }) => z > 1)) return null;
    const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
    return {
      min: [Math.min(...xs), Math.min(...ys)],
      max: [Math.max(...xs), Math.max(...ys)],
    };
  }

  /** Dónde se ve ahora una pieza, también si se está moviendo. */
  poseOf(id: EntityId): Transform | null {
    return this.runtime.poseOf(id);
  }

  /** Cuánto se reducen esas piezas si se colocan ahí. */
  scaleAt(point: Vec3, pieces?: readonly EntityRecord[]): number {
    return scaleAt(this.level, point, pieces);
  }

  isActive(id: EntityId): boolean {
    return this.runtime.isActive(id);
  }

  /** En qué se meterían unas piezas puestas así: ninguna puede ocupar el sitio de otra. */
  overlapOf(pieces: readonly EntityRecord[], links: readonly ConnectionRecord[]) {
    return this.runtime.overlapOf(pieces, links);
  }
}
