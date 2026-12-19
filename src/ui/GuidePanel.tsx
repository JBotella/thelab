import { hasPart } from '@/entities/registry';
import { useEditorStore, useSelected } from '@/state/editorStore';
import { isExploring, toggleGuide, useSessionStore } from '@/state/sessionStore';
import { PartGuide } from './PartGuide';

/** Al construir: la del componente que se señala en la biblioteca o, si está abierta, la del elegido. */
function BuildGuide() {
  const studied = useSessionStore((state) => state.studied);
  const open = useSessionStore((state) => state.guideOpen);
  const placing = useEditorStore((state) => state.placing);
  const selected = useSelected();
  // Una construcción guardada no es un componente: no tiene ficha.
  const chosen = placing && hasPart(placing) ? placing : selected[0]?.type;
  const type = studied ?? (open ? chosen : null);
  const onClose = open ? toggleGuide : undefined;
  if (type) return <PartGuide key={type} type={type} onClose={onClose} />;
  if (!open) return null;
  return (
    <aside className="panel guide" aria-label="Ficha">
      <p>
        Elige un componente de la biblioteca, o selecciona una pieza, para ver qué es y cómo se usa.
      </p>
      <button type="button" className="tool" onClick={toggleGuide}>
        Cerrar
      </button>
    </aside>
  );
}

/** Ficha del componente que interesa ahora. A pie la abre la tecla H. */
export function GuidePanel() {
  const { active, studied } = useSessionStore();
  const exploring = useSessionStore(isExploring);
  if (!active) return null;
  if (!exploring) return <BuildGuide />;
  return studied && <PartGuide key={studied} type={studied} exploring />;
}
