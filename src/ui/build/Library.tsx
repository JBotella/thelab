import { useState } from 'react';
import { categories, matches, searchParts } from '@/entities/categories';
import { listParts } from '@/entities/registry';
import type { PartDefinition } from '@/entities/types';
import { useBlueprintStore } from '@/state/blueprintStore';
import { MY_BLUEPRINTS, useEditorStore } from '@/state/editorStore';
import { readyMade } from '@/experiments/aircraft';
import { themedTables } from '@/game/level/experiments';
import { modelKey } from '@/state/placeables';
import { BlueprintList } from './BlueprintList';
import { Icon } from './icons';
import { connectionKinds, linkKey, type ConnectionDefinition } from '@/entities/connections';
import { startLink } from '@/state/editorActions';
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

/** Las uniones no se colocan: se elige una y se pulsan las dos piezas. */
function LinkButton({ link: { kind, name } }: { link: ConnectionDefinition }) {
  const active = useEditorStore(
    ({ tool, linkKind, placing }) => tool === 'link' && linkKind === kind && !placing,
  );
  const study = useStudy(linkKey(kind));
  return (
    <button
      type="button"
      className="part"
      aria-pressed={active}
      onClick={() => startLink(kind)}
      {...study}
    >
      <Icon name={linkKey(kind)} />
      {name}
    </button>
  );
}

function ModelButton({ id, name, icon }: { id: string; name: string; icon: string }) {
  const key = modelKey(id);
  const active = useEditorStore((state) => state.placing === key);
  const handlers = usePartDrag(key);
  return (
    <button type="button" className="part" aria-pressed={active} {...handlers}>
      <Icon name={icon} />
      {name}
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
  const links = connectionKinds.filter((link) =>
    searching ? matches(`${link.name} ${link.description}`, query) : link.category === category,
  );
  const found = searching
    ? blueprints.filter(({ name }) => matches(name, query))
    : category === MY_BLUEPRINTS
      ? blueprints
      : [];
  const shown = [
    ...readyMade
      .filter(({ name, keywords, category: own = MY_BLUEPRINTS }) =>
        searching ? matches(`${name} ${keywords}`, query) : category === own,
      )
      .map(({ id, name, icon }) => ({ id, name, icon })),
    ...themedTables.flatMap((table) =>
      table.experiments
        .filter(({ name, note }) =>
          searching ? matches(`${name} ${note}`, query) : category === table.category,
        )
        .map(({ id, name }) => ({ id, name, icon: table.category })),
    ),
  ];
  const count = visible.length + links.length + found.length + shown.length;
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
          {!searching && category === MY_BLUEPRINTS && found.length === 0 && (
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
            {links.length > 0 && (
              <>
                <h3>{links.length === 1 ? 'Unión' : 'Uniones'}</h3>
                <div className="library__grid">
                  {links.map((link) => (
                    <LinkButton key={link.kind} link={link} />
                  ))}
                </div>
              </>
            )}
            <BlueprintList blueprints={found} />
            {shown.length > 0 && (
              <>
                <h3>Ya montados</h3>
                <div className="library__grid">
                  {shown.map((model) => (
                    <ModelButton key={model.id} {...model} />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
