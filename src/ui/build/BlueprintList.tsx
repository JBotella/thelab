import { useState } from 'react';
import type { WorldDocument } from '@/entities/types';
import {
  blueprintKey,
  deleteBlueprint,
  renameBlueprint,
  startRenaming,
  useBlueprintStore,
} from '@/state/blueprintStore';
import { useEditorStore } from '@/state/editorStore';
import { findPlaceable } from '@/state/placeables';
import { Icon } from './icons';
import { usePartDrag } from './usePartDrag';

function NameInput({ blueprint }: { blueprint: WorldDocument }) {
  const [draft, setDraft] = useState(blueprint.name);
  return (
    <input
      aria-label="Nombre de la construcción"
      maxLength={60}
      autoFocus
      onFocus={(event) => event.target.select()}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => renameBlueprint(blueprint, draft.trim())}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') startRenaming(null);
      }}
    />
  );
}

function BlueprintRow({ blueprint }: { blueprint: WorldDocument }) {
  const { id, name, entities } = blueprint;
  const key = blueprintKey(id);
  const active = useEditorStore((state) => state.placing === key);
  const renaming = useBlueprintStore((state) => state.renaming === id);
  const [confirming, setConfirming] = useState(false);
  const handlers = usePartDrag(key);
  const count = Object.keys(entities).length;

  if (renaming) {
    return (
      <li>
        <NameInput blueprint={blueprint} />
      </li>
    );
  }
  if (confirming) {
    return (
      <li>
        <p>¿Eliminar «{name}»?</p>
        <button type="button" className="tool" onClick={() => deleteBlueprint(blueprint)}>
          Sí, eliminar
        </button>
        <button type="button" className="tool" autoFocus onClick={() => setConfirming(false)}>
          No
        </button>
      </li>
    );
  }
  return (
    <li>
      <button
        type="button"
        className="part"
        aria-pressed={active}
        title={`${name}: ${count} ${count === 1 ? 'pieza' : 'piezas'}. Arrástrala al laboratorio o a un hueco.`}
        {...handlers}
      >
        <Icon name={findPlaceable(key)?.icon ?? 'blueprints'} />
        {name}
      </button>
      <button
        type="button"
        className="tool"
        title="Cambiar el nombre"
        aria-label={`Cambiar el nombre de ${name}`}
        onClick={() => startRenaming(id)}
      >
        <Icon name="rename" />
      </button>
      <button
        type="button"
        className="tool"
        title="Eliminar"
        aria-label={`Eliminar ${name}`}
        onClick={() => setConfirming(true)}
      >
        <Icon name="delete" />
      </button>
    </li>
  );
}

/** Construcciones guardadas por el jugador. Se colocan igual que un componente. */
export function BlueprintList({ blueprints }: { blueprints: readonly WorldDocument[] }) {
  return (
    <ul className="blueprints">
      {blueprints.map((blueprint) => (
        <BlueprintRow key={blueprint.id} blueprint={blueprint} />
      ))}
    </ul>
  );
}
