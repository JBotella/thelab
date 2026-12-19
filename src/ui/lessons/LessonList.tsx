import { lessons, type Lesson } from '@/lessons';
import { openLesson, useLessonStep, useLessonStore } from '@/state/lessonStore';
import { Icon } from '@/ui/build/icons';
import './lessons.css';

function LessonRow({ lesson }: { lesson: Lesson }) {
  const step = useLessonStep(lesson);
  const finished = useLessonStore((state) => state.finished.includes(lesson.id));
  const { category, title, summary, steps } = lesson;
  const begun = step > 0 && step < steps.length;
  return (
    <li>
      <button type="button" className="lessons__open" onClick={() => openLesson(lesson)}>
        <Icon name={category} />
        <span>
          <strong>{title}</strong>
          <span>{summary}</span>
        </span>
        {(begun || finished) && (
          <em data-finished={!begun}>{begun ? `Paso ${step + 1} de ${steps.length}` : 'Hecha'}</em>
        )}
      </button>
    </li>
  );
}

/** Lecciones disponibles, en la portada. */
export function LessonList() {
  return (
    <section className="lessons" aria-label="Lecciones">
      <p>
        Cada una tiene su propio laboratorio: no toca los tuyos, y puedes dejarla a medias y seguir
        otro día.
      </p>
      <ul>
        {lessons.map((lesson) => (
          <LessonRow key={lesson.id} lesson={lesson} />
        ))}
      </ul>
    </section>
  );
}
