import { lazy, Suspense, useRef } from 'react';
import { useSessionStore } from '@/state/sessionStore';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import { Hud } from '@/ui/Hud';
import { StartScreen } from '@/ui/StartScreen';
import { usePointerLock } from '@/ui/usePointerLock';

// Three.js y Rapier pesan varios MB: la portada aparece mientras se descargan.
const GameCanvas = lazy(() => import('@/game/GameCanvas'));

export function App() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const playing = useSessionStore((state) => state.playing);
  const requestLock = usePointerLock(viewportRef);

  return (
    <ErrorBoundary>
      <div className="viewport" ref={viewportRef}>
        <Suspense fallback={null}>
          <GameCanvas />
        </Suspense>
      </div>
      <Hud />
      {!playing && <StartScreen onStart={requestLock} />}
    </ErrorBoundary>
  );
}
