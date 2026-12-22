import type { EntityRecord } from '@/entities/types';
import type { Goal, Lesson, LessonContext, TaskStep } from './types';

interface Challenge extends Omit<Lesson, 'steps' | 'challenge'> {
  /** El problema, sin decir cómo se resuelve. */
  readonly text: string;
  readonly goals: readonly Goal[];
  /** Piezas que ya están puestas y no se pueden cambiar, por su nombre. */
  readonly fixed: readonly string[];
  readonly hint: string;
  readonly category: NonNullable<TaskStep['category']>;
  readonly note: string;
}

const sameAs = (one: EntityRecord, other: EntityRecord) =>
  one.type === other.type &&
  one.materialId === other.materialId &&
  one.anchored === other.anchored &&
  Object.entries(one.params).every(([key, value]) => other.params[key] === value) &&
  one.transform.position.every((v, i) => Math.abs(v - other.transform.position[i]!) < 1e-4) &&
  one.transform.rotation.every((v, i) => Math.abs(v - other.transform.rotation[i]!) < 1e-4);

/** Un problema abierto: una lección de un solo paso, que se da por hecho al cumplir todo a la vez. */
export function challenge({ text, goals, fixed, hint, note, ...lesson }: Challenge): Lesson {
  let given: readonly EntityRecord[] | null = null;
  const untouched = ({ world }: LessonContext) => {
    given ??= lesson.setup().entities.filter(({ name }) => fixed.includes(name));
    const now = Object.values(world.entities);
    return given.every((piece) =>
      now.some((other) => other.name === piece.name && sameAs(piece, other)),
    );
  };
  const all: readonly Goal[] = [
    ...goals,
    { text: `Sin cambiar: ${fixed.join(', ').toLowerCase()}`, met: untouched },
  ];
  return {
    ...lesson,
    challenge: true,
    steps: [
      {
        kind: 'task',
        text,
        hint,
        category: lesson.category,
        goals: all,
        done: (context) => all.every(({ met }) => met(context)),
        note,
      },
    ],
  };
}
