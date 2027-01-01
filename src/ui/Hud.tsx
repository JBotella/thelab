import { useEffect } from 'react';
import {
  DOOR,
  GATE,
  enterBuild,
  isExploring,
  returnToLab,
  useSessionStore,
} from '@/state/sessionStore';
import { isTyping } from '@/game/input/isTyping';
import { isKey, useKeyNames } from '@/state/keys';
import { closeSettings, useSettingsPanel, useSettingsStore } from '@/state/settingsStore';
import { showControls } from '@/state/weatherActions';
import { useReplay } from '@/state/replay';
import { requestCapture } from '@/state/captureActions';
import { Dashboard } from './Dashboard';
import { HeatedLabel } from './HeatedLabel';
import { DronePanel } from './DronePanel';
import { RingsPanel } from './RingsPanel';
import { PlaceClock } from './PlaceClock';
import { StickPanel } from './StickPanel';
import { NavPanel } from './NavPanel';
import { CrashPanel } from './CrashPanel';
import { CatapultPanel } from './CatapultPanel';
import { CloudPanel } from './CloudPanel';
import { CannonsPanel } from './CannonsPanel';
import { TeslaPanel } from './TeslaPanel';
import { SightVeil } from './SightVeil';
import { RigPanel } from './RigPanel';
import { RigTuner } from './RigTuner';
import { PressPanel } from './PressPanel';
import { TowerPanel } from './TowerPanel';
import { TunnelPanel } from './TunnelPanel';
import { ReplayPanel } from './ReplayPanel';
import { SledPanel } from './SledPanel';
import { HandMeter } from './HandMeter';
import { NotebookNote } from './Notebook';
import { JamPanel } from './JamPanel';
import { LessonPanel } from './lessons/LessonPanel';
import { useWorldStore } from '@/state/worldStore';
import { SUBSTANCES } from '@/entities/substances';
import type { PartParams } from '@/entities/types';
import { extinguisherOf } from '@/systems/thermal/extinguisher';
import { isTorch } from '@/systems/thermal/furnace';
import { GUN_RACK } from '@/game/level/basement';
import { HandGunPanel } from './HandGunPanel';
import { getPart, repairLabel } from '@/entities/registry';
import { isTub } from '@/state/tub';
import { isSwitch, swapOf } from '@/state/editorActions';
import { controlOf } from '@/systems/electricity/terminals';
import { switchVerb } from './switchVerb';
import { formatGrams } from '@/state/dose';
import { canRun, mechanismOf, runVerb } from '@/systems/mechanics/mechanisms';

const extinguisherName = (params: PartParams) =>
  extinguisherOf({ type: 'chemistry.extinguisher', params })?.agent === 'water'
    ? 'extintor de agua'
    : 'extintor de CO₂';

function StatsPanel() {
  const stats = useSessionStore((state) => state.stats);
  if (!stats) return null;
  return (
    <dl className="stats">
      <dt>FPS</dt>
      <dd>{stats.fps}</dd>
      <dt>Draw calls</dt>
      <dd>{stats.drawCalls}</dd>
      <dt>Triángulos</dt>
      <dd>{stats.triangles.toLocaleString('es')}</dd>
      <dt>Posición (m)</dt>
      <dd>{stats.position.map((value) => value.toFixed(2)).join(' / ')}</dd>
    </dl>
  );
}

