import { useMemo } from 'react';
import { countUndersized, resizeBenches } from '@/state/benchActions';
import {
  redo,
  setTool,
  toggleGearMagnet,
  toggleSnapping,
  toggleSpace,
  undo,
} from '@/state/editorActions';
import { ANGLE_STEPS, GRID_STEPS, useEditorStore, type Tool } from '@/state/editorStore';
import { useKeyNames } from '@/state/keys';
import { enterExplore, returnToLab, toggleCalculator } from '@/state/sessionStore';
import { openSettings, useSettingsStore } from '@/state/settingsStore';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { showControls } from '@/state/weatherActions';
import { Icon } from './icons';

const TOOLS: readonly { tool: Tool; label: string }[] = [
  { tool: 'select', label: 'Seleccionar' },
  { tool: 'move', label: 'Mover' },
  { tool: 'rotate', label: 'Rotar' },
  { tool: 'scale', label: 'Escalar' },
  { tool: 'link', label: 'Unir' },
];

export function Toolbar() {
  const { tool, placing, snapping, gridStep, angleStep, space } = useEditorStore();
  const keyOf = useKeyNames();
  const gearMagnet = useSettingsStore((state) => state.gearMagnet);
  const stopped = useSimulationStore((state) => state.phase === 'stopped');
  const entities = useWorldStore((state) => state.world.entities);
  const undersized = useMemo(() => countUndersized({ entities }), [entities]);
  const canUndo = useWorldStore((state) => state.past.length > 0);
  const canRedo = useWorldStore((state) => state.future.length > 0);

  return (
    <header className="panel toolbar">
      {stopped && (
        <>
          <div className="toolbar__group">
            {TOOLS.map((item) => (
              <button
                key={item.tool}
                type="button"
                className="tool"
                aria-pressed={tool === item.tool && !placing}
                title={`${item.label} (${keyOf(item.tool)})`}
                onClick={() => setTool(item.tool)}
              >
                <Icon name={item.tool} />
                <span className="toolbar__label">{item.label}</span>
              </button>
            ))}
          </div>

          <div className="toolbar__group">
            <button
              type="button"
              className="tool"
              disabled={!canUndo}
              title="Deshacer (Ctrl+Z)"
              onClick={undo}
            >
              <Icon name="undo" />
              <span className="visually-hidden">Deshacer</span>
            </button>
            <button
              type="button"
              className="tool"
              disabled={!canRedo}
              title="Rehacer (Ctrl+Y)"
              onClick={redo}
            >
              <Icon name="redo" />
              <span className="visually-hidden">Rehacer</span>
            </button>
          </div>

          <div className="toolbar__group">
            <button
              type="button"
              className="tool"
              aria-pressed={snapping}
              title={`Ajustar a la cuadrícula (${keyOf('snap')})`}
              onClick={toggleSnapping}
            >
              <Icon name="snap" />
              Ajuste
            </button>
            <select
              aria-label="Paso de la cuadrícula"
              disabled={!snapping}
              value={gridStep}
              onChange={(event) =>
                useEditorStore.setState({ gridStep: Number(event.target.value) })
              }
            >
              {GRID_STEPS.map((step) => (
                <option key={step} value={step}>
                  {step < 1 ? `${step * 100} cm` : `${step} m`}
                </option>
              ))}
            </select>
            <select
              aria-label="Paso de giro"
              disabled={!snapping}
              value={angleStep}
              onChange={(event) =>
                useEditorStore.setState({ angleStep: Number(event.target.value) })
              }
            >
              {ANGLE_STEPS.map((step) => (
                <option key={step} value={step}>
                  {step.toLocaleString('es')}°
                </option>
              ))}
            </select>
            <button
              type="button"
              className="tool"
              aria-pressed={gearMagnet}
              title={
                gearMagnet
                  ? `Imán de engranajes activado: al acercarlos se colocan y adaptan sus dientes solos. Pulsa para desactivarlo (${keyOf('magnet')})`
                  : `Imán de engranajes desactivado: se quedan donde los dejas. Pulsa para activarlo (${keyOf('magnet')})`
              }
              onClick={toggleGearMagnet}
            >
              <Icon name="magnet" />
              Imán
            </button>
            <button
              type="button"
              className="tool"
              title={`Ejes del gizmo (${keyOf('space')})`}
              onClick={toggleSpace}
            >
              Ejes: {space === 'world' ? 'mundo' : 'pieza'}
            </button>
            {undersized > 0 && (
              <button
                type="button"
                className="tool"
                title={`En las mesas quedan piezas de laboratorio a escala 1:5 (${undersized}). Las pone a su tamaño real donde están; se puede deshacer.`}
                onClick={resizeBenches}
              >
                <Icon name="scale" />
                Tamaño real ({undersized})
              </button>
            )}
          </div>
        </>
      )}
      <div className="toolbar__group toolbar__group--end">
        <button
          type="button"
          className="tool"
          title={`Volver al laboratorio, a la entrada de la nave (${keyOf('home')})`}
          onClick={returnToLab}
        >
          <Icon name="home" />
          <span className="visually-hidden">Volver al laboratorio</span>
        </button>
        <button
          type="button"
          className="tool"
          title={`Clima y luces (${keyOf('weather')})`}
          onClick={() => showControls('weather')}
        >
          <Icon name="weather" />
          <span className="visually-hidden">Clima y luces</span>
        </button>
        <button
          type="button"
          className="tool"
          title={`Calculadora y conversor de unidades (${keyOf('calculator')})`}
          onClick={toggleCalculator}
        >
          <Icon name="calculator" />
          <span className="visually-hidden">Calculadora</span>
        </button>
        <button type="button" className="tool" title="Configuración" onClick={openSettings}>
          <Icon name="settings" />
        </button>
        <button
          type="button"
          className="tool tool--accent"
          title={`Explorar a pie (${keyOf('mode')})`}
          onClick={enterExplore}
        >
          Explorar
        </button>
      </div>
    </header>
  );
}
