import type { ActionId } from '@/core/keys';
import { useKeyNames } from '@/state/keys';
import { useState } from 'react';
import { openLesson, useCurrentLesson } from '@/state/lessonStore';
import { useLabStore } from '@/state/labStore';
import { enterBuild, enterExplore, useSessionStore } from '@/state/sessionStore';
import { LabList } from './LabList';
import { LessonList } from './lessons/LessonList';
import { UnsavedPrompt } from './UnsavedPrompt';
import { openSettings } from '@/state/settingsStore';

const CONTROLS: readonly { keys: readonly ActionId[]; fixed?: string; action: string }[] = [
  { keys: ['forward', 'left', 'back', 'right'], action: 'Moverse' },
  { keys: [], fixed: 'Ratón', action: 'Mirar' },
  { keys: [], fixed: 'Rueda', action: 'Zoom, o girar un regulador' },
  { keys: ['jump'], action: 'Saltar' },
  { keys: ['sprint'], action: 'Correr' },
  { keys: ['use'], action: 'Usar lo que miras' },
  { keys: ['mode'], action: 'Construir / explorar' },
  { keys: ['home'], action: 'Volver al laboratorio' },
  { keys: ['capture'], action: 'Hacer una foto' },
  { keys: ['stats'], action: 'Rendimiento' },
  { keys: [], fixed: 'Esc', action: 'Pausar' },
];

function Controls() {
  const keyOf = useKeyNames();
  return (
    <dl className="controls">
      {CONTROLS.map(({ keys, fixed, action }) => (
        <div className="controls__row" key={action}>
          <dt>
            {fixed && <kbd>{fixed}</kbd>}
            {keys.map((key) => (
              <kbd key={key}>{keyOf(key)}</kbd>
            ))}
          </dt>
          <dd>{action}</dd>
        </div>
      ))}
    </dl>
  );
}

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
