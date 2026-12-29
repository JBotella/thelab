import { useEffect, useState } from 'react';
import { lessons, type Lesson, type QuestionStep, type TaskStep } from '@/lessons';
import {
  answerQuestion,
  openLesson,
  restartLesson,
  toggleLessonPanel,
  useCurrentLesson,
  useLessonStep,
  useLessonStore,
} from '@/state/lessonStore';
import { isExploring, pause, useSessionStore } from '@/state/sessionStore';
import { openTelescope, useTelescope } from '@/state/telescopeStore';
import { Icon } from '@/ui/build/icons';
import { useWording } from '@/ui/useWording';
import './lessons.css';

function Task({ step, exploring }: { step: TaskStep; exploring: boolean }) {
  const say = useWording();
  const [hinted, setHinted] = useState(false);
  const counted = useLessonStore((state) => state.counted);
  const goals = useLessonStore((state) => state.goals);
  return (
    <>
      <p className="lesson__text">{say(step.text)}</p>
      {counted && (
        <p className="lesson__count">
          {counted[0]} de {counted[1]} bornes conectados
        </p>
      )}
      {step.goals && (
        <ul className="lesson__goals">
          {step.goals.map(({ text }, i) => (
            <li key={text} data-met={goals[i]?.met ?? false}>
              <span>{text}</span>
              {goals[i]?.value && <output>{goals[i].value}</output>}
            </li>
          ))}
        </ul>
      )}
      {/* A pie no hay cursor para pedirla. */}
      {hinted || exploring ? (
        <p className="lesson__hint">{say(step.hint)}</p>
      ) : (
        <button type="button" className="tool" onClick={() => setHinted(true)}>
          <Icon name="guide" />
          Dame una pista
        </button>
      )}
    </>
  );
}

function Question({ step, exploring }: { step: QuestionStep; exploring: boolean }) {
  const say = useWording();
  const [wrong, setWrong] = useState<readonly number[]>([]);

  useEffect(() => {
    if (!exploring) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const option = Number(/^Digit(\d)$/.exec(event.code)?.[1] ?? 0) - 1;
      if (option >= 0 && !answerQuestion(option)) setWrong((tried) => [...tried, option]);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exploring]);

  return (
    <>
      <p className="lesson__text">{say(step.text)}</p>
      <ul className="lesson__options">
        {step.options.map((option, i) => (
          <li key={option}>
            <button
              type="button"
              className="tool"
              disabled={wrong.includes(i)}
              onClick={() => {
                if (!answerQuestion(i)) setWrong([...wrong, i]);
              }}
            >
              {exploring && <kbd>{i + 1}</kbd>}
              {say(option)}
            </button>
          </li>
        ))}
      </ul>
      {wrong.length > 0 && (
        <p className="lesson__hint" role="status">
          No es esa. Piénsalo otra vez.
        </p>
      )}
    </>
  );
}

function Finished({ lesson }: { lesson: Lesson }) {
  const say = useWording();
  const finished = useLessonStore((state) => state.finished);
  const following = lessons.slice(lessons.indexOf(lesson) + 1);
  const next = following.find(({ id }) => !finished.includes(id));
  return (
    <>
      <p className="lesson__text">
        {lesson.challenge ? '¡Reto superado!' : '¡Lección completada!'}
      </p>
      <p>
        <strong>Para seguir probando:</strong> {say(lesson.next)}
      </p>
      <div className="lesson__actions">
        {next && (
          <button type="button" className="tool tool--accent" onClick={() => openLesson(next)}>
            Siguiente: {next.title}
          </button>
        )}
        <button type="button" className="tool" onClick={() => restartLesson(lesson)}>
          <Icon name="reset" />
          Repetir
        </button>
      </div>
    </>
  );
}

/** Lo que pide ahora la lección abierta, con la explicación de lo que se acaba de conseguir. */
export function LessonPanel() {
  const lesson = useCurrentLesson();
  return lesson ? <OpenLesson key={lesson.id} lesson={lesson} /> : null;
}

function leave(): void {
  useTelescope.setState({ open: false });
  pause();
}

function OpenLesson({ lesson }: { lesson: Lesson }) {
  const say = useWording();
  const index = useLessonStep(lesson);
  const folded = useLessonStore((state) => state.folded);
  const exploring = useSessionStore(isExploring);
  const watching = useTelescope((state) => state.open);
  const { steps, title } = lesson;
  const step = steps[index];
  const note = steps[index - 1]?.note;

  return (
    <section
      className="panel lesson"
      aria-label={`${lesson.challenge ? 'Reto' : 'Lección'}: ${title}`}
    >
      <header className="lesson__header">
        <h2>{title}</h2>
        {!exploring && (
          <>
            <button type="button" className="tool" onClick={toggleLessonPanel}>
              {folded ? 'Mostrar' : 'Ocultar'}
            </button>
            <button type="button" className="tool" title="Salir a la portada" onClick={leave}>
              Salir
            </button>
          </>
        )}
      </header>
      {!lesson.challenge && (
        <ol className="lesson__steps" aria-label={`Pasos superados: ${index} de ${steps.length}`}>
          {steps.map(({ text }, i) => (
            <li key={text} data-state={i < index ? 'done' : i === index ? 'current' : 'pending'} />
          ))}
        </ol>
      )}
      {(!folded || exploring) && (
        <div className="lesson__body">
          {note && (
            <p key={`nota ${index}`} className="lesson__note" role="status">
              {say(note)}
            </p>
          )}
          {lesson.telescope && step && !watching && !exploring && (
            <button type="button" className="tool tool--accent" onClick={openTelescope}>
              Ir al telescopio
            </button>
          )}
          {step?.kind === 'task' && <Task key={index} step={step} exploring={exploring} />}
          {step?.kind === 'question' && <Question key={index} step={step} exploring={exploring} />}
          {!step && <Finished lesson={lesson} />}
          {step && (index > 0 || lesson.challenge) && !exploring && (
            <button type="button" className="tool" onClick={() => restartLesson(lesson)}>
              <Icon name="reset" />
              Empezar de nuevo
            </button>
          )}
        </div>
      )}
    </section>
  );
}
