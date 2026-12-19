import { useState } from 'react';
import { categories, searchParts } from '@/entities/categories';
import { listParts } from '@/entities/registry';
import type { PartDefinition } from '@/entities/types';
import { useEditorStore } from '@/state/editorStore';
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

export function Library() {
  const [category, setCategory] = useState(categories[0]!.id);
  const [query, setQuery] = useState('');
  const parts = listParts();
  const searching = query.trim() !== '';
  const visible = searching
    ? searchParts(parts, query)
    : parts.filter((part) => part.category === category);
  const title = searching
    ? `Resultados (${visible.length})`
    : categories.find(({ id }) => id === category)!.name;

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
          {categories.map(({ id, name }) => {
            const empty = !parts.some((part) => part.category === id);
            return (
              <button
                key={id}
                type="button"
                className="tool"
                aria-label={name}
                aria-pressed={!searching && category === id}
                disabled={empty}
                title={empty ? `${name}: todavía sin componentes` : name}
                onClick={() => {
                  setCategory(id);
                  setQuery('');
                }}
              >
                <Icon name={id} />
              </button>
            );
          })}
        </nav>
        <div className="library__parts">
          <h2>{title}</h2>
          {visible.length === 0 && <p>Nada coincide con «{query.trim()}».</p>}
          <div className="library__grid">
            {visible.map((part) => (
              <PartButton key={part.type} part={part} />
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
