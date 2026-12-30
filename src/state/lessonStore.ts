import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { commit } from '@/editor/history';
import { createLessonWorld, lessonLabId, lessonOf, type Lesson, type LessonStep } from '@/lessons';
import type { LabInstruments } from '@/lessons/types';
import { withMoment } from './daylight';
import { endDrag, stopPlacing } from './editorActions';
import { useEditorStore } from './editorStore';
import { pageOf, useNotebook } from './notebookStore';
import { openOrCreate } from './labStore';
import { enterBuild, pause, useSessionStore } from './sessionStore';
import { stop } from './simulationActions';
import { useTelescope, viewThroughMine } from './telescopeStore';
import { useWorldStore } from './worldStore';

interface LessonState {
  /** Pasos superados de cada lección. */
  steps: Readonly<Record<string, number>>;
  /** Lecciones acabadas alguna vez, aunque se estén repitiendo. */
  finished: readonly string[];
  /** Cuánto se lleva del paso actual, si se puede contar. */
  counted: readonly [done: number, total: number] | null;
  /** Cómo van las condiciones del reto. */
  goals: readonly { readonly met: boolean; readonly value: string | null }[];
  /** El panel enseña solo su título. */
  folded: boolean;
}

/** Progreso del jugador en este equipo. Lo construido va en el laboratorio de cada lección. */
export const useLessonStore = create<LessonState>()(
  persist(
    (): LessonState => ({ steps: {}, finished: [], counted: null, goals: [], folded: false }),
    {
      name: 'the-lab/lessons',
      version: 1,
      partialize: ({ steps, finished }) => ({ steps, finished }),
    },
  ),
);
const { getState, setState } = useLessonStore;

/** Hacia el fondo de la nave, algo de lado para que se note el relieve. */
const DEFAULT_YAW = 0.3;

/** Pasos superados, sin pasar de los que tiene. */
const passed = ({ steps }: LessonState, lesson: Lesson) =>
  Math.min(steps[lesson.id] ?? 0, lesson.steps.length);

export const useLessonStep = (lesson: Lesson): number =>
  useLessonStore((state) => passed(state, lesson));

/** La lección del laboratorio abierto, si lo es de alguna. */
export const useCurrentLesson = (): Lesson | undefined =>
  useWorldStore((state) => lessonOf(state.world.id));

const currentLesson = () => lessonOf(useWorldStore.getState().world.id);
const stepOf = (lesson: Lesson): LessonStep | undefined => lesson.steps[passed(getState(), lesson)];

function goTo(lesson: Lesson, step: number): void {
  setState(({ steps, finished }) => ({
    steps: { ...steps, [lesson.id]: step },
    finished:
      step < lesson.steps.length || finished.includes(lesson.id)
        ? finished
        : [...finished, lesson.id],
    counted: null,
    goals: [],
  }));
  openCategory(lesson);
}

/** Deja a mano en la biblioteca lo que pide el paso. */
function openCategory(lesson: Lesson): void {
  const step = stepOf(lesson);
  if (step?.kind === 'task' && step.category) {
    useEditorStore.setState({ category: step.category });
  }
}

/** Mira si lo que pide el paso actual ya ocurre en el laboratorio. */
export function checkLesson(lab: LabInstruments): void {
  const { world, editBase } = useWorldStore.getState();
  const lesson = lessonOf(world.id);
  const step = lesson && stepOf(lesson);
  // A mitad de un arrastre todavía no se ha decidido nada.
  if (step?.kind !== 'task' || editBase) return;
  const context = {
    world: withMoment(world),
    lab,
    telescope: viewThroughMine(),
    notebook: pageOf(useNotebook.getState()),
  };
  if (step.done(context)) return goTo(lesson!, passed(getState(), lesson!) + 1);
  const counted = step.progress?.(context) ?? null;
  const goals = (step.goals ?? []).map(({ met, value }) => ({
    met: met(context),
    value: value?.(context) ?? null,
  }));
  if (JSON.stringify(goals) !== JSON.stringify(getState().goals)) setState({ goals });
  if (counted?.join() !== getState().counted?.join()) setState({ counted });
}

/** Responde a la pregunta actual. Devuelve false si no es la respuesta correcta. */
export function answerQuestion(option: number): boolean {
  const lesson = currentLesson();
  const step = lesson && stepOf(lesson);
  if (step?.kind !== 'question' || step.options[option] === undefined) return true;
  if (step.answer !== undefined && step.answer !== option) return false;
  goTo(lesson!, passed(getState(), lesson!) + 1);
  return true;
}

/** Abre una lección donde se dejó, o la empieza. */
export async function openLesson(lesson: Lesson): Promise<void> {
  if (currentLesson() === lesson) return enterLesson(lesson);
  const create = () => {
    goTo(lesson, 0);
    return createLessonWorld(lesson);
  };
  await openOrCreate(lessonLabId(lesson), create, () => enterLesson(lesson));
  // La pregunta por los cambios sin guardar y los errores están en la portada.
  if (currentLesson() !== lesson) pause();
}

function enterLesson(lesson: Lesson): void {
  useTelescope.setState({ open: false });
  if (lesson.openDoor) useSessionStore.setState({ doorOpen: true });
  const { entities } = useWorldStore.getState().world;
  useEditorStore.setState({
    category: lesson.category,
    framing: { ids: Object.keys(entities), yaw: lesson.yaw ?? DEFAULT_YAW },
  });
  openCategory(lesson);
  enterBuild();
}

/** Vuelve a dejarlo todo como al empezar. Se puede deshacer. */
export function restartLesson(lesson: Lesson): void {
  endDrag();
  stopPlacing();
  stop();
  useWorldStore.setState((state) => commit(state, createLessonWorld(lesson)));
  goTo(lesson, 0);
}

export const toggleLessonPanel = () => setState(({ folded }) => ({ folded: !folded }));
