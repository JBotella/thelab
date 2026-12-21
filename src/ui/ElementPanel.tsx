import { useEffect } from 'react';
import { isExploring, readElement, useSessionStore } from '@/state/sessionStore';
import {
  CATEGORY_COLORS,
  CATEGORY_NAMES,
  elementOf,
  neutronsOf,
  STATE_NAMES,
  type ChemicalElement,
} from '@/systems/chemistry/elements';
import './elements.css';

const number = (value: number) => value.toLocaleString('es', { maximumFractionDigits: 4 });

const UNKNOWN = 'Desconocido';

/** Los gases, en g/L: en g/cm³ serían una ristra de ceros. */
function densityOf({ density, state }: ChemicalElement): string {
  if (density === null) return UNKNOWN;
  if (state === 'gas') return number(Number((density * 1000).toPrecision(4))) + ' g/L (a 0 °C)';
  return number(density) + ' g/cm³';
}

function meltingOf({ melting, sublimes, number: z }: ChemicalElement): string {
  if (sublimes) return 'No se funde: se sublima';
  // El helio solo se solidifica apretándolo.
  if (melting === null) return z === 2 ? 'No se solidifica a presión normal' : UNKNOWN;
  return number(melting) + ' °C';
}

function rows(element: ChemicalElement): [string, string][] {
  const { mass, isotope, period, group, block, state, electronegativity } = element;
  const nature = element.synthetic
    ? 'Sintético y radiactivo'
    : element.radioactive
      ? 'Radiactivo'
      : 'Estable';
  return [
    ['Masa atómica', `${number(mass)} u${isotope ? ' (isótopo más estable)' : ''}`],
    ['Protones · electrones', `${element.number} · ${element.number}`],
    ['Neutrones', `${neutronsOf(element)}${isotope ? '' : ' (isótopo más común)'}`],
    ['Periodo · grupo', `${period} · ${group ?? (period === 6 ? 'lantánidos' : 'actínidos')}`],
    ['Bloque', block],
    ['Configuración', element.configuration],
    ['A 20 °C', state ? STATE_NAMES[state] : UNKNOWN],
    ['Densidad', densityOf(element)],
    ['Fusión', meltingOf(element)],
    [
      element.sublimes ? 'Sublimación' : 'Ebullición',
      element.boiling === null ? UNKNOWN : number(element.boiling) + ' °C',
    ],
    ['Electronegatividad', electronegativity === null ? '—' : number(electronegativity)],
    ['Núcleo', nature],
    [
      'Descubierto',
      element.discovered === null ? 'Desde la Antigüedad' : String(element.discovered),
    ],
  ];
}

/** Ficha de un elemento de la tabla periódica de la pared. */
export function ElementPanel() {
  const reading = useSessionStore((state) => (state.active ? state.element : null));
  const exploring = useSessionStore(isExploring);
  const element = elementOf(reading ?? 0);

  useEffect(() => {
    if (!element || exploring) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') readElement(null);
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (step) readElement(elementOf(element.number + step)?.number ?? element.number);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [element, exploring]);

  if (!element) return null;
  const color = CATEGORY_COLORS[element.category];
  return (
    <aside className="panel element" aria-label={`Elemento: ${element.name}`}>
      <header className="element__header">
        <div className="element__tile" style={{ background: color }}>
          <span className="element__number">{element.number}</span>
          <strong>{element.symbol}</strong>
        </div>
        <div className="element__title">
          <h2>{element.name}</h2>
          <p style={{ color }}>{CATEGORY_NAMES[element.category]}</p>
        </div>
      </header>
      <p>{element.description}</p>
      <dl className="element__data">
        {rows(element).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {exploring ? (
        <p className="element__hint">
          Mira otra casilla para cambiar de elemento. <kbd>E</kbd> cierra la ficha.
        </p>
      ) : (
        <footer className="element__actions">
          <button
            type="button"
            className="tool"
            disabled={element.number === 1}
            onClick={() => readElement(element.number - 1)}
          >
            ← Anterior
          </button>
          <button
            type="button"
            className="tool"
            disabled={element.number === 118}
            onClick={() => readElement(element.number + 1)}
          >
            Siguiente →
          </button>
          <button type="button" className="tool" onClick={() => readElement(null)}>
            Cerrar
          </button>
        </footer>
      )}
    </aside>
  );
}
