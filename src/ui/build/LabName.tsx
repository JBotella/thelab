import { useState } from 'react';
import { renameWorld } from '@/state/editorActions';
import { saveNow, setAutosave, useLabStore } from '@/state/labStore';
import { useSettingsStore } from '@/state/settingsStore';
import { useWorldStore } from '@/state/worldStore';
import { Icon } from './icons';

const STATUS = {
  saved: 'Guardado',
  unsaved: 'Guardar',
  saving: 'Guardando…',
  failed: 'Reintentar',
} as const;

/** Nombre del laboratorio abierto, guardado manual y autoguardado. */
export function LabName() {
  const name = useWorldStore((state) => state.world.name);
  const { status, error } = useLabStore();
  const autosave = useSettingsStore((state) => state.autosave);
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
      <button
        type="button"
        className="tool lab-name__save"
        data-status={status}
        disabled={status === 'saved' || status === 'saving'}
        title={error ?? 'Guardar ahora (Ctrl+S)'}
        onClick={() => void saveNow()}
      >
        {STATUS[status]}
      </button>
      <button
        type="button"
        className="tool lab-name__auto"
        aria-pressed={autosave}
        aria-label="Autoguardado"
        title={
          autosave
            ? 'Autoguardado activado: cada cambio se guarda solo. Pulsa para guardar tú.'
            : 'Autoguardado desactivado: guarda con el botón o con Ctrl+S. Pulsa para activarlo.'
        }
        onClick={() => setAutosave(!autosave)}
      >
        <Icon name="autosave" />
      </button>
    </div>
  );
}
