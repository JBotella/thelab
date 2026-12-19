import { listParts } from '@/entities/registry';
import { togglePlacing } from '@/state/editorActions';
import { useEditorStore, useSelected } from '@/state/editorStore';
import { Icon } from './icons';

const TOOL_HINTS = {
  select: 'Clic para seleccionar, Mayús + clic para añadir.',
  move: 'Arrastra las flechas para mover.',
  rotate: 'Arrastra los anillos para girar.',
  scale: 'Arrastra los cubos para cambiar las dimensiones.',
} as const;

function useHint(): string {
  const placing = useEditorStore((state) => state.placing);
  const tool = useEditorStore((state) => state.tool);
  const count = useSelected().length;
  if (placing) return 'Clic para colocar, Mayús + clic para seguir colocando. R gira, Esc cancela.';
  if (tool === 'select') return TOOL_HINTS.select;
  if (count === 0) return 'Haz clic en una pieza para empezar.';
  if (tool === 'scale' && count > 1) return 'Para escalar, selecciona una sola pieza.';
  return TOOL_HINTS[tool];
}

export function PartBar() {
  const placing = useEditorStore((state) => state.placing);
  const hint = useHint();
  return (
    <footer className="part-bar">
      <p className="part-bar__hint">{hint}</p>
      <div className="panel part-bar__parts">
        {listParts().map(({ type, name }) => (
          <button
            key={type}
            type="button"
            className="part"
            aria-pressed={placing === type}
            onClick={() => togglePlacing(type)}
          >
            <Icon name={type} />
            {name}
          </button>
        ))}
      </div>
      <p className="part-bar__hint part-bar__hint--camera">
        WASD volar · Q/E bajar y subir · botón derecho mirar · rueda acercar · F encuadrar
      </p>
    </footer>
  );
}
