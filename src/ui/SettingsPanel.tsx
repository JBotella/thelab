import { useEffect, type ReactNode } from 'react';
import { NORMAL_CONDITIONS, PLACES, RULE_LIMITS, rulesOf } from '@/entities/simulation';
import { setRules } from '@/state/editorActions';
import {
  changeSettings,
  closeSettings,
  resetPreferences,
  useSettingsPanel,
  useSettingsStore,
  type GraphicsQuality,
  type SettingsTab,
  type FlightMode,
} from '@/state/settingsStore';
import { useWorldStore } from '@/state/worldStore';
import { KeySettings } from './KeySettings';
import { LimitSettings } from './LimitSettings';
import { LookSettings } from './LookSettings';
import { PlanetariumSettings } from './PlanetariumSettings';
import { Slider } from './Slider';
import { matches, WeatherSettings } from './WeatherSettings';
import './settings.css';

type Tab = SettingsTab;

const TABS: readonly { tab: Tab; name: string }[] = [
  { tab: 'lab', name: 'Laboratorio' },
  { tab: 'weather', name: 'Clima y luces' },
  { tab: 'planetarium', name: 'Planetario' },
  { tab: 'look', name: 'Tu aspecto' },
  { tab: 'graphics', name: 'Gráficos' },
  { tab: 'sound', name: 'Sonido' },
  { tab: 'game', name: 'Juego' },
  { tab: 'limits', name: 'Límites' },
  { tab: 'keys', name: 'Teclas' },
];

const QUALITIES: readonly { quality: GraphicsQuality; name: string }[] = [
  { quality: 'auto', name: 'Automática: baja la resolución si no va fluido' },
  { quality: 'high', name: 'Alta' },
  { quality: 'medium', name: 'Media' },
  { quality: 'low', name: 'Baja, sin sombras' },
];

/** Pestañas que no tienen valores de entrada, o que los ponen ellas. */
const OWN_RESET: readonly Tab[] = ['lab', 'weather', 'look', 'keys', 'limits'];

const SPEEDS = [0.25, 0.5, 1, 2] as const;

const number = (value: number, digits = 2) =>
  value.toLocaleString('es', { maximumFractionDigits: digits });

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
            aria-pressed={matches(rules, place)}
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
  const { mouseSensitivity, invertY, flightMode, thirdPerson, timeScale, autosave, gearMagnet } =
    useSettingsStore();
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
      <Check
        label="Verte en tercera persona"
        checked={thirdPerson}
        onChange={(value) => changeSettings({ thirdPerson: value })}
      />
      <label className="settings__field">
        <span className="settings__label">Pilotar aviones</span>
        <select
          value={flightMode}
          onChange={(event) => changeSettings({ flightMode: event.target.value as FlightMode })}
        >
          <option value="stick">Ratón como palanca</option>
          <option value="aim">Hacia donde miras</option>
          <option value="keys">Solo con teclas</option>
        </select>
      </label>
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
  weather: WeatherSettings,
  planetarium: PlanetariumSettings,
  look: LookSettings,
  graphics: Graphics,
  sound: Sound,
  game: Game,
  limits: LimitSettings,
  keys: KeySettings,
};

/** Configuración: las reglas del laboratorio abierto y las preferencias del jugador. */
export function SettingsPanel() {
  const { open, tab } = useSettingsPanel();
  const setTab = (next: Tab) => useSettingsPanel.setState({ tab: next });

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
    <div
      // El clima se elige viendo cómo queda: a un lado y sin oscurecer lo demás.
      className={`settings__backdrop ${tab === 'weather' || tab === 'planetarium' ? 'settings__backdrop--side' : ''}`}
      onPointerDown={closeSettings}
    >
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
          {!OWN_RESET.includes(tab) && (
            <button type="button" className="settings__reset" onClick={resetPreferences}>
              Valores de entrada
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
