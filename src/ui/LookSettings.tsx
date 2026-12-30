import { lazy, Suspense } from 'react';
import {
  DEFAULT_LOOK,
  lookOf,
  PALETTES,
  PIECES,
  SLOTS,
  wear,
  type BodyKind,
  type Look,
  type Slot,
  type Tint,
} from '@/entities/appearance';
import { changeSettings, useSettingsStore } from '@/state/settingsStore';
import './look.css';

const FigurePreview = lazy(() => import('@/game/view/figure/FigurePreview'));

const BODIES: readonly { body: BodyKind; name: string }[] = [
  { body: 'hombre', name: 'Hombre' },
  { body: 'mujer', name: 'Mujer' },
];
const SLOT_NAMES: Readonly<Record<Slot, string>> = {
  head: 'Cabeza',
  top: 'Arriba',
  legs: 'Pantalón o falda',
  feet: 'Calzado',
};

function Colors({
  tint,
  name,
  palette,
  look,
}: {
  tint: Tint;
  name: string;
  palette: readonly string[];
  look: Look;
}) {
  const { [tint]: chosen, ...others } = look.colors;
  const paint = (color: string) =>
    changeSettings({ look: { ...look, colors: { ...look.colors, [tint]: color } } });
  return (
    <div className="look__colors" role="group" aria-label={name}>
      <button
        type="button"
        className="look__own"
        aria-pressed={!chosen}
        title="El color con el que viene"
        onClick={() => changeSettings({ look: { ...look, colors: others } })}
      >
        Suyo
      </button>
      {palette.map((color, i) => (
        <button
          key={color}
          type="button"
          aria-label={`${name} ${i + 1}`}
          aria-pressed={chosen === color}
          style={{ background: color }}
          onClick={() => paint(color)}
        />
      ))}
      <input
        type="color"
        aria-label={`${name}, otro`}
        title="Otro color"
        value={chosen ?? '#808080'}
        onChange={(event) => paint(event.target.value)}
      />
    </div>
  );
}

/** Cómo se ve quien juega. */
export function LookSettings() {
  const look = lookOf(useSettingsStore((state) => state.look));
  const change = (next: Look) => changeSettings({ look: next });
  return (
    <>
      <p className="settings__note">
        Así te ves en tercera persona. Vale para todos tus laboratorios en este equipo.
      </p>
      <Suspense fallback={<div className="look__preview" />}>
        <FigurePreview />
      </Suspense>
      <div className="settings__places" role="group" aria-label="Cuerpo">
        {BODIES.map(({ body, name }) => (
          <button
            key={body}
            type="button"
            aria-pressed={look.body === body}
            onClick={() => change(lookOf({ ...look, body }))}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="settings__field">
        <span className="settings__label">Piel</span>
        <Colors tint="skin" name="Color de piel" palette={PALETTES.skin} look={look} />
      </div>
      {SLOTS.map((slot) => (
        <div key={slot} className="settings__field">
          <label className="settings__label" htmlFor={`look-${slot}`}>
            {SLOT_NAMES[slot]}
          </label>
          <select
            id={`look-${slot}`}
            value={look.pieces[slot]}
            onChange={(event) => change(wear(look, slot, event.target.value))}
          >
            {Object.entries(PIECES[look.body][slot]).map(([piece, name]) => (
              <option key={piece} value={piece}>
                {name}
              </option>
            ))}
          </select>
          {slot === 'head' ? (
            <Colors tint="hair" name="Color de pelo" palette={PALETTES.hair} look={look} />
          ) : (
            <Colors
              tint={slot}
              name={`Color: ${SLOT_NAMES[slot].toLowerCase()}`}
              palette={PALETTES.cloth}
              look={look}
            />
          )}
        </div>
      ))}
      <label className="settings__check">
        <input
          type="checkbox"
          checked={look.glasses}
          onChange={(event) => change({ ...look, glasses: event.target.checked })}
        />
        Gafas
      </label>
      <button type="button" className="settings__reset" onClick={() => change(DEFAULT_LOOK)}>
        Aspecto de entrada
      </button>
    </>
  );
}
