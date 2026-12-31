import { lazy, Suspense } from 'react';
import { isDesktop } from './desktopSession';
import { useSessionStore } from '@/state/sessionStore';
import { useTelescope } from '@/state/telescopeStore';
import { BuildScreen } from '@/ui/build/BuildScreen';
import { Calculator } from '@/ui/calculator/Calculator';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import { ElementPanel } from '@/ui/ElementPanel';
import { GuidePanel } from '@/ui/GuidePanel';
import { Hud } from '@/ui/Hud';
import { Notebook } from '@/ui/Notebook';
import { SimulationBar } from '@/ui/SimulationBar';
import { SettingsPanel } from '@/ui/SettingsPanel';
import { SoundEffects } from '@/ui/SoundEffects';
import { StartScreen } from '@/ui/StartScreen';
import { usePointerLock } from '@/ui/usePointerLock';

// Three.js y Rapier pesan varios MB: la portada aparece mientras se descargan.
const GameCanvas = lazy(() => import('@/game/GameCanvas'));
const TelescopeScreen = lazy(() =>
  import('@/ui/telescope/TelescopeScreen').then((file) => ({ default: file.TelescopeScreen })),
);

export function App() {
  const active = useSessionStore((state) => state.active);
  const building = useSessionStore((state) => state.mode === 'build');
  const watching = useTelescope((state) => state.open);
  usePointerLock();

  return (
    <ErrorBoundary desktop={isDesktop}>
      <div className="viewport">
        <Suspense fallback={null}>
          <GameCanvas />
        </Suspense>
      </div>
      {active && building && <BuildScreen />}
      {active && <SimulationBar />}
      <GuidePanel />
      <ElementPanel />
      <Notebook />
      <Calculator />
      <SoundEffects />
      <SettingsPanel />
      <Hud />
      {active && watching && (
        <Suspense fallback={null}>
          <TelescopeScreen />
        </Suspense>
      )}
      {!active && <StartScreen />}
    </ErrorBoundary>
  );
}
