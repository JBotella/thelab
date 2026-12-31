import { useEffect, useMemo, useRef, useState } from 'react';
import {
  attempt,
  clearHistory,
  solve,
  toConverter,
  toggleAngle,
  useCalculator,
} from '@/state/calculatorStore';
import { unitOf } from '@/systems/calculator/evaluate';
import { formatNumber, formatOutcome } from '@/systems/calculator/format';
import { magnitudeOf } from '@/systems/calculator/magnitudes';
import { convert } from '@/systems/calculator/units';

/** Lo que pone cada tecla: lo que se lee y lo que escribe. */
type Key = readonly [label: string, text: string, title?: string];
const SCIENCE: readonly Key[] = [
  ['sen', 'sen('],
  ['cos', 'cos('],
  ['tan', 'tan('],
  ['x²', '²', 'Al cuadrado'],
  ['xʸ', '^', 'Elevado a'],
  ['√', '√('],
  ['sen⁻¹', 'asen(', 'Ángulo que tiene ese seno'],
  ['cos⁻¹', 'acos(', 'Ángulo que tiene ese coseno'],
  ['tan⁻¹', 'atan(', 'Ángulo que tiene esa tangente'],
  ['ln', 'ln(', 'Logaritmo natural'],
  ['log', 'log(', 'Logaritmo en base 10'],
  ['n!', '!', 'Factorial'],
  ['π', 'π'],
  ['e', 'e', 'Número e'],
  ['×10ˣ', '·10^', 'Por diez elevado a'],
  ['|x|', 'abs(', 'Valor sin signo'],
  ['%', '%', 'Tanto por ciento'],
  ['en', ' en ', 'Pasa a otra unidad: 100 km/h en m/s'],
];
const DIGITS: readonly Key[] = [
  ['7', '7'],
  ['8', '8'],
  ['9', '9'],
  ['(', '('],
  [')', ')'],
  ['4', '4'],
  ['5', '5'],
  ['6', '6'],
  ['×', '×'],
  ['÷', '÷'],
  ['1', '1'],
  ['2', '2'],
  ['3', '3'],
  ['+', '+'],
  ['−', '−'],
];
const EXAMPLES = ['100 km/h en m/s', '12 V / 4 Ω'] as const;
/** Otras unidades en las que se enseña un resultado. */
const OTHERS = 4;

