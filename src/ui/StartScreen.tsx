import { useLabStore } from '@/state/labStore';
import { enterBuild, enterExplore, useSessionStore } from '@/state/sessionStore';
import { LabList } from './LabList';

const CONTROLS = [
  { keys: ['W', 'A', 'S', 'D'], action: 'Moverse' },
  { keys: ['Ratón'], action: 'Mirar' },
  { keys: ['Espacio'], action: 'Saltar' },
  { keys: ['Mayús'], action: 'Correr' },
  { keys: ['Tab'], action: 'Construir / explorar' },
  { keys: ['F3'], action: 'Rendimiento' },
  { keys: ['Esc'], action: 'Pausar' },
] as const;

export function StartScreen() {
  const sceneReady = useSessionStore((state) => state.ready);
  const loaded = useLabStore((state) => state.loaded);
  const ready = sceneReady && loaded;
  const pointerLockFailed = useSessionStore((state) => state.pointerLockFailed);

  return (
    <main className="start">
      <div className="start__content">
        <h1 className="start__title">THE LAB</h1>
        <p className="start__motto">Construye, experimenta y descubre.</p>
        <div className="start__actions">
          <button className="start__button" type="button" disabled={!ready} onClick={enterExplore}>
            {ready ? 'Entrar al laboratorio' : 'Cargando laboratorio…'}
          </button>
          {ready && (
            <button
              className="start__button start__button--quiet"
              type="button"
              onClick={enterBuild}
            >
              Construir
            </button>
          )}
        </div>
        {pointerLockFailed && (
          <p className="start__notice" role="alert">
            El navegador no ha permitido capturar el ratón. Espera un segundo y vuelve a intentarlo.
          </p>
        )}
        {loaded && <LabList />}
        <dl className="controls">
          {CONTROLS.map(({ keys, action }) => (
            <div className="controls__row" key={action}>
              <dt>
                {keys.map((key) => (
                  <kbd key={key}>{key}</kbd>
                ))}
              </dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </main>
  );
}
