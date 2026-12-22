import { useEffect, useRef, useState } from 'react';
import { isLessonLab } from '@/lessons';
import type { LabSummary } from '@/persistence/storage';
import {
  deleteLab,
  exportLab,
  importLab,
  newLab,
  openLab,
  refreshLabs,
  renameLab,
  saveNow,
  setAutosave,
  useLabStore,
} from '@/state/labStore';
import { useSettingsStore } from '@/state/settingsStore';
import { useWorldStore } from '@/state/worldStore';

const formatDate = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' });

function LabRow({ lab, current }: { lab: LabSummary; current: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null) {
    return (
      <li className="labs__row" aria-current={current}>
        <form
          className="labs__rename"
          onSubmit={(event) => {
            event.preventDefault();
            void renameLab(lab.id, draft);
            setDraft(null);
          }}
        >
          <input
            aria-label="Nombre del laboratorio"
            maxLength={60}
            autoFocus
            value={draft}
            onFocus={(event) => event.target.select()}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => event.key === 'Escape' && setDraft(null)}
          />
          <button type="submit" className="link" disabled={!draft.trim()}>
            Guardar
          </button>
          <button type="button" className="link" onClick={() => setDraft(null)}>
            Cancelar
          </button>
        </form>
      </li>
    );
  }
  return (
    <li className="labs__row" aria-current={current}>
      <button
        type="button"
        className="labs__open"
        disabled={current}
        onClick={() => openLab(lab.id)}
      >
        <strong>{lab.name}</strong>
        <span>
          {current ? 'Abierto' : formatDate.format(lab.savedAt)}, {lab.pieces}{' '}
          {lab.pieces === 1 ? 'pieza' : 'piezas'}
        </span>
      </button>
      {confirming ? (
        <>
          <button type="button" className="link link--danger" onClick={() => deleteLab(lab.id)}>
            Sí, eliminar
          </button>
          <button type="button" className="link" onClick={() => setConfirming(false)}>
            Cancelar
          </button>
        </>
      ) : (
        <>
          <button type="button" className="link" onClick={() => setDraft(lab.name)}>
            Renombrar
          </button>
          <button type="button" className="link" onClick={() => exportLab(lab.id)}>
            Exportar
          </button>
          <button type="button" className="link" onClick={() => setConfirming(true)}>
            Eliminar
          </button>
        </>
      )}
    </li>
  );
}

/** Laboratorios guardados, en la portada y en la pausa. */
export function LabList() {
  const { labs: all, status } = useLabStore();
  // Los de las lecciones se abren desde su lista.
  const labs = all.filter(({ id }) => !isLessonLab(id));
  const autosave = useSettingsStore((state) => state.autosave);
  const unsaved = status === 'unsaved' || status === 'failed';
  const currentId = useWorldStore((state) => state.world.id);
  const fileRef = useRef<HTMLInputElement>(null);

  // Al pausar se guarda lo pendiente y se actualiza la lista.
  useEffect(() => {
    if (useLabStore.getState().loaded) void refreshLabs();
  }, []);

  return (
    <section className="labs" aria-label="Laboratorios guardados">
      <header className="labs__header">
        <button type="button" className="link" onClick={newLab}>
          Nuevo
        </button>
        <button type="button" className="link" onClick={() => fileRef.current?.click()}>
          Importar
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json"
          hidden
          onChange={(event) => {
            const [file] = event.target.files ?? [];
            // Permite volver a elegir el mismo archivo.
            event.target.value = '';
            if (file) void importLab(file);
          }}
        />
      </header>
      <div className="labs__saving">
        <label>
          <input
            type="checkbox"
            checked={autosave}
            onChange={(event) => setAutosave(event.target.checked)}
          />
          Guardar automáticamente
        </label>
        {unsaved && (
          <button type="button" className="link" onClick={() => void saveNow().then(refreshLabs)}>
            Guardar cambios
          </button>
        )}
      </div>
      {labs.length === 0 ? (
        <p className="labs__empty">Lo que guardes aparecerá aquí.</p>
      ) : (
        <ul>
          {labs.map((lab) => (
            <LabRow key={lab.id} lab={lab} current={lab.id === currentId} />
          ))}
        </ul>
      )}
    </section>
  );
}
