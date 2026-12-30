import { seatAt } from '@/editor/onRail';
import { RAILS, SLED_SIZE, SLED_START } from '@/entities/mechanics/sled';
import { rulesOf } from '@/entities/simulation';
import { createSled } from '@/experiments/sled';
import { all } from '../checks';
import type { Lesson, LessonContext } from '../types';

const rail = RAILS[2];
/** m/s */
const speedOf = (context: LessonContext) => {
  const [sled] = all(context, 'vehicle.sled');
  return sled ? context.lab.motionOf(sled.id).speed : 0;
};
/** m/s a los que con aire no llega. */
const TOP = 700;
const LAUNCH =
  'En el poste de la vía de 10 km, el botón rojo la lanza sola. El naranja la trae de vuelta con los cohetes llenos.';

/** Lo que pasa al adelantar al propio ruido. */
export const soundBarrier: Lesson = {
  id: 'barrera-sonido',
  category: 'mechanics',
  title: 'Más deprisa que el sonido',
  summary: 'Una vagoneta con cohetes, una vía de 10 km y un estampido.',
  yaw: Math.PI + 0.5,
  openDoor: true,
  setup: () => {
    const { entities, connections } = createSled(
      seatAt(SLED_SIZE, SLED_START, rail),
      2,
      rail.rocket,
    );
    return { entities, connections };
  },
  steps: [
    {
      kind: 'question',
      text: 'El sonido va a unos 1235 km/h. ¿Qué cambia para un vehículo al llegar a esa velocidad?',
      options: ['Nada, es un número más', 'El aire lo frena mucho más', 'El aire deja de frenarlo'],
      answer: 1,
      note: 'El aire se aparta porque le llega el ruido de lo que viene. Si vienes tan deprisa como él, se amontona delante.',
    },
    {
      kind: 'task',
      text: 'Lanza la vagoneta y mira la niebla que se forma al llegar a Mach 1. Entonces pulsa V, para volver a la salida, y escucha.',
      hint: LAUNCH,
      done: (context) => rulesOf(context.world.simulation).air > 0 && speedOf(context) > 350,
      note: 'Ha roto la barrera. A la salida, el estampido llega unos segundos después: es lo que tarda el sonido en volver hasta ti.',
    },
    {
      kind: 'question',
      text: 'Si fueras montado en ella, ¿oirías el estampido?',
      options: ['Sí, más fuerte que nadie', 'No: la onda viaja contigo', 'Sí, pero más tarde'],
      answer: 1,
      note: 'Es como la estela de un barco: la nota quien está en la orilla, no quien va a bordo. Los cohetes, detrás, casi dejan de oírse.',
    },
    {
      kind: 'task',
      text: 'Tráela de vuelta, quita el aire en la configuración del laboratorio y lánzala otra vez.',
      hint: `Es «Densidad del aire», a cero. ${LAUNCH}`,
      done: (context) => rulesOf(context.world.simulation).air === 0 && speedOf(context) > TOP,
      note: 'Con los mismos cohetes pasa del doble de velocidad, y ni niebla ni estampido: sin aire no hay sonido, ni barrera que romper.',
    },
    {
      kind: 'question',
      text: 'Un avión pasa de Mach 1 durante una hora. ¿Cuándo hace el estampido?',
      options: ['Solo al romper la barrera', 'Todo el rato, a lo largo de su camino', 'Al frenar'],
      answer: 1,
      note: 'Arrastra la onda todo el viaje, y cada pueblo la oye al pasarle por encima. Por eso el Concorde solo corría sobre el mar.',
    },
  ],
  next: 'Móntate con E y enciende con F: nota el temblor al llegar a Mach 1 y cómo se calma después. Añade cohetes con +1 y busca Mach 2.',
};
