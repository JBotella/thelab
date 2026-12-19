import { useState } from 'react';

interface NumberFieldProps {
  label: string;
  value: number;
  unit: string;
  onCommit: (value: number) => void;
}

const format = (value: number) => String(Number(value.toFixed(3)));

/** Campo numérico que aplica el valor al salir o pulsar Intro, no con cada tecla. */
export function NumberField({ label, value, unit, onCommit }: NumberFieldProps) {
  /** Texto a medio escribir; null cuando no se está editando. */
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    // Se admite la coma decimal.
    const parsed = Number(draft.trim().replace(',', '.'));
    if (draft.trim() && Number.isFinite(parsed) && format(parsed) !== format(value)) {
      onCommit(parsed);
    }
  };

  return (
    <label className="field">
      <span>{label}</span>
      <input
        inputMode="decimal"
        value={draft ?? format(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') setDraft(null);
        }}
      />
      <span className="field__unit">{unit}</span>
    </label>
  );
}
