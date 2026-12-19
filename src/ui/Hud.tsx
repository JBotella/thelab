import { useEffect } from 'react';
import { useSessionStore } from '@/state/sessionStore';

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
  const playing = useSessionStore((state) => state.playing);
  const statsVisible = useSessionStore((state) => state.statsVisible);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'F3') return;
      event.preventDefault();
      useSessionStore.setState((state) => ({ statsVisible: !state.statsVisible }));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      {playing && <div className="crosshair" aria-hidden="true" />}
      {statsVisible && <StatsPanel />}
    </>
  );
}
