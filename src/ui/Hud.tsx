import { useEffect } from 'react';
import { DOOR, enterBuild, isExploring, useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { mechanismOf } from '@/systems/mechanics/mechanisms';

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
  const { aimed, doorOpen } = useSessionStore();
  const mechanism = useWorldStore(
    (state) => typeof aimed === 'string' && mechanismOf(aimed, state.world),
  );
  let action: string;
  if (aimed === DOOR) action = doorOpen ? 'Cerrar la persiana' : 'Abrir la persiana';
  else if (mechanism) action = mechanism.live ? 'Parar' : 'Poner en marcha';
  else return null;
  return (
    <p className="use-prompt">
      <kbd>E</kbd> {action}
    </p>
  );
}

const NOTICE_MS = 4000;

function DoorNotice() {
  const blocked = useSessionStore((state) => state.active && state.doorBlocked);
  useEffect(() => {
    if (!blocked) return;
    const timer = setTimeout(() => useSessionStore.setState({ doorBlocked: false }), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [blocked]);
  if (!blocked) return null;
  return (
    <p className="door-notice" role="status">
      Hay algo debajo de la persiana: no puede cerrarse.
    </p>
  );
}

export function Hud() {
  const exploring = useSessionStore(isExploring);
  const statsVisible = useSessionStore((state) => state.statsVisible);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'F3') {
        useSessionStore.setState((state) => ({ statsVisible: !state.statsVisible }));
      } else if (event.code === 'Tab' && isExploring(useSessionStore.getState())) {
        enterBuild();
      } else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      {exploring && (
        <>
          <div className="crosshair" aria-hidden="true" />
          <UsePrompt />
          <p className="explore-hint">
            <kbd>Tab</kbd> Construir
          </p>
        </>
      )}
      <DoorNotice />
      {statsVisible && <StatsPanel />}
    </>
  );
}
