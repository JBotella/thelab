import { all, named } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const HULL = 'fluid.hull';
const SIDE = 0.2;

/** Altura de una pieza ahora, en m. */
const heightOf = (context: LessonContext, name: string) => {
  const piece = named(context, name);
  return piece ? (context.lab.poseOf(piece.id)?.position[1] ?? 0) : 0;
};

const isRunning = ({ lab }: LessonContext) => lab.phase === 'running';

/** El casco lleva un rato a flote: ni inundado ni apoyado en el fondo. */
function hullFloats(context: LessonContext): boolean {
  const [hull] = all(context, HULL);
  if (!hull || !isRunning(context) || context.lab.elapsed < 4) return false;
  const bottom = context.lab.poseOf(hull.id)!.position[1] - hull.params.height! / 2;
  return context.lab.liftOf(hull.id) !== null && context.lab.levelOf(hull) < 0.05 && bottom > 0.1;
}

export const floating: Lesson = {
  id: 'flotar',
  category: 'fluids',
  title: 'Barcos de acero',
  summary: 'Por qué unas cosas flotan y otras no, y cómo lo consigue un barco.',
  setup: staged((stage) => {
    stage.put('fluid.pool', { x: 2.2, z: 1.8 });
    const params = { width: SIDE, height: SIDE, depth: SIDE };
    stage.hang('primitive.box', [1.35, 1.15, 1.8], { name: 'Madera', materialId: 'wood', params });
    stage.hang('primitive.box', [1.75, 1.15, 1.8], { name: 'Acero', materialId: 'steel', params });
  }),
  steps: [
    {
      kind: 'question',
      text: 'Dos cubos iguales sobre una piscina: uno de madera, de 5 kg, y otro de acero, de 63. En cada uno caben 8 litros de agua. ¿Qué pasará?',
      options: ['Flotarán los dos', 'Se hundirá el de acero', 'Se hundirán los dos'],
      note: 'Apuntado. Vamos a verlo.',
    },
    {
      kind: 'task',
      text: 'Pulsa «Iniciar» y espera a que se calmen.',
      hint: 'Selecciona uno para ver en el inspector con cuánta fuerza lo empuja el agua.',
      done: (context) =>
        isRunning(context) &&
        context.lab.elapsed > 3 &&
        heightOf(context, 'Madera') > 0.6 &&
        heightOf(context, 'Acero') < 0.3,
      note: 'El agua empuja hacia arriba con lo que pesa la que se aparta: 8 kg como mucho en cada cubo. A la madera le sobra; al acero, no.',
    },
    {
      kind: 'question',
      text: 'El acero se hunde. Entonces, ¿cómo flota un barco de acero?',
      options: ['Por los motores', 'Porque está hueco y aparta mucha agua', 'Porque es muy grande'],
      note: 'Apuntado. Construye uno.',
    },
    {
      kind: 'task',
      text: 'Detén, pon un Casco de barco sobre el agua, a la derecha de los cubos, e inicia otra vez.',
      hint: 'Está en Fluidos. Al señalar la piscina desde arriba, se apoya en la superficie del agua.',
      category: 'fluids',
      done: hullFloats,
      note: 'Pesa más que el cubo de acero y flota. Al ser hueco aparta mucha más agua: toda la que cabría en la parte hundida.',
    },
    {
      kind: 'task',
      text: 'Ahora, húndelo: detén, ponle 25 mm de Grosor de la chapa e inicia.',
      hint: 'Selecciona el casco: el grosor está en el inspector.',
      done: (context) => {
        const [hull] = all(context, HULL);
        return hull !== undefined && isRunning(context) && context.lab.levelOf(hull) > 0.9;
      },
      note: 'Mide lo mismo, pero ahora pesa más que toda el agua que puede apartar. El borde llega a la superficie, se inunda y se va al fondo.',
    },
    {
      kind: 'question',
      text: 'Un submarino baja y sube cuando quiere. ¿Cómo lo hace?',
      options: [
        'Mete agua en unos depósitos, y luego la saca',
        'Se hace más pequeño',
        'Empuja con las hélices hacia abajo',
      ],
      answer: 0,
      note: 'Con agua en sus depósitos pesa más y baja. Para subir, la expulsa con aire a presión. Ocupa siempre lo mismo: cambia lo que pesa.',
    },
  ],
  next: 'Devuélvele su chapa de 5 mm y carga cosas dentro. ¿Cuántos kilos aguanta antes de hundirse?',
};
