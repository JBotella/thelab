import type { WorldDocument } from '@/entities/types';
import { alternating } from './catalog/alternating';
import { automation } from './catalog/automation';
import { chemistry } from './catalog/chemistry';
import { electricity } from './catalog/electricity';
import { fluids } from './catalog/fluids';
import { forces } from './catalog/forces';
import { mechanics } from './catalog/mechanics';
import { motion } from './catalog/motion';
import type { Lesson } from './types';

export type { Lesson, LessonContext, LessonStep, QuestionStep, TaskStep } from './types';

/** En el orden en que conviene hacerlas. */
export const lessons: readonly Lesson[] = [
  ...motion,
  ...mechanics,
  ...forces,
  ...electricity,
  ...alternating,
  ...automation,
  ...fluids,
  ...chemistry,
];

const PREFIX = 'leccion-';

/**
 * Una lección ocurre en su propio laboratorio, que se reconoce por su identificador. Así se puede
 * dejar a medias y seguir otro día, sin tocar los del jugador ni cambiar el formato de archivo.
 */
export const lessonLabId = ({ id }: Lesson) => PREFIX + id;

export const isLessonLab = (labId: string) => labId.startsWith(PREFIX);

export const lessonOf = (labId: string): Lesson | undefined =>
  lessons.find((lesson) => lessonLabId(lesson) === labId);

/** El laboratorio de una lección, recién empezada. */
export function createLessonWorld(lesson: Lesson): WorldDocument {
  const { entities, connections } = lesson.setup();
  return {
    schemaVersion: 5,
    id: lessonLabId(lesson),
    name: lesson.title,
    simulation: { gravity: [0, -9.81, 0] },
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(connections.map((link) => [link.id, link])),
    running: [],
    controls: {},
    programs: {},
  };
}
