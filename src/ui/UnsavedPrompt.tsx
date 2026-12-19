import { answerUnsaved, useLabStore } from '@/state/labStore';

/** Antes de abrir otro laboratorio sin haber guardado este. */
export function UnsavedPrompt() {
  const asking = useLabStore((state) => state.leaving !== null);
  if (!asking) return null;
  return (
    <div className="unsaved" role="alertdialog" aria-label="Cambios sin guardar">
      <p>Este laboratorio tiene cambios sin guardar.</p>
      <button type="button" className="link" autoFocus onClick={() => answerUnsaved('save')}>
        Guardar y seguir
      </button>
      <button type="button" className="link link--danger" onClick={() => answerUnsaved('discard')}>
        Descartar cambios
      </button>
      <button type="button" className="link" onClick={() => answerUnsaved('stay')}>
        Cancelar
      </button>
    </div>
  );
}
