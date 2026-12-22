import { useState } from 'react';

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  /** Se llama al soltar, no con cada paso: un cambio en el laboratorio se puede deshacer. */
  onCommit: (value: number) => void;
  hint?: string;
}

/** Mando deslizante con su valor a la vista. */
export function Slider({ label, value, min, max, step, format, onCommit, hint }: SliderProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <label className="settings__field">
      <span className="settings__label">
        {label}
        <output>{format(shown)}</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={shown}
        onChange={(event) => setDraft(Number(event.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      {hint && <small>{hint}</small>}
    </label>
  );
}
