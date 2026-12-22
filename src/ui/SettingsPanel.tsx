import { useEffect, useState, type ReactNode } from 'react';
import { NORMAL_CONDITIONS, PLACES, RULE_LIMITS, rulesOf } from '@/entities/simulation';
import { setRules } from '@/state/editorActions';
import {
  changeSettings,
  closeSettings,
  resetPreferences,
  useSettingsPanel,
  useSettingsStore,
  type GraphicsQuality,
} from '@/state/settingsStore';
import { useWorldStore } from '@/state/worldStore';
import { KeySettings } from './KeySettings';
import './settings.css';

type Tab = 'lab' | 'graphics' | 'sound' | 'game' | 'keys';

const TABS: readonly { tab: Tab; name: string }[] = [
  { tab: 'lab', name: 'Laboratorio' },
  { tab: 'graphics', name: 'Gráficos' },
  { tab: 'sound', name: 'Sonido' },
  { tab: 'game', name: 'Juego' },
  { tab: 'keys', name: 'Teclas' },
];

const QUALITIES: readonly { quality: GraphicsQuality; name: string }[] = [
  { quality: 'auto', name: 'Automática: baja la resolución si no va fluido' },
  { quality: 'high', name: 'Alta' },
  { quality: 'medium', name: 'Media' },
  { quality: 'low', name: 'Baja, sin sombras' },
];

const SPEEDS = [0.25, 0.5, 1, 2] as const;

const number = (value: number, digits = 2) =>
  value.toLocaleString('es', { maximumFractionDigits: digits });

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

