import { useEffect } from 'react';
import { enterBuild, isExploring, useSessionStore } from '@/state/sessionStore';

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
          <p className="explore-hint">
            <kbd>Tab</kbd> Construir
          </p>
        </>
      )}
      {statsVisible && <StatsPanel />}
    </>
  );
}
