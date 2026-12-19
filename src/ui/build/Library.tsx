import { useState } from 'react';
import { categories, matches, searchParts } from '@/entities/categories';
import { listParts } from '@/entities/registry';
import type { PartDefinition } from '@/entities/types';
import { useBlueprintStore } from '@/state/blueprintStore';
import { MY_BLUEPRINTS, useEditorStore } from '@/state/editorStore';
import { BlueprintList } from './BlueprintList';
import { Icon } from './icons';
import { usePartDrag } from './usePartDrag';
import { useStudy } from './useStudy';

function PartButton({ part }: { part: PartDefinition }) {
  const active = useEditorStore((state) => state.placing === part.type);
  const handlers = usePartDrag(part.type);
  const study = useStudy(part.type);
  return (
    <button type="button" className="part" aria-pressed={active} {...handlers} {...study}>
      <Icon name={part.type} />
      {part.name}
    </button>
  );
}

const SECTIONS = [...categories, { id: MY_BLUEPRINTS, name: 'Mis construcciones' } as const];

export function Library() {
  const [query, setQuery] = useState('');
  const category = useEditorStore((state) => state.category);
  const blueprints = useBlueprintStore((state) => state.blueprints);
  const parts = listParts();
  const searching = query.trim() !== '';
  const visible = searching
    ? searchParts(parts, query)
    : parts.filter((part) => part.category === category);
  const found = searching
    ? blueprints.filter(({ name }) => matches(name, query))
    : category === MY_BLUEPRINTS
      ? blueprints
      : [];
  const count = visible.length + found.length;
  const title = searching
    ? `Resultados (${count})`
    : SECTIONS.find(({ id }) => id === category)!.name;

  return (
    <aside className="panel library" aria-label="Biblioteca de componentes">
      <input
        type="search"
        className="library__search"
        placeholder="Buscar componente"
        aria-label="Buscar componente"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && event.currentTarget.blur()}
      />
      <div className="library__body">
        <nav className="library__categories" aria-label="Categorías">
          {SECTIONS.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              className="tool"
              aria-label={name}
              aria-pressed={!searching && category === id}
              title={name}
              onClick={() => {
                useEditorStore.setState({ category: id });
                setQuery('');
              }}
            >
              <Icon name={id} />
            </button>
          ))}
        </nav>
        <div className="library__parts">
          <h2>{title}</h2>
          {searching && count === 0 && <p>Nada coincide con «{query.trim()}».</p>}
          {!searching && category === MY_BLUEPRINTS && count === 0 && (
            <p>
              Selecciona unas piezas y elige «Guardar construcción» con el botón derecho. Aparecerán
              aquí para usarlas en cualquier laboratorio.
            </p>
          )}
          <div className="library__scroll">
            <div className="library__grid">
              {visible.map((part) => (
                <PartButton key={part.type} part={part} />
              ))}
            </div>
            <BlueprintList blueprints={found} />
          </div>
        </div>
      </div>
    </aside>
  );
}
