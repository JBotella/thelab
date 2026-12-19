import { useEffect, useRef, useState } from 'react';
import type { LabSummary } from '@/persistence/storage';
import {
  deleteLab,
  exportLab,
  importLab,
  newLab,
  openLab,
  refreshLabs,
  saveNow,
  setAutosave,
  useLabStore,
} from '@/state/labStore';
import { useSettingsStore } from '@/state/settingsStore';
import { useWorldStore } from '@/state/worldStore';
import { UnsavedPrompt } from './UnsavedPrompt';

const formatDate = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' });

function LabRow({ lab, current }: { lab: LabSummary; current: boolean }) {
  const [confirming, setConfirming] = useState(false);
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
  const { labs, status, error } = useLabStore();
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
        <h2>Mis laboratorios</h2>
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
      <UnsavedPrompt />
      {error && (
        <p className="start__notice" role="alert">
          {error}
        </p>
      )}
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
