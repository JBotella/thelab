import type { Vector2 } from 'three';
import { carriedBy } from '@/editor/carrying';
import { aimAtSpindle, basePoint, placesAlong, powersVehicle } from '@/editor/mounting';
import type { EntityId } from '@/entities/types';
import { beginGrab, endGrab, previewDrop } from '@/state/editorActions';
import { activeGrid, useEditorStore } from '@/state/editorStore';
import { useWorldStore } from '@/state/worldStore';
import { useSessionStore } from '@/state/sessionStore';
import type { Aim } from './Aim';
import { insideNotice } from './insideNotice';

/** Arrastre de piezas ya colocadas: siguen al ratón por las superficies, como al colocarlas. */
export class Grab {
  readonly cursor = 'grabbing';
  private previous = '';
  private inside: { id: EntityId | null } | null = null;

  private constructor(
    private readonly aim: Aim,
    private readonly id: EntityId,
    private readonly ids: readonly EntityId[],
    private readonly carried: ReadonlySet<EntityId>,
    /** Del cursor a la base de la pieza, en pantalla: así no da un salto al agarrarla. */
    private readonly offset: Vector2,
  ) {}

  /** Agarra la pieza que había bajo el ratón al pulsar; si era parte de la selección, toda. */
  static start(aim: Aim, pressed: Vector2): Grab | null {
    const sight = aim.sight(pressed);
    aim.park(sight);
    const target = aim.pickStill(sight)?.target;
    if (!target) return null;
    const { selection } = useEditorStore.getState();
    const { world } = useWorldStore.getState();
    const ids = selection.includes(target.id)
      ? selection.filter((id) => world.entities[id] && !aim.isActive(id))
      : [target.id];
    const carried = carriedBy(world, ids);
    const offset = aim.project(basePoint(world, target, ids, carried)).sub(pressed);
    beginGrab(ids);
    return new Grab(aim, target.id, ids, carried, offset);
  }

  move(): void {}

  end(): void {
    endGrab();
  }

  /** Una vez por frame. Solo trabaja si el ratón se ha movido o la pieza se ha girado. */
  update(): void {
    const { cursor } = this.aim;
    const state = useEditorStore.getState();
    // Se ha cancelado con Esc sin soltar el botón.
    if (!state.grabbing) return;
    const current = `${cursor?.x} ${cursor?.y} ${state.placingYaw}`;
    if (current === this.previous) return;
    this.previous = current;

    const sight = this.aim.sight(cursor, this.offset);
    const held = useWorldStore.getState().world.entities[this.id];
    if (this.ids.length === 1 && held && powersVehicle(held)) this.aim.park(sight, this.carried);
    const hit = this.aim.pickPlace(sight, this.carried);
    const { entities } = useWorldStore.getState().world;
    const piece = entities[this.id];
    if (!sight || !hit || !piece) return;
    const still = Object.values(entities).filter(
      ({ id }) => !this.carried.has(id) && !this.aim.isActive(id),
    );
    const single = this.ids.length === 1;
    const grid = activeGrid(state);
    const aimed = single ? aimAtSpindle(piece, hit, sight, still) : hit;
    const options = { yaw: state.placingYaw, grid: grid && grid * this.aim.scaleAt(hit.point) };
    // Se queda en el último sitio libre: ninguna pieza puede ocupar el de otra.
    let first: typeof this.inside = null;
    for (const place of single ? placesAlong(piece, aimed, still) : [aimed]) {
      const free = previewDrop(this.id, this.ids, place, options, (world) => {
        this.inside = this.aim.overlapOf(
          [...this.carried].flatMap((id) => world.entities[id] ?? []),
          Object.values(world.connections),
        );
        return this.inside === null;
      });
      if (free) return;
      first ??= this.inside;
    }
    if (first) useSessionStore.setState({ notice: insideNotice(first.id) });
  }
}