/** Aparece al mirar de cerca algo que se puede accionar. */
function UsePrompt() {
  const {
    aimed,
    aimedBroken,
    aimedSpin,
    doorOpen,
    gateOpen,
    aimedElement,
    element,
    stationAction,
    aimedInfo,
    aimedEmpty,
    aimedVessel,
    held,
    gripped,
    aimedLoose,
    aimedCast,
    poursMetal,
    jar,
    dose,
    meter,
    torch,
    extinguisher,
    gun,
  } = useSessionStore();
  const keyOf = useKeyNames();
  const mechanism = useWorldStore(
    (state) => typeof aimed === 'string' && mechanismOf(aimed, state.world),
  );
  const piece = useWorldStore((state) =>
    typeof aimed === 'string' ? state.world.entities[aimed] : undefined,
  );
  const value = useWorldStore((state) => (piece ? controlOf(state.world, piece) : 0));
  const control = piece && getPart(piece.type).control;
  const powder = jar === null ? null : SUBSTANCES[jar]!.name.toLowerCase();
  const swap = piece ? swapOf(piece) : null;
  const regulates = control && !isSwitch(control) && !held && !powder;
  let action: string | null = null;
  if (gripped && poursMetal) action = 'Verter el metal';
  else if (gripped) action = `Soltar «${gripped}» donde miras`;
  else if (piece && aimedLoose) action = aimedCast ? 'Sacar del molde' : 'Coger con las pinzas';
  else if (piece && aimedVessel && powder)
    action = `Echar ${dose === null ? 'una cucharada' : formatGrams(dose)} de ${powder}`;
  else if (powder) action = `Dejar el frasco de ${powder}`;
  else if (piece && aimedVessel) action = held ? 'Mantener para verter' : 'Coger para verter';
  else if (held) action = `Dejar ${held} en su sitio`;
  else if (piece && isTub(piece) && !aimedBroken) action = 'Usar la cuba: líquido, sólido y gramos';
  else if (!aimed && torch) action = 'Dejar el soplete en su sitio';
  else if (!aimed && extinguisher)
    action = `Dejar el ${extinguisherName(extinguisher)} en su sitio`;
  else if (!aimed && meter) action = 'Dejar el termómetro';
  else if (!aimed && stationAction)
    // En su soporte se coge y se deja.
    action = gun && stationAction === GUN_RACK ? 'Dejar el cañón de mano' : stationAction;
  else if (!aimed && aimedElement !== null)
    action = element === null ? 'Leer la ficha' : 'Cerrar la ficha';
  else if (aimed === DOOR) action = doorOpen ? 'Cerrar la persiana' : 'Abrir la persiana';
  else if (aimed === GATE) action = gateOpen ? 'Cerrar la puerta' : 'Abrir la puerta';
  else if (piece && getPart(piece.type).meter)
    action = meter ? 'Dejar el termómetro' : 'Coger uno igual para medir a mano';
  else if (piece && extinguisherOf(piece))
    action = extinguisher
      ? `Dejar el ${extinguisherName(extinguisher)}`
      : `Coger un ${extinguisherName(piece.params)}`;
  else if (piece && aimedBroken) action = repairLabel(piece.type);
  else if (piece && aimedEmpty) action = getPart(piece.type).engine ? 'Repostar' : 'Llenar';
  else if (piece && getPart(piece.type).vehicle) action = 'Subir y conducir';
  else if (piece && getPart(piece.type).remote) action = 'Pilotar el dron más cercano';
  else if (mechanism && mechanism.entities.some(({ type }) => getPart(type).autopilot))
    action = 'Pilotar';
  else if (control?.momentary)
    action =
      piece && getPart(piece.type).category === 'ballistics' ? control.label : 'Mantener pulsado';
  else if (control && isSwitch(control)) action = switchVerb(control, value === control.max);
  else if (mechanism && (mechanism.live || canRun(mechanism))) action = runVerb(mechanism);
  const isBusy = Boolean(gripped || held || powder);
  const clicks = held
    ? 'mantener para derramar donde miras'
    : torch && !isBusy
      ? 'mantener para dar llama'
      : extinguisher && !isBusy
        ? 'mantener para apagar'
        : piece && isTorch(piece) && !isBusy
          ? 'cogerlo'
          : piece?.type === 'ballistics.gun' && !gun && !isBusy
            ? 'llevarte uno igual'
            : null;
  if (!action && !swap && !regulates && !aimedSpin && !aimedInfo && !clicks) return null;
  return (
    <p className="use-prompt">
      {action && (
        <>
          <kbd>{keyOf('use')}</kbd> {action}
        </>
      )}{' '}
      {clicks && (
        <>
          <kbd>Clic</kbd> {clicks}{' '}
        </>
      )}
      {powder && (
        <>
          <kbd>Rueda</kbd> cantidad{' '}
        </>
      )}
      {swap && !gun && (
        <>
          <kbd>{keyOf('swap')}</kbd> {swap.label.toLowerCase()}: {swap.options[swap.now]}{' '}
        </>
      )}
      {regulates && (
        <>
          <kbd>{piece && getPart(piece.type).orrery ? 'Mayús + Rueda' : 'Rueda'}</kbd> {value}{' '}
          {control.unit}
        </>
      )}
      {aimedSpin && <strong> {aimedSpin}</strong>}
      {aimedInfo && <strong> {aimedInfo}</strong>}
    </p>
  );
}

