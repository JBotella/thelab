import type { WorldDocument } from '@/entities/types';
import { alternating } from './catalog/alternating';
import { astronomy } from './catalog/astronomy';
import { telescopes } from './catalog/telescopes';
import { automation } from './catalog/automation';
import { challenges } from './catalog/challenges';
import { chemistry } from './catalog/chemistry';
import { electricity } from './catalog/electricity';
import { fluids } from './catalog/fluids';
import { driving, strokes } from './catalog/engines';
import { balance, inertia } from './catalog/making';
import { cutting } from './catalog/cutting';
import { extinguishing } from './catalog/fire';
import { inflating } from './catalog/gases';
import { heat } from './catalog/heat';
import { flying } from './catalog/flying';
import { liftoff } from './catalog/rockets';
import { floating } from './catalog/floating';
import { cloudy, sunlight, windmill } from './catalog/renewable';
import { house, plants, turbine, waterStorage } from './catalog/house';
import { soundBarrier } from './catalog/sound';
import { forces } from './catalog/forces';
import { lifting } from './catalog/lifting';
import { mechanics } from './catalog/mechanics';
import { magnetism } from './catalog/magnetism';
import { pressures } from './catalog/pressure';
import { wavy } from './catalog/waves';
import { separating } from './catalog/separation';
import { solid } from './catalog/ground';
import { living } from './catalog/biology';
import { tiny } from './catalog/quantum';
import { testing } from './catalog/ballistics';
import { measuring } from './catalog/measuring';
import { metals } from './catalog/metals';
import { motion } from './catalog/motion';
import { counterweight, hydropower, petrol } from './catalog/power';
import { turning } from './catalog/turning';
import { worlds } from './catalog/worlds';
import { focusing, rainbow, reflection } from './catalog/optics';
import type { Lesson } from './types';

export type { Lesson, LessonContext, LessonStep, QuestionStep, TaskStep } from './types';

/** En el orden en que conviene hacerlas. Los retos, al final. */
export const lessons: readonly Lesson[] = [
  ...motion,
  ...measuring,
  ...worlds,
  ...mechanics,
  ...turning,
  ...forces,
  balance,
  inertia,
  ...lifting,
  petrol,
  strokes,
  driving,
  liftoff,
  ...flying,
  soundBarrier,
  ...electricity,
  ...alternating,
  ...magnetism,
  ...automation,
  reflection,
  focusing,
  rainbow,
  ...fluids,
  floating,
  counterweight,
  hydropower,
  sunlight,
  windmill,
  cloudy,
  turbine,
  house,
  plants,
  waterStorage,
  ...chemistry,
  ...metals,
  inflating,
  ...pressures,
  ...wavy,
  ...testing,
  ...tiny,
  ...living,
  ...solid,
  ...separating,
  ...heat,
  extinguishing,
  cutting,
  ...astronomy,
  telescopes,
  ...challenges,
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
  const { entities, connections, controls = {} } = lesson.setup();
  return {
    schemaVersion: 8,
    id: lessonLabId(lesson),
    name: lesson.title,
    simulation: { gravity: [0, -9.81, 0], ...lesson.rules },
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(connections.map((link) => [link.id, link])),
    running: [],
    controls: { ...controls },
    programs: {},
  };
}
