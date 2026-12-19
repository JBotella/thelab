import { isBoxed, selectionMode } from '@/editor/selection';
import { entityBounds } from '@/editor/transform';
import { select } from '@/state/editorActions';
import { useEditorStore } from '@/state/editorStore';
import { useWorldStore } from '@/state/worldStore';
import type { Aim } from './Aim';

/** Recuadro de selección, arrastrando desde un sitio vacío. */
export class BoxSelect {
  readonly cursor = 'crosshair';

  constructor(
    private readonly aim: Aim,
    private readonly start: PointerEvent,
  ) {}

  move({ clientX, clientY }: PointerEvent): void {
    const { start } = this;
    useEditorStore.setState({
      selectionBox: { from: [start.clientX, start.clientY], to: [clientX, clientY] },
    });
  }

  update(): void {}

  end(event: PointerEvent): void {
    // Con Esc ya no hay recuadro.
    if (!useEditorStore.getState().selectionBox) return;
    useEditorStore.setState({ selectionBox: null });
    const [a, b] = [this.aim.toScreen(this.start), this.aim.toScreen(event)];
    const box = {
      min: [Math.min(a.x, b.x), Math.min(a.y, b.y)],
      max: [Math.max(a.x, b.x), Math.max(a.y, b.y)],
    } as const;
    const touching = b.x < a.x;
    const ids = Object.values(useWorldStore.getState().world.entities).flatMap((entity) => {
      const transform = this.aim.poseOf(entity.id) ?? entity.transform;
      const outline = this.aim.outline(entityBounds({ ...entity, transform }));
      return outline && isBoxed(outline, box, touching) ? [entity.id] : [];
    });
    select(ids, selectionMode(event));
  }
}
