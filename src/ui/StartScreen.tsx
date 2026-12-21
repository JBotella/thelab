import { useState } from 'react';
import { openLesson, useCurrentLesson } from '@/state/lessonStore';
import { useLabStore } from '@/state/labStore';
import { enterBuild, enterExplore, useSessionStore } from '@/state/sessionStore';
import { LabList } from './LabList';
import { LessonList } from './lessons/LessonList';
import { UnsavedPrompt } from './UnsavedPrompt';
import { openSettings } from '@/state/settingsStore';

const CONTROLS = [
  { keys: ['W', 'A', 'S', 'D'], action: 'Moverse' },
  { keys: ['Ratón'], action: 'Mirar' },
  { keys: ['Espacio'], action: 'Saltar' },
  { keys: ['Mayús'], action: 'Correr' },
  { keys: ['Tab'], action: 'Construir / explorar' },
  { keys: ['F2'], action: 'Hacer una foto' },
  { keys: ['F3'], action: 'Rendimiento' },
  { keys: ['Esc'], action: 'Pausar' },
] as const;

const Controls = () => (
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
);

export function StartScreen() {
  const sceneReady = useSessionStore((state) => state.ready);
  const loaded = useLabStore((state) => state.loaded);
  const error = useLabStore((state) => state.error);
  const ready = sceneReady && loaded;
  const lesson = useCurrentLesson();
  // Mientras no se elija, se enseña lo que corresponde al laboratorio abierto.
  const [chosen, setLearning] = useState<boolean | null>(null);
  const learning = chosen ?? lesson !== undefined;
  const pointerLockFailed = useSessionStore((state) => state.pointerLockFailed);

  return (
    <main className="start">
      <div className="start__content">
        <h1 className="start__title">THE LAB</h1>
        <p className="start__motto">Construye, experimenta y descubre.</p>
        <div className="start__actions">
          <button
            className="start__button"
            type="button"
            disabled={!ready}
            // Las lecciones se hacen construyendo.
            onClick={() => (lesson ? openLesson(lesson) : enterExplore())}
          >
            {!ready
              ? 'Cargando laboratorio…'
              : lesson
                ? 'Seguir la lección'
                : 'Entrar al laboratorio'}
          </button>
          {ready && (
            <button
              className="start__button start__button--quiet"
              type="button"
              onClick={lesson ? enterExplore : enterBuild}
            >
              {lesson ? 'Explorar' : 'Construir'}
            </button>
          )}
          <button
            className="start__button start__button--quiet"
            type="button"
            onClick={openSettings}
          >
            Configuración
          </button>
        </div>
        {pointerLockFailed && (
          <p className="start__notice" role="alert">
            El navegador no ha permitido capturar el ratón. Espera un segundo y vuelve a intentarlo.
          </p>
        )}
        <UnsavedPrompt />
        {error && (
          <p className="start__notice" role="alert">
            {error}
          </p>
        )}
        {ready && (
          <nav className="start__tabs">
            {(['Mis laboratorios', 'Lecciones'] as const).map((name, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={learning === (i === 1)}
                onClick={() => setLearning(i === 1)}
              >
                {name}
              </button>
            ))}
          </nav>
        )}
        {ready && learning ? (
          <LessonList />
        ) : (
          <>
            {loaded && <LabList />}
            <Controls />
          </>
        )}
      </div>
    </main>
  );
}
