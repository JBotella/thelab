import { quatFromEuler, rotate } from '@/core/math';
import type { Point2 } from '@/core/outline';
import { sketchParams, type Sketch } from '@/entities/sketch';
import { all, named } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const PROFILE = 'custom.profile';
const TURNED = 'custom.turned';

const drawing = (...points: Point2[]): Sketch => ({
  corners: points.map((at) => ({ at })),
  holes: [],
});

const isRunning = ({ lab }: LessonContext) => lab.phase === 'running';

/** Cuánto sigue de pie la pieza dibujada: 1, derecha; 0, tumbada. */
const uprightness = (context: LessonContext) => {
  const [piece] = all(context, PROFILE);
  const pose = piece && context.lab.poseOf(piece.id);
  return pose ? rotate(pose.rotation, [0, 0, -1])[1] : 0;
};

export const balance: Lesson = {
  id: 'equilibrio',
  category: 'construction',
  title: 'Que no se caiga',
  summary: 'El centro de gravedad, con una pieza que dibujas tú.',
  setup: staged((stage) => {
    const crane = drawing([0, 0.3], [0.15, 0.3], [0.15, -0.2], [0.6, -0.2], [0.6, -0.3], [0, -0.3]);
    stage.hang(PROFILE, [3, 0.3, 2], {
      name: 'Grúa',
      materialId: 'wood',
      params: { ...sketchParams(crane, 'profile'), height: 0.15 },
      transform: { rotation: quatFromEuler(Math.PI / 2, 0, 0) },
    });
  }),
  steps: [
    {
      kind: 'question',
      text: 'La grúa de madera tiene el pie corto y el brazo largo, y nada la sujeta. ¿Qué hará al iniciar?',
      options: ['Quedarse de pie', 'Volcar hacia el brazo', 'Volcar hacia el otro lado'],
      note: 'Apuntado. Compruébalo.',
    },
    {
      kind: 'task',
      text: 'Pulsa «Iniciar».',
      hint: 'El botón está arriba, en el centro. También con la tecla P.',
      done: (context) => isRunning(context) && uprightness(context) < 0.8,
      note: 'Vuelca hacia el brazo. Su centro de gravedad está más allá del borde del pie, y el peso la hace girar sobre él.',
    },
    {
      kind: 'question',
      text: '¿Qué hace falta para que algo se quede de pie?',
      options: [
        'Que pese mucho',
        'Que su centro de gravedad quede encima de su base',
        'Que sea simétrico',
      ],
      answer: 1,
      note: 'Da igual lo que pese o la forma que tenga. Por eso abrimos las piernas en un autobús: la base es más ancha.',
    },
    {
      kind: 'task',
      text: 'Detén y pulsa «Cambiar el dibujo». Alarga el pie, sin acortar el brazo ni la altura, y que aguante 3 segundos.',
      hint: 'Arrastra hacia la derecha las dos esquinas de abajo a la derecha, o añade un pie con los puntos pequeños.',
      done: (context) => {
        const [piece] = all(context, PROFILE);
        const { width = 0, depth = 0 } = piece?.params ?? {};
        const isWhole = !piece?.anchored && width >= 0.55 && depth >= 0.55;
        return (
          isWhole && isRunning(context) && context.lab.elapsed > 3 && uprightness(context) > 0.99
        );
      },
      note: 'Ahora el centro de gravedad cae dentro del pie. Las grúas de verdad ponen además un contrapeso al otro lado.',
    },
  ],
  next: 'Vuelve al pie corto y consigue que aguante de otra forma: engorda la grúa por el lado contrario al brazo.',
};

const HEIGHT = 0.1;
const ring = (inner: number) => drawing([inner, -0.05], [0.2, -0.05], [0.2, 0.05], [inner, 0.05]);

/** m que ha bajado rodando una de las dos piezas. */
const rolled = (context: LessonContext, name: string) => {
  const piece = named(context, name);
  const pose = piece && context.lab.poseOf(piece.id);
  return pose && isRunning(context) ? pose.position[2] - piece.transform.position[2] : 0;
};

export const inertia: Lesson = {
  id: 'inercia',
  category: 'construction',
  title: 'La carrera de la rampa',
  summary: 'Por qué importa dónde está el peso de lo que gira. Con el torno.',
  setup: staged((stage) => {
    stage.hang('primitive.ramp', [4, 0.4, 3], {
      name: 'Rampa',
      materialId: 'concrete',
      anchored: true,
      params: { width: 2, height: 0.8, depth: 4 },
    });
    for (const [name, x, inner] of [
      ['Disco', 3.6, 0],
      ['Aro', 4.4, 0.17],
    ] as const) {
      stage.hang(TURNED, [x, 0.94, 1.3], {
        name,
        params: { ...sketchParams(ring(inner), 'turned'), height: HEIGHT },
        transform: { rotation: quatFromEuler(0, 0, Math.PI / 2) },
      });
    }
  }),
  steps: [
    {
      kind: 'question',
      text: 'Un disco macizo y un aro, igual de grandes, bajan rodando la misma rampa. ¿Cuál llega antes?',
      options: ['El disco', 'El aro', 'Los dos a la vez'],
      note: 'Apuntado. Compruébalo.',
    },
    {
      kind: 'task',
      text: 'Pulsa «Iniciar» y míralos bajar.',
      hint: 'El botón está arriba, en el centro. Con «Reiniciar» vuelven arriba.',
      done: (context) => rolled(context, 'Disco') - rolled(context, 'Aro') > 0.25,
      note: 'Gana el disco. La altura da energía para avanzar y para girar, y al aro girar le cuesta más: se lleva una parte mayor.',
    },
    {
      kind: 'question',
      text: '¿Por qué le cuesta más girar al aro?',
      options: [
        'Porque pesa menos',
        'Porque todo su peso está lejos del eje',
        'Porque roza más con la rampa',
      ],
      answer: 1,
      note: 'Lo que está lejos del eje recorre más camino en cada vuelta y va más rápido. Lo que pese en total da igual.',
    },
    {
      kind: 'task',
      text: 'Detén, selecciona el aro, pulsa «Cambiar el dibujo» y haz que baje igual de rápido que el disco.',
      hint: 'Es un problema de forma: arrastra las dos esquinas de la izquierda hasta el eje.',
      done: (context) => {
        const [disc, other] = [rolled(context, 'Disco'), rolled(context, 'Aro')];
        return Math.min(disc, other) > 1.2 && Math.abs(disc - other) < 0.05;
      },
      note: 'Con la misma forma bajan a la vez, aunque uno fuera de plomo y el otro de corcho.',
    },
  ],
  next: 'Cambia el material de uno de los dos: siguen empatados. ¿Podrías tornear algo que gane al disco? Prueba a acercar el peso al eje.',
};
