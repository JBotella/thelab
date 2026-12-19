import { useState } from 'react';
import { renameWorld } from '@/state/editorActions';
import { useLabStore } from '@/state/labStore';
import { useWorldStore } from '@/state/worldStore';

const STATUS = { saved: 'Guardado', pending: 'Guardando…', failed: 'Sin guardar' } as const;

/** Nombre del laboratorio abierto y estado del autoguardado. */
export function LabName() {
  const name = useWorldStore((state) => state.world.name);
  const { status, error } = useLabStore();
  const edited = useWorldStore((state) => state.past.length > 0);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft?.trim()) renameWorld(draft.trim());
    setDraft(null);
  };
  return (
    <div className="panel lab-name">
      <input
        aria-label="Nombre del laboratorio"
        maxLength={60}
        value={draft ?? name}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      />
      <span role="status" title={error ?? undefined} data-status={status}>
        {status === 'saved' && !edited ? '' : STATUS[status]}
      </span>
    </div>
  );
}
