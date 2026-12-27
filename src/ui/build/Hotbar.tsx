import { getConnectionKind, isLineKind, type ConnectionKind } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import { stopPlacing } from '@/state/editorActions';
import { useEditorStore, useSelected } from '@/state/editorStore';
import { useKeyNames, useKeyText } from '@/state/keys';
import { assignSlot, useHotbarStore } from '@/state/hotbarStore';
import { usePlaceable } from '@/state/placeables';
import { Icon } from './icons';
import { LinkPalette } from './LinkPalette';
import { usePartDrag } from './usePartDrag';

const TOOL_HINTS = {
  select:
    'Arrastra una pieza para moverla. Clic para seleccionar, doble clic para todo el mecanismo.',
  move: 'Arrastra la pieza, o sus flechas para moverla en una sola dirección.',
  rotate: 'Arrastra los anillos: la pieza sigue al ratón. Con Mayús gira de grado en grado.',
  scale: 'Arrastra los cubos para cambiar las dimensiones.',
} as const;

const GRAB_HINT =
  'Suéltala en el suelo, en otra pieza, en un eje o en un motor. Con R se gira, Esc cancela. En las mesas, las máquinas salen a escala 1:5.';
const MOUNT_HINT =
  'Acércala a un eje o a un motor: se pone azul cuando va a montarse. Con R se gira, Esc cancela.';

const CABLE_HINT = 'Pulsa C para conectarla con cables. Arrástrala para moverla.';
const BELT_HINT = 'Pulsa C y después otra polea para unirlas con una correa.';
const FUEL_HINT =
  'Pulsa C para unir el bidón y el motor con una manguera. Arrástrala para moverla.';
const PIPE_HINT = 'Pulsa C para conectarla con tuberías. Arrástrala para moverla.';

function ropeHint(pulleys: number | null): string {
  if (pulleys === null) return 'Cuerda: pulsa donde se ata, o un tambor para enrollarla en él.';
  if (pulleys === 0)
    return 'Ahora, las poleas por las que pasa y, al final, donde acaba. Esc cancela.';
  const through = pulleys === 1 ? 'una polea' : `${pulleys} poleas`;
  return `Pasa por ${through}. Pulsa otra, o donde acaba la cuerda.`;
}

function linkHint(kind: ConnectionKind, started: boolean, terminal: string | null): string {
  const { name, description } = getConnectionKind(kind);
  if (isLineKind(kind)) {
    if (terminal)
      return started ? `Clic para conectar a ${terminal}.` : `Clic para empezar en ${terminal}.`;
    const end = kind === 'pipe' ? 'una boca azul' : kind === 'hose' ? 'un depósito' : 'un borne';
    return started ? `Ahora, ${end} de la otra pieza.` : `${name}: pulsa ${end}. ${description}`;
  }
  if (kind === 'belt') return started ? 'Ahora, la otra polea.' : 'Correa: pulsa una polea.';
  return started
    ? 'Ahora, pulsa la pieza, el suelo o la pared que la sujeta.'
    : `${name}: pulsa la pieza que se moverá. ${description}`;
}

function useHint(): string {
  const {
    pouring,
    placing,
    dragging,
    grabbing,
    tool,
    linkKind,
    linkStart,
    notice,
    pointedTerminal,
    turning,
  } = useEditorStore();
  const placeable = usePlaceable(placing);
  const selected = useSelected();
  const count = selected.length;
  const only = count === 1 ? getPart(selected[0]!.type) : null;
  const isPulley = only?.rotor?.(selected[0]!.params).kind === 'pulley';
  const connectHint = only?.fuel
    ? FUEL_HINT
    : only?.hydraulic?.(selected[0]!.params).mouths.length
      ? PIPE_HINT
      : isPulley
        ? BELT_HINT
        : only?.electrical && CABLE_HINT;
  if (turning !== null) {
    const shown = turning.toLocaleString('es', { maximumFractionDigits: 2 });
    return `Girado ${shown}°. Lejos del centro va más fino, y con Mayús, diez veces más.`;
  }
  if (grabbing) return GRAB_HINT;
  if (placeable?.mounts) return MOUNT_HINT;
  if (dragging) return 'Suelta en el laboratorio para colocar, o en un hueco para guardarlo ahí.';
  if (placing)
    return 'Clic para colocar, Mayús + clic para seguir colocando. Con R se gira, Esc cancela.';
  if (pouring) return 'Haz clic en el recipiente en el que lo quieres verter. Esc cancela.';
  if (notice) return notice;
  if (tool === 'link' && linkKind === 'rope')
    return ropeHint(linkStart?.route?.length ?? (linkStart ? 0 : null));
  if (tool === 'link') return linkHint(linkKind, linkStart !== null, pointedTerminal);
  if (tool === 'select') return connectHint ?? TOOL_HINTS.select;
  if (count === 0) return 'Haz clic en una pieza para empezar.';
  if (tool === 'scale' && count > 1) return 'Para escalar, selecciona una sola pieza.';
  return TOOL_HINTS[tool];
}

function Slot({ index, content }: { index: number; content: string | null }) {
  const placeable = usePlaceable(content);
  const active = useEditorStore((state) => placeable !== null && state.placing === content);
  const handlers = usePartDrag(placeable && content);
  const name = placeable?.name ?? 'Vacío';
  return (
    <button
      type="button"
      className="part slot"
      aria-pressed={active}
      aria-label={`Hueco ${index + 1}: ${name}`}
      title={
        placeable
          ? `${name} (${index + 1}). Clic derecho para quitar.`
          : 'Arrastra aquí un componente'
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
      {placeable && <Icon name={placeable.icon} />}
    </button>
  );
}

export function Hotbar() {
  const slots = useHotbarStore((state) => state.slots);
  const linking = useEditorStore((state) => state.tool === 'link' && !state.placing);
  const hint = useHint();
  const text = useKeyText();
  const keyOf = useKeyNames();
  const fly = (['forward', 'left', 'back', 'right'] as const).map(keyOf);
  return (
    <footer className="hotbar">
      {linking && <LinkPalette />}
      <p className="hotbar__hint">{text(hint)}</p>
      <div className="panel hotbar__slots">
        {slots.map((content, index) => (
          <Slot key={index} index={index} content={content} />
        ))}
      </div>
      <p className="hotbar__hint hotbar__hint--camera">
        Rueda acercar · pulsada, orbitar · con Mayús, desplazar · botón derecho, menú ·{' '}
        {fly.join(fly.every((name) => name.length === 1) ? '' : ' ')} volar
      </p>
    </footer>
  );
}
