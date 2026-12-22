import { useEffect } from 'react';
import { isTyping } from '@/game/input/isTyping';
import { runKey, useKeyNames } from '@/state/keys';
import { useSessionStore } from '@/state/sessionStore';
import { chooseGravity, GRAVITIES, reset, stop, togglePlay } from '@/state/simulationActions';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { Icon } from './build/icons';

const SHORTCUTS = { play: togglePlay, stop, reset };

const formatTime = (seconds: number) =>
  `${seconds.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

/** Controles de la simulación. A pie, sin cursor, solo informa y se maneja con el teclado. */
export function SimulationBar() {
  const { phase, elapsed } = useSimulationStore();
  const building = useSessionStore((state) => state.mode === 'build');
  const gravity = useWorldStore((state) => -state.world.simulation.gravity[1]);
  const keyOf = useKeyNames();
  const running = phase === 'running';
  const stopped = phase === 'stopped';

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event) || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      runKey(event, SHORTCUTS);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!building) {
    return (
      <p className="panel simulation simulation--hint">
        <kbd>{keyOf('play')}</kbd> {running ? 'Pausar' : stopped ? 'Iniciar' : 'Continuar'}
        {!stopped && (
          <>
            <kbd>{keyOf('stop')}</kbd> Detener <kbd>{keyOf('reset')}</kbd> Reiniciar
            <output className="simulation__time">{formatTime(elapsed)}</output>
          </>
        )}
      </p>
    );
  }

  return (
    <div className="panel simulation" role="group" aria-label="Simulación">
      <button
        type="button"
        className={`tool ${running ? '' : 'tool--accent'}`}
        title={`${running ? 'Pausar' : 'Iniciar'} (${keyOf('play')})`}
        onClick={togglePlay}
      >
        <Icon name={running ? 'pause' : 'play'} />
        {running ? 'Pausar' : stopped ? 'Iniciar' : 'Continuar'}
      </button>
      <button
        type="button"
        className="tool"
        title={`Detener y volver a construir (${keyOf('stop')})`}
        disabled={stopped}
        onClick={stop}
      >
        <Icon name="stop" />
        Detener
      </button>
      <button
        type="button"
        className="tool"
        title={`Volver al principio (${keyOf('reset')})`}
        disabled={stopped}
        onClick={reset}
      >
        <Icon name="reset" />
        Reiniciar
      </button>
      <output className="simulation__time" aria-label="Tiempo simulado">
        {formatTime(elapsed)}
      </output>
      <select
        aria-label="Gravedad"
        title="Gravedad"
        value={gravity}
        onChange={(event) => {
          chooseGravity(Number(event.target.value));
          event.target.blur();
        }}
      >
        {!GRAVITIES.some(({ value }) => value === gravity) && (
          <option value={gravity}>{gravity.toLocaleString('es')} m/s²</option>
        )}
        {GRAVITIES.map(({ name, value }) => (
          <option key={name} value={value}>
            {value ? `${name}: ${value.toLocaleString('es')} m/s²` : name}
          </option>
        ))}
      </select>
    </div>
  );
}