function Slider({ label, value, min, max, step, format, onCommit, hint }: SliderProps) {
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

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="settings__check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

function LabRules() {
  const simulation = useWorldStore((state) => state.world.simulation);
  const rules = rulesOf(simulation);
  const gravity = -rules.gravity[1];
  return (
    <>
      <p className="settings__note">Se guardan con este laboratorio y se pueden deshacer.</p>
      <div className="settings__places" role="group" aria-label="Lugar">
        {PLACES.map(({ name, rules: place }) => (
          <button
            key={name}
            type="button"
            aria-pressed={JSON.stringify(rulesOf(place)) === JSON.stringify(rules)}
            onClick={() => setRules(place)}
          >
            {name}
          </button>
        ))}
      </div>
      <Slider
        label="Gravedad"
        value={gravity}
        min={RULE_LIMITS.gravity[0]}
        max={RULE_LIMITS.gravity[1]}
        step={0.01}
        format={(value) => `${number(value)} m/s²`}
        onCommit={(value) => setRules({ gravity: [0, -value, 0] })}
        hint="9,81 en la Tierra. Con 0, nada cae."
      />
      <Slider
        label="Densidad del aire"
        value={rules.air}
        min={RULE_LIMITS.air[0]}
        max={RULE_LIMITS.air[1]}
        step={0.01}
        format={(value) => (value ? `${number(value)} kg/m³` : 'Sin aire')}
        onCommit={(air) => setRules({ air })}
        hint="1,2 al nivel del mar. Frena lo que es ligero y ancho, como una plancha de espuma."
      />
      <Slider
        label="Rozamiento"
        value={rules.friction}
        min={RULE_LIMITS.friction[0]}
        max={RULE_LIMITS.friction[1]}
        step={0.05}
        format={(value) => (value ? `× ${number(value)}` : 'Sin rozamiento')}
        onCommit={(friction) => setRules({ friction })}
        hint="Multiplica el de cada material. Con 0, todo resbala como sobre hielo."
      />
      <Slider
        label="Temperatura"
        value={rules.temperature}
        min={RULE_LIMITS.temperature[0]}
        max={RULE_LIMITS.temperature[1]}
        step={1}
        format={(value) => `${number(value, 0)} °C`}
        onCommit={(temperature) => setRules({ temperature })}
        hint="La de los líquidos al empezar, y hacia la que se enfrían."
      />
      <Slider
        label="Viento"
        value={rules.wind}
        min={RULE_LIMITS.wind[0]}
        max={RULE_LIMITS.wind[1]}
        step={0.5}
        format={(value) => (value ? `${number(value)} m/s` : 'En calma')}
        onCommit={(wind) => setRules({ wind })}
        hint="Sopla desde la persiana hacia el fondo, también dentro. Con 5 es una brisa; con 20, un temporal."
      />
      <Slider
        label="Sol"
        value={rules.sun}
        min={RULE_LIMITS.sun[0]}
        max={RULE_LIMITS.sun[1]}
        step={10}
        format={(value) => (value ? `${number(value, 0)} W/m²` : 'De noche')}
        onCommit={(sun) => setRules({ sun })}
        hint="1000 en un mediodía despejado. Con 0, es de noche."
      />
      <button type="button" className="settings__reset" onClick={() => setRules(NORMAL_CONDITIONS)}>
        Condiciones normales
      </button>
    </>
  );
}

function Graphics() {
  const { quality, fov } = useSettingsStore();
  return (
    <>
      <label className="settings__field">
        <span className="settings__label">Calidad</span>
        <select
          value={quality}
          onChange={(event) => changeSettings({ quality: event.target.value as GraphicsQuality })}
        >
          {QUALITIES.map((option) => (
            <option key={option.quality} value={option.quality}>
              {option.name}
            </option>
          ))}
        </select>
      </label>
      <Slider
        label="Campo de visión"
        value={fov}
        min={50}
        max={100}
        step={1}
        format={(value) => `${value}°`}
        onCommit={(value) => changeSettings({ fov: value })}
      />
    </>
  );
}

function Sound() {
  const { volume, machineVolume, interfaceVolume, muted } = useSettingsStore();
  const percent = (value: number) => `${Math.round(value * 100)} %`;
  return (
    <>
      <Check
        label="Silenciar"
        checked={muted}
        onChange={(value) => changeSettings({ muted: value })}
      />
      <Slider
        label="Volumen general"
        value={volume}
        min={0}
        max={1}
        step={0.05}
        format={percent}
        onCommit={(value) => changeSettings({ volume: value })}
      />
      <Slider
        label="Máquinas"
        value={machineVolume}
        min={0}
        max={1}
        step={0.05}
        format={percent}
        onCommit={(value) => changeSettings({ machineVolume: value })}
        hint="Motores y carros en marcha: más fuerte cuanto más cerca y más deprisa."
      />
      <Slider
        label="Interfaz"
        value={interfaceVolume}
        min={0}
        max={1}
        step={0.05}
        format={percent}
        onCommit={(value) => changeSettings({ interfaceVolume: value })}
        hint="Botones, y colocar, unir, quitar y accionar piezas."
      />
    </>
  );
}

function Game() {
  const { mouseSensitivity, invertY, timeScale, autosave, gearMagnet } = useSettingsStore();
  return (
    <>
      <Slider
        label="Sensibilidad del ratón"
        value={mouseSensitivity}
        min={0.25}
        max={3}
        step={0.05}
        format={(value) => `× ${number(value)}`}
        onCommit={(value) => changeSettings({ mouseSensitivity: value })}
      />
      <Check
        label="Invertir el eje vertical"
        checked={invertY}
        onChange={(value) => changeSettings({ invertY: value })}
      />
      <label className="settings__field">
        <span className="settings__label">Velocidad del tiempo</span>
        <select
          value={timeScale}
          onChange={(event) => changeSettings({ timeScale: Number(event.target.value) })}
        >
          {SPEEDS.map((speed) => (
            <option key={speed} value={speed}>
              {speed === 1
                ? 'Normal'
                : speed < 1
                  ? `Cámara lenta (× ${number(speed)})`
                  : `× ${speed}`}
            </option>
          ))}
        </select>
        <small>
          Todo va más despacio o más deprisa, también tú. Sirve para ver lo que pasa rápido.
        </small>
      </label>
      <Check
        label="Guardar automáticamente"
        checked={autosave}
        onChange={(value) => changeSettings({ autosave: value })}
      />
      <Check
        label="Imán de engranajes"
        checked={gearMagnet}
        onChange={(value) => changeSettings({ gearMagnet: value })}
      />
    </>
  );
}

const CONTENT: Readonly<Record<Tab, () => ReactNode>> = {
  lab: LabRules,
  graphics: Graphics,
  sound: Sound,
  game: Game,
  keys: KeySettings,
};

/** Configuración: las reglas del laboratorio abierto y las preferencias del jugador. */
export function SettingsPanel() {
  const open = useSettingsPanel((state) => state.open);
  const [tab, setTab] = useState<Tab>('lab');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const waiting = event.target instanceof HTMLElement && event.target.dataset.waiting;
      if (event.key === 'Escape' && !waiting) {
        event.stopPropagation();
        closeSettings();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  if (!open) return null;
  const Content = CONTENT[tab];
  return (
    <div className="settings__backdrop" onPointerDown={closeSettings}>
      <section
        className="settings"
        role="dialog"
        aria-modal="true"
        aria-label="Configuración"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <header className="settings__header">
          <h2>Configuración</h2>
          <button
            type="button"
            className="settings__close"
            aria-label="Cerrar"
            onClick={closeSettings}
          >
            ×
          </button>
        </header>
        <nav className="settings__tabs">
          {TABS.map((item) => (
            <button
              key={item.tab}
              type="button"
              aria-pressed={tab === item.tab}
              onClick={() => setTab(item.tab)}
            >
              {item.name}
            </button>
          ))}
        </nav>
        <div className="settings__body">
          <Content />
          {tab !== 'lab' && tab !== 'keys' && (
            <button type="button" className="settings__reset" onClick={resetPreferences}>
              Valores de entrada
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
