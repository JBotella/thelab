import { useSessionStore } from '@/state/sessionStore';

const CONTROLS = [
  { keys: ['W', 'A', 'S', 'D'], action: 'Moverse' },
  { keys: ['Ratón'], action: 'Mirar' },
  { keys: ['Espacio'], action: 'Saltar' },
  { keys: ['Mayús'], action: 'Correr' },
  { keys: ['F3'], action: 'Rendimiento' },
  { keys: ['Esc'], action: 'Pausar' },
] as const;

export function StartScreen({ onStart }: { onStart: () => void }) {
  const ready = useSessionStore((state) => state.ready);
  const pointerLockFailed = useSessionStore((state) => state.pointerLockFailed);

  return (
    <main className="start">
      <div className="start__content">
        <h1 className="start__title">THE LAB</h1>
        <p className="start__motto">Construye, experimenta y descubre.</p>
        <button className="start__button" type="button" disabled={!ready} onClick={onStart}>
          {ready ? 'Entrar al laboratorio' : 'Cargando laboratorio…'}
        </button>
        {pointerLockFailed && (
          <p className="start__notice" role="alert">
            El navegador no ha permitido capturar el ratón. Espera un segundo y vuelve a intentarlo.
          </p>
        )}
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
