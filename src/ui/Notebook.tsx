import { useEffect, useMemo, useState } from 'react';
import { isTyping } from '@/game/input/isTyping';
import { isKey, useKeyNames } from '@/state/keys';
import {
  askToNote,
  clearRows,
  deletePage,
  newPage,
  pageOf,
  RATES,
  removeRow,
  renamePage,
  setColumn,
  tableText,
  toggleNotebook,
  useNotebook,
} from '@/state/notebookStore';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { fitAll, type Fit } from '@/systems/notebook/fit';
import { HAND, sameSource, TIME, type Column, type Page } from '@/systems/notebook/types';
import { ScatterChart } from './ScatterChart';
import './notebook.css';

const number = (value: number) => value.toLocaleString('es', { maximumSignificantDigits: 5 });

function ColumnField({ page, axis }: { page: Page; axis: 'x' | 'y' }) {
  const sources = useNotebook((state) => state.sources);
  const now = useNotebook((state) => state.now[axis === 'x' ? 0 : 1]);
  const typed = useNotebook((state) => state.typed);
  const column = page[axis];
  const listed = [TIME, HAND, ...sources];
  // La pieza puede haberse borrado, o dejado de estar seleccionada: se sigue ofreciendo.
  const known = listed.some(({ source }) => sameSource(source, column.source));
  const options: readonly Column[] = known ? listed : [...listed, column];
  const isHand = column.source.kind === 'hand';
  return (
    <div className="notebook__column">
      <label>
        <span>{axis === 'x' ? 'Horizontal (x)' : 'Vertical (y)'}</span>
        <select
          value={options.findIndex(({ source }) => sameSource(source, column.source))}
          onChange={(event) => setColumn(axis, options[Number(event.target.value)]!)}
        >
          {options.map(({ label, unit }, i) => (
            <option key={i} value={i}>
              {unit ? `${label} (${unit})` : label}
            </option>
          ))}
        </select>
      </label>
      {isHand ? (
        <input
          type="number"
          step="any"
          aria-label="Valor escrito a mano"
          placeholder="Escribe el valor"
          value={typed ?? ''}
          onChange={({ target }) =>
            useNotebook.setState({ typed: target.value === '' ? null : Number(target.value) })
          }
        />
      ) : (
        <output>{now === null ? '—' : `${number(now)} ${column.unit}`}</output>
      )}
    </div>
  );
}

const QUALITY = (fit: Fit) =>
  fit.quality > 0.999
    ? 'Encaja casi perfecta'
    : fit.quality > 0.98
      ? 'Encaja bien'
      : fit.quality > 0.85
        ? 'Encaja a medias: repite alguna medida'
        : 'No encaja: puede que no haya una ley sencilla';

