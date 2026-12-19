import { useRef, useState, type KeyboardEvent } from 'react';
import { stepNumber } from './stepNumber';

interface NumberFieldProps {
  label: string;
  value: number;
  unit: string;
  min?: number;
  max?: number;
  onCommit: (value: number) => void;
}

const ARROWS: Readonly<Record<string, 1 | -1>> = { ArrowUp: 1, ArrowDown: -1 };

const format = (value: number) => String(Number(value.toFixed(3)));

/**
 * Campo numérico que aplica el valor al salir o pulsar Intro, no con cada tecla. Las flechas
 * arriba y abajo cambian la cifra en la que está el cursor, y se aplican al soltarlas.
 */
export function NumberField({ label, value, unit, min, max, onCommit }: NumberFieldProps) {
  /** Texto a medio escribir; null cuando no se está editando. */
  const [draft, setDraft] = useState<string | null>(null);

  /** Con el ratón se respeta la cifra pulsada; con el tabulador se selecciona todo. */
  const clicked = useRef(false);

  const apply = () => {
    if (draft === null) return;
    // Se admite la coma decimal.
    const parsed = Number(draft.trim().replace(',', '.'));
    if (draft.trim() && Number.isFinite(parsed) && format(parsed) !== format(value)) {
      onCommit(parsed);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    if (event.key === 'Enter') input.blur();
    if (event.key === 'Escape') setDraft(null);
    const direction = ARROWS[event.key];
    if (!direction) return;
    event.preventDefault();
    const caret = input.selectionEnd ?? input.value.length;
    const stepped = stepNumber(input.value, caret, direction, { min, max });
    if (!stepped) return;
    // Se escribe ya en el campo para poder resaltar la cifra que cambia.
    input.value = stepped.text;
    input.setSelectionRange(stepped.digit, stepped.digit + 1);
    setDraft(stepped.text);
  };

  return (
    <label className="field">
      <span>{label}</span>
      <input
        inputMode="decimal"
        title="Flechas arriba y abajo: cambian la cifra donde está el cursor"
        value={draft ?? format(value)}
        onPointerDown={() => (clicked.current = true)}
        onPointerUp={() => (clicked.current = false)}
        onFocus={(event) => !clicked.current && event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          apply();
          setDraft(null);
        }}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => event.key in ARROWS && apply()}
      />
      <span className="field__unit">{unit}</span>
    </label>
  );
}