export function Sums() {
  const { draft, mode, history } = useCalculator();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [error, setError] = useState<string | null>(null);
  /** Las flechas recorren lo ya escrito. */
  const [recalled, setRecalled] = useState<number | null>(null);
  const preview = useMemo(
    () => (draft.trim() ? attempt(draft, { mode, history }).outcome : null),
    [draft, mode, history],
  );
  const last = history.at(-1);
  const others = useMemo(() => {
    const { quantity } = last ?? {};
    const found = quantity && magnitudeOf(quantity.dims);
    if (!found) return null;
    const near = found.units
      .map(([symbol]) => ({ symbol, value: convert(quantity, unitOf(symbol)) }))
      // Las que se leen mejor: ni con muchos ceros ni con muchas cifras.
      .sort((a, b) => oddness(a.value) - oddness(b.value));
    return { name: found.name, units: near.slice(0, OTHERS) };
  }, [last]);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [history]);

  const write = (next: string) => {
    useCalculator.setState({ draft: next });
    setError(null);
  };
  /** Donde está el cursor, y sin perderlo. */
  const type = (text: string) => {
    const field = input.current!;
    const [from, to] = [field.selectionStart ?? draft.length, field.selectionEnd ?? draft.length];
    // Con la casilla vacía, una operación sigue con el resultado anterior.
    const isGoingOn = draft === '' && last && /^[×÷+−^²!%]|^ en /.test(text);
    const added = isGoingOn ? `ans${text}` : text;
    write(draft.slice(0, from) + added + draft.slice(to));
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(from + added.length, from + added.length);
    });
  };
  const erase = () => {
    const field = input.current!;
    const [from, to] = [field.selectionStart ?? draft.length, field.selectionEnd ?? draft.length];
    const start = from === to ? Math.max(0, from - 1) : from;
    write(draft.slice(0, start) + draft.slice(to));
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(start, start);
    });
  };
  const equals = () => {
    setError(solve());
    setRecalled(null);
    input.current?.focus();
  };
  const recall = (step: 1 | -1) => {
    const next = (recalled ?? history.length) + step;
    if (next < 0 || next > history.length) return;
    setRecalled(next);
    write(history[next]?.source ?? '');
  };
  const keyOf = ([label, text, title]: Key) => (
    <button key={label} type="button" title={title} onClick={() => type(text)}>
      {label}
    </button>
  );

  return (
    <div
      className="calculator__body"
      // Pulsar una tecla no se lleva el cursor de la casilla.
      onMouseDown={(event) => {
        if ((event.target as HTMLElement).closest('button')) event.preventDefault();
      }}
    >
      {history.length === 0 ? (
        <p className="calculator__hint">
          Entiende unidades: <kbd>{EXAMPLES[0]}</kbd>, <kbd>{EXAMPLES[1]}</kbd>. Si algo no casa, lo
          dice.
        </p>
      ) : (
        <ol ref={list} className="calculator__history" aria-label="Cuentas hechas">
          {history.map((entry, i) => (
            <li key={i}>
              <button type="button" title="Volver a escribirla" onClick={() => write(entry.source)}>
                {entry.source}
              </button>
              <button
                type="button"
                title="Usar este resultado"
                onClick={() => type(plain(entry.shown))}
              >
                {entry.shown}
              </button>
            </li>
          ))}
        </ol>
      )}
      {others && last && (
        <p className="calculator__others">
          <button type="button" title="Verlo en el conversor" onClick={() => toConverter(last)}>
            {others.name}
          </button>
          {others.units.map(({ symbol, value }) => (
            <span key={symbol}>
              {formatNumber(value, 5)} {symbol}
            </span>
          ))}
        </p>
      )}
      <input
        ref={input}
        className="calculator__input"
        aria-label="Cuenta"
        placeholder={last ? 'ans es el último resultado' : 'Escribe una cuenta'}
        autoComplete="off"
        spellCheck={false}
        value={draft}
        onChange={({ target }) => write(target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || (event.key === '=' && !event.ctrlKey)) equals();
          else if (event.key === 'ArrowUp') recall(-1);
          else if (event.key === 'ArrowDown') recall(1);
          else return;
          event.preventDefault();
        }}
      />
      <output className={error ? 'calculator__error' : 'calculator__preview'}>
        {error ?? (preview ? `= ${formatOutcome(preview, mode)}` : '\u00a0')}
      </output>
      <div className="calculator__science">{SCIENCE.map(keyOf)}</div>
      <div className="calculator__digits">
        {DIGITS.map(keyOf)}
        {keyOf(['0', '0'])}
        {keyOf([',', ','])}
        {keyOf(['ans', 'ans', 'El último resultado'])}
        <button type="button" title="Borrar una letra" onClick={erase}>
          ⌫
        </button>
        <button type="button" className="calculator__equals" title="Intro" onClick={equals}>
          =
        </button>
      </div>
      <div className="calculator__foot">
        <button
          type="button"
          title="En qué se miden los ángulos sin unidad"
          onClick={() => {
            toggleAngle();
            setError(null);
          }}
        >
          Ángulos en {mode === 'deg' ? 'grados' : 'radianes'}
        </button>
        <button type="button" disabled={!draft && !error} onClick={() => write('')}>
          Borrar
        </button>
        <button type="button" disabled={history.length === 0} onClick={clearHistory}>
          Vaciar la lista
        </button>
      </div>
    </div>
  );
}

/** Lo lejos que queda de un número cómodo, entre 1 y 1000. */
const oddness = (value: number) => {
  const size = Math.log10(Math.abs(value) || 1);
  return size < 0 ? -size : Math.max(0, size - 3);
};
/** Un resultado, como se puede volver a escribir. */
const plain = (shown: string) => shown.replaceAll('\u202f', '');
