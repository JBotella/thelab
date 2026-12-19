import { getConnectionKind, type ConnectionKind } from '@/entities/connections';
import { isCableKind } from '@/editor/wiring';
import { getPart } from '@/entities/registry';
import { stopPlacing } from '@/state/editorActions';
import { useEditorStore, useSelected } from '@/state/editorStore';
import { assignSlot, useHotbarStore } from '@/state/hotbarStore';
import { Icon } from './icons';
import { LinkPalette } from './LinkPalette';
import { usePartDrag } from './usePartDrag';

const TOOL_HINTS = {
  select:
    'Arrastra una pieza para moverla. Clic para seleccionar, doble clic para todo el mecanismo.',
  move: 'Arrastra la pieza, o sus flechas para moverla en una sola dirección.',
  rotate: 'Arrastra los anillos para girar.',
  scale: 'Arrastra los cubos para cambiar las dimensiones.',
} as const;

const GRAB_HINT =
  'Suéltala en el suelo, en otra pieza, en un eje o en un motor. R gira, Esc cancela. En las mesas, a escala 1:5.';
const MOUNT_HINT =
  'Acércala a un eje o a un motor: se pone azul cuando va a montarse. R gira, Esc cancela.';

const CABLE_HINT = 'Pulsa C para conectarla con cables. Arrástrala para moverla.';

function linkHint(kind: ConnectionKind, started: boolean, terminal: string | null): string {
  const { name, description } = getConnectionKind(kind);
  if (isCableKind(kind)) {
    if (terminal)
      return started ? `Clic para conectar a ${terminal}.` : `Clic para empezar en ${terminal}.`;
    return started
      ? 'Ahora, el borne de la otra pieza.'
      : `${name}: pulsa un borne. ${description}`;
  }
  if (kind === 'belt') return started ? 'Ahora, la otra polea.' : 'Correa: pulsa una polea.';
  return started
    ? 'Ahora, pulsa la pieza, el suelo o la pared que la sujeta.'
    : `${name}: pulsa la pieza que se moverá. ${description}`;
}

function useHint(): string {
  const { placing, dragging, grabbing, tool, linkKind, linkStart, notice, pointedTerminal } =
    useEditorStore();
  const selected = useSelected();
  const count = selected.length;
  const electric = count === 1 && getPart(selected[0]!.type).electrical;
  if (grabbing) return GRAB_HINT;
  if (placing && getPart(placing).mount === 'hinge') return MOUNT_HINT;
  if (dragging) return 'Suelta en el laboratorio para colocar, o en un hueco para guardarlo ahí.';
  if (placing) return 'Clic para colocar, Mayús + clic para seguir colocando. R gira, Esc cancela.';
  if (notice) return notice;
  if (tool === 'link') return linkHint(linkKind, linkStart !== null, pointedTerminal);
  if (tool === 'select') return electric ? CABLE_HINT : TOOL_HINTS.select;
  if (count === 0) return 'Haz clic en una pieza para empezar.';
  if (tool === 'scale' && count > 1) return 'Para escalar, selecciona una sola pieza.';
  return TOOL_HINTS[tool];
}

function Slot({ index, type }: { index: number; type: string | null }) {
  const active = useEditorStore((state) => type !== null && state.placing === type);
  const handlers = usePartDrag(type);
  const name = type ? getPart(type).name : 'Vacío';
  return (
    <button
      type="button"
      className="part slot"
      aria-pressed={active}
      aria-label={`Hueco ${index + 1}: ${name}`}
      title={
        type ? `${name} (${index + 1}). Clic derecho para quitar.` : 'Arrastra aquí un componente'
      }
      {...handlers}
      onPointerUp={() => {
        const { dragging, placing } = useEditorStore.getState();
        if (!dragging) return;
        assignSlot(index, placing);
        stopPlacing();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        assignSlot(index, null);
      }}
    >
      <span className="slot__key">{index + 1}</span>
      {type && <Icon name={type} />}
    </button>
  );
}

export function Hotbar() {
  const slots = useHotbarStore((state) => state.slots);
  const linking = useEditorStore((state) => state.tool === 'link' && !state.placing);
  const hint = useHint();
  return (
    <footer className="hotbar">
      {linking && <LinkPalette />}
      <p className="hotbar__hint">{hint}</p>
      <div className="panel hotbar__slots">
        {slots.map((type, index) => (
          <Slot key={index} index={index} type={type} />
        ))}
      </div>
      <p className="hotbar__hint hotbar__hint--camera">
        Rueda acercar · pulsada, orbitar · con Mayús, desplazar · botón derecho, menú · WASD volar
      </p>
    </footer>
  );
}