/** Cuánto se ha acercado la vista, sobre el punto de mira. */
function ZoomLevel() {
  const zoom = useSessionStore((state) => state.zoom);
  if (zoom === 1) return null;
  return (
    <p className="zoom-level">
      {zoom.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×
    </p>
  );
}

const NOTICE_MS = 5000;

function Notice() {
  const notice = useSessionStore((state) => (state.active ? state.notice : null));
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => useSessionStore.setState({ notice: null }), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!notice) return null;
  return (
    <p className="notice" role="status">
      {notice}
    </p>
  );
}

/** Con el mando de un dron, esa tecla es otra cosa. */
const canMap = () => {
  const state = useSessionStore.getState();
  return isExploring(state) && state.drone === null;
};

export function Hud() {
  const exploring = useSessionStore(isExploring);
  const replaying = useReplay((state) => state.shown !== null);
  const keyOf = useKeyNames();
  const statsVisible = useSessionStore((state) => state.statsVisible);
  const chasing = useSessionStore((state) => state.chasing !== null);
  const third = useSettingsStore((state) => state.thirdPerson);
  const riding = useSessionStore((state) => state.dash !== null);
  const piloting = useSessionStore((state) => state.drone !== null || state.chasing !== null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Una letra se escribe; una tecla de función, no.
      if (isTyping(event) && !/^F\d/.test(event.code)) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isKey(event, 'stats')) {
        useSessionStore.setState((state) => ({ statsVisible: !state.statsVisible }));
      } else if (isKey(event, 'capture')) {
        if (!event.repeat) requestCapture();
      } else if (isKey(event, 'map') && canMap()) {
        if (!event.repeat) useSessionStore.setState((state) => ({ mapOpen: !state.mapOpen }));
      } else if (isKey(event, 'home')) {
        if (!event.repeat) returnToLab();
      } else if (isKey(event, 'weather')) {
        const { open, tab } = useSettingsPanel.getState();
        if (open && tab === 'weather') closeSettings();
        else if (useSessionStore.getState().active) showControls('weather');
      } else if (isKey(event, 'mode') && isExploring(useSessionStore.getState())) {
        enterBuild();
      } else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      {exploring && replaying && <ReplayPanel />}
      {exploring && !replaying && (
        <>
          {!piloting && !(third && riding) && <div className="crosshair" aria-hidden="true" />}
          <PlaceClock />
          <ZoomLevel />
          <HeatedLabel />
          {!chasing && <UsePrompt />}
          <Dashboard />
          <StickPanel />
          <NavPanel />
          <DronePanel />
          <RingsPanel />
          <SledPanel />
          <CrashPanel />
          <TunnelPanel />
          <CatapultPanel />
          <TowerPanel />
          <PressPanel />
          <HandGunPanel />
          <SightVeil />
          <RigPanel />
          <RigTuner />
          <TeslaPanel />
          <CannonsPanel />
          <CloudPanel />
          <div className="side side--exploring">
            <HandMeter />
            <NotebookNote />
            <LessonPanel />
            <JamPanel />
          </div>
          <p className="explore-hint">
            <kbd>{keyOf('mode')}</kbd> Construir <kbd>{keyOf('guide')}</kbd> Ficha{' '}
            <kbd>{keyOf('notebook')}</kbd> Cuaderno <kbd>{keyOf('calculator')}</kbd> Calcular{' '}
            <kbd>{keyOf('home')}</kbd> Volver <kbd>{keyOf('chase')}</kbd>{' '}
            {third ? 'Primera persona' : 'Tercera persona'} <kbd>{keyOf('map')}</kbd> Mapa{' '}
            <kbd>{keyOf('replay')}</kbd> Repetir <kbd>Rueda</kbd> {third ? 'Distancia' : 'Zoom'}
          </p>
        </>
      )}
      <Notice />
      {statsVisible && <StatsPanel />}
    </>
  );
}