function Formula({
  fits,
  chosen,
  onChoose,
}: {
  fits: readonly Fit[];
  chosen: number;
  onChoose: (index: number) => void;
}) {
  const fit = fits[chosen];
  if (!fit) return <p className="notebook__hint">Con tres medidas distintas busco la fórmula.</p>;
  return (
    <div className="notebook__fit">
      <p>
        <strong>{fit.formula}</strong>
        <span>
          {QUALITY(fit)} ({number(fit.quality * 100)} %)
        </span>
      </p>
      {fits.length > 1 && (
        <label>
          <span>Probar otra</span>
          <select value={chosen} onChange={(event) => onChoose(Number(event.target.value))}>
            {fits.map(({ formula }, i) => (
              <option key={i} value={i}>
                {formula}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/** A pie: lo último apuntado y su gráfica, sin nada que pulsar con el ratón. */
export function NotebookNote() {
  const open = useNotebook((state) => state.open);
  const page = useNotebook(pageOf);
  const keyOf = useKeyNames();
  const fits = useMemo(() => fitAll(page?.rows ?? []), [page?.rows]);
  if (!open || !page) return null;
  return (
    <section className="panel notebook notebook--note" aria-label="Cuaderno">
      <h2>{page.title}</h2>
      <ScatterChart rows={page.rows} x={page.x} y={page.y} fit={fits[0] ?? null} />
      {fits[0] && <p>{fits[0].formula}</p>}
      <p className="notebook__hint">
        <kbd>{keyOf('note')}</kbd> Apuntar <kbd>{keyOf('notebook')}</kbd> Abrir el cuaderno
      </p>
    </section>
  );
}

function Sheet({ page }: { page: Page }) {
  const pages = useNotebook((state) => state.pages);
  const every = useNotebook((state) => state.every);
  const keyOf = useKeyNames();
  const [chosen, setChosen] = useState(0);
  const [copied, setCopied] = useState(false);
  const fits = useMemo(() => fitAll(page.rows), [page.rows]);
  const index = Math.min(chosen, Math.max(0, fits.length - 1));
  const copy = () =>
    navigator.clipboard.writeText(tableText(page)).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  return (
    <>
      <div className="notebook__pages">
        <select
          aria-label="Página"
          value={page.id}
          onChange={(event) => useNotebook.setState({ current: event.target.value, every: null })}
        >
          {pages.map(({ id, title, rows }) => (
            <option key={id} value={id}>
              {title} ({rows.length})
            </option>
          ))}
        </select>
        <button type="button" className="tool" onClick={newPage}>
          Página nueva
        </button>
      </div>
      <input
        className="notebook__title"
        aria-label="Título"
        maxLength={60}
        value={page.title}
        onChange={(event) => renamePage(event.target.value)}
      />
      <ColumnField page={page} axis="x" />
      <ColumnField page={page} axis="y" />
      <div className="notebook__actions">
        <button type="button" className="tool tool--accent" onClick={askToNote}>
          Apuntar ({keyOf('note')})
        </button>
        <label>
          <span>Solo, cada</span>
          <select
            value={every ?? ''}
            title="Apunta solo mientras corre la simulación"
            onChange={({ target }) =>
              useNotebook.setState({ every: target.value === '' ? null : Number(target.value) })
            }
          >
            <option value="">no</option>
            {RATES.map((rate) => (
              <option key={rate} value={rate}>
                {rate.toLocaleString('es')} s
              </option>
            ))}
          </select>
        </label>
      </div>
      <ScatterChart rows={page.rows} x={page.x} y={page.y} fit={fits[index] ?? null} />
      <Formula fits={fits} chosen={index} onChoose={setChosen} />
      {page.rows.length > 0 && (
        <>
          <div className="notebook__table">
            <table>
              <thead>
                <tr>
                  <th>{page.x.label}</th>
                  <th>{page.y.label}</th>
                  <th aria-label="Quitar" />
                </tr>
              </thead>
              <tbody>
                {page.rows.map(([x, y], i) => (
                  <tr key={i}>
                    <td>{number(x)}</td>
                    <td>{number(y)}</td>
                    <td>
                      <button
                        type="button"
                        aria-label="Quitar esta medida"
                        onClick={() => removeRow(i)}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="notebook__actions">
            <button type="button" className="tool" onClick={copy}>
              {copied ? 'Tabla copiada' : 'Copiar la tabla'}
            </button>
            <button type="button" className="tool" onClick={clearRows}>
              Borrar medidas
            </button>
            <button type="button" className="tool" onClick={deletePage}>
              Arrancar la página
            </button>
          </div>
        </>
      )}
    </>
  );
}

/** Cuaderno de laboratorio: apunta lo que marcan los instrumentos y busca la ley que siguen. */
export function Notebook() {
  const open = useNotebook((state) => state.open);
  const page = useNotebook(pageOf);
  const active = useSessionStore((state) => state.active);
  const exploring = useSessionStore(isExploring);
  const keyOf = useKeyNames();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event) || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!useSessionStore.getState().active) return;
      if (isKey(event, 'notebook')) toggleNotebook();
      else if (isKey(event, 'note')) askToNote();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!active || !open || exploring) return null;
  return (
    <aside className="panel notebook" aria-label="Cuaderno">
      <header>
        <h2>Cuaderno</h2>
        <button
          type="button"
          aria-label="Cerrar"
          title={`Cerrar (${keyOf('notebook')})`}
          onClick={toggleNotebook}
        >
          ×
        </button>
      </header>
      {page ? (
        <Sheet key={page.id} page={page} />
      ) : (
        <button type="button" className="tool" onClick={newPage}>
          Página nueva
        </button>
      )}
    </aside>
  );
}
