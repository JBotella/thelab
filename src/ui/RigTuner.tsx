import { useEffect } from 'react';
import type { RigSetting } from '@/game/runtime/rigs/Rig';
import { closeTuner, useRigs } from '@/state/rigs';
import { useSessionStore } from '@/state/sessionStore';
import { Slider } from './Slider';
import './settings.css';
import './rigTuner.css';

type Knob = Exclude<RigSetting, { kind: 'action' }>;

function Control({ knob }: { knob: Knob }) {
  if (knob.kind === 'range') {
    const { set, label, value, min, max, step, format, hint } = knob;
    return <Slider {...{ label, value, min, max, step, format, hint }} onCommit={set} />;
  }
  const { label, value, options, set, hint } = knob;
  return (
    <label className="settings__field">
      <span className="settings__label">{label}</span>
      <select value={value} onChange={(event) => set(event.target.value)}>
        {!options.includes(value) && <option>{value}</option>}
        {options.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** Los ajustes de la máquina que se tiene delante. A un lado, para ver lo que cambia. */
export function RigTuner() {
  const isOpen = useSessionStore(({ active, tuning }) => active && tuning !== null);
  const tuner = useRigs((state) => state.tuner);
  const title = useRigs((state) => state.reading?.title);
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeTuner();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen]);

  if (!isOpen || !tuner) return null;
  const { settings, press } = tuner;
  return (
    <section className="settings tuner" role="dialog" aria-label="Ajustes de la máquina">
      <header className="settings__header">
        <h2>{title ?? 'Ajustes'}</h2>
        <button type="button" className="settings__close" aria-label="Cerrar" onClick={closeTuner}>
          ×
        </button>
      </header>
      <div className="settings__body">
        <div className="settings__places">
          {settings.map(
            (one) =>
              one.kind === 'action' && (
                <button key={one.command} type="button" onClick={() => press(one.command)}>
                  {one.label}
                </button>
              ),
          )}
        </div>
        {settings.map((one) => one.kind !== 'action' && <Control key={one.label} knob={one} />)}
      </div>
    </section>
  );
}
