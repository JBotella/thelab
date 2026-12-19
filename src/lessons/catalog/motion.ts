import { all, isStopped } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const MOON = 1.62;

const isOnMoon = ({ world }: LessonContext) => Math.abs(world.simulation.gravity[1] + MOON) < 0.01;

const haveLanded = (context: LessonContext) => {
  const balls = all(context, 'primitive.sphere');
  return (
    context.lab.phase === 'running' &&
    balls.length >= 2 &&
    balls.every(({ id, params }) => context.lab.poseOf(id)!.position[1] < params.radius! + 0.1)
  );
};

export const motion: readonly Lesson[] = [
  {
    id: 'caida',
    category: 'construction',
    title: 'Qué cae antes',
    summary: 'La gravedad, y cómo se maneja la simulación.',
    setup: staged((stage) => {
      const params = { radius: 0.2 };
      stage.hang('primitive.sphere', [2, 4, 2], { name: 'Acero', materialId: 'steel', params });
      stage.hang('primitive.sphere', [2.8, 4, 2], { name: 'Madera', materialId: 'wood', params });
    }),
    steps: [
      {
        kind: 'question',
        text: 'Hay dos bolas iguales a 4 m de altura. La de acero pesa más de diez veces más que la de madera. ¿Cuál llegará antes al suelo?',
        options: ['La de acero', 'La de madera', 'Las dos a la vez'],
        note: 'Apuntado. Lo mejor es probarlo.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar», arriba, y míralas caer.',
        hint: 'También vale la tecla P. Si te lo pierdes, pulsa «Reiniciar» (I) y vuelven a su sitio.',
        done: haveLanded,
        note: 'Llegan a la vez. La Tierra tira más de la de acero, pero también cuesta más moverla, y una cosa compensa la otra. Una pluma cae despacio solo porque la frena el aire.',
      },
      {
        kind: 'task',
        text: 'Ahora, en la Luna. Pulsa «Detener» y elige «Luna» en la lista de la gravedad, arriba, junto al tiempo.',
        hint: 'Está en la misma barra que «Iniciar». Si estás a pie, pulsa Tab para tener el ratón.',
        done: (context) => isStopped(context) && isOnMoon(context),
        note: 'En la Luna la gravedad es seis veces menor: 1,62 m/s² en lugar de 9,81.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y fíjate en el tiempo que tardan.',
        hint: 'El tiempo está en la barra de arriba. Si seleccionas una bola, el inspector enseña su velocidad.',
        done: (context) => isOnMoon(context) && haveLanded(context),
        note: 'En la Tierra tardan 0,9 s; en la Luna, 2,2 s. Depende de la altura y de la gravedad, no del peso: t = √(2 · h / g).',
      },
      {
        kind: 'question',
        text: 'Si las soltaras desde cuatro veces más alto, ¿cuánto tardarían?',
        options: ['El doble', 'Cuatro veces más', 'Lo mismo'],
        answer: 0,
        note: 'El doble. Al caer van cada vez más deprisa, así que el último tramo se hace mucho antes que el primero.',
      },
    ],
    next: 'Sube una bola y calcula cuánto tardará antes de probarlo. O elige «Sin gravedad» y mira qué pasa.',
  },
];
