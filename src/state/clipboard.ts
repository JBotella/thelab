import type { Fragment } from '@/editor/fragment';
import { deleteSelection, place } from './editorActions';
import { getSelected, isSelectionRunning } from './editorStore';
import { selectionTemplate } from './blueprintStore';
import { useSessionStore } from './sessionStore';
import { isStopped } from './simulationStore';

/** Lo copiado se coloca como un componente más de la biblioteca, con esta clave. */
export const CLIPBOARD = 'clipboard';

/** Dura lo que la sesión y sirve entre laboratorios. Lo que se conserva son las construcciones. */
let copied: Fragment | null = null;
export const getCopied = () => copied;

const notify = (notice: string) => useSessionStore.setState({ notice });
const count = (pieces: number) => (pieces === 1 ? '1 pieza' : `${pieces} piezas`);

/** Copia lo seleccionado tal como está construido, aunque ahora se esté moviendo. */
export function copySelection(): void {
  const template = selectionTemplate();
  if (!template) return notify('Selecciona antes lo que quieras copiar.');
  copied = template;
  // Si se estaba pegando lo anterior, ya no vale.
  place(null);
  notify(`Copiado: ${count(template.entities.length)}. Ctrl+V para pegar.`);
}

export function cutSelection(): void {
  if (!isStopped() || isSelectionRunning()) return notify('Detén el mecanismo para cortar piezas.');
  if (getSelected().length === 0) return;
  copySelection();
  deleteSelection();
}

/** Lo copiado pasa a seguir al ratón hasta que se hace clic. */
export function paste(): void {
  if (!copied) return notify('No hay nada copiado: selecciona piezas y pulsa Ctrl+C.');
  if (!isStopped()) return notify('Detén la simulación para pegar.');
  place(CLIPBOARD);
}
