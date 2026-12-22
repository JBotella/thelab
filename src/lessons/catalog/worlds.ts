import { PLACES, rulesOf } from '@/entities/simulation';
import { all } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const SHEET = 'primitive.box';
const MARS = PLACES.find(({ name }) => name === 'Marte')!.rules;

/** Altura de cada plancha, de la de acero a la de espuma. */
const heights = (context: LessonContext) =>
  ['steel', 'foam'].map((materialId) => {
    const sheet = all(context, SHEET).find((entity) => entity.materialId === materialId);
    return sheet ? (context.lab.poseOf(sheet.id)?.position[1] ?? Infinity) : Infinity;
  });

const LANDED = 0.1;
const bothLanded = (context: LessonContext) =>
  context.lab.phase === 'running' && heights(context).every((height) => height < LANDED);

const isOnMars = ({ world }: LessonContext) => {
  const { gravity, air } = rulesOf(world.simulation);
  return Math.abs(gravity[1] - MARS.gravity[1]) < 0.05 && Math.abs(air - MARS.air) < 0.015;
};

export const worlds: readonly Lesson[] = [
  {
    id: 'mundos',
    category: 'construction',
    title: 'Caer en otros mundos',
    summary: 'La resistencia del aire, y qué pasa donde no lo hay.',
    setup: staged((stage) => {
      const params = { width: 0.6, height: 0.01, depth: 0.6 };
      stage.hang(SHEET, [1.6, 4, 2], { name: 'Acero', materialId: 'steel', params });
      stage.hang(SHEET, [2.6, 4, 2], { name: 'Espuma', materialId: 'foam', params });
    }),
    steps: [
      {
        kind: 'question',
        text: 'Dos planchas iguales a 4 m de altura: una de acero y otra de espuma, que pesa unas 260 veces menos. ¿Cuál llegará antes?',
        options: ['La de acero', 'La de espuma', 'Las dos a la vez'],
        note: 'Apuntado. Vamos a verlo.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y míralas caer.',
        hint: 'Si te lo pierdes, pulsa «Reiniciar» (tecla I) y vuelven a su sitio.',
        done: (context) => {
          const [steel, foam] = heights(context);
          return steel! < LANDED && foam! > 0.3 && foam! < 4;
        },
        note: 'Llega antes la de acero. El aire empuja igual a las dos, pero ese empujón es mucho para la espuma, que apenas pesa, y casi nada para el acero.',
      },
      {
        kind: 'question',
        text: '¿Y si quitáramos todo el aire del laboratorio?',
        options: ['Seguiría ganando el acero', 'Llegarían a la vez', 'Se quedarían flotando'],
        note: 'Apuntado. Aquí se puede probar.',
      },
      {
        kind: 'task',
        text: 'Detén la simulación, abre la configuración (el engranaje de arriba) y, en «Laboratorio», deja la Densidad del aire a cero. Inicia otra vez.',
        hint: 'Lleva el control del todo a la izquierda, hasta que diga «Sin aire». Después cierra la configuración.',
        done: (context) =>
          rulesOf(context.world.simulation).air === 0 && !isOnMars(context) && bothLanded(context),
        note: 'A la vez. En 1971, un astronauta del Apolo 15 lo hizo en la Luna, donde no hay aire, con un martillo y una pluma: cayeron juntos.',
      },
      {
        kind: 'task',
        text: 'Ahora, en Marte: detén, elige «Marte» en la misma ventana e inicia.',
        hint: 'Los botones de los lugares están al principio de «Laboratorio». Cambian la gravedad y el aire a la vez.',
        done: (context) => isOnMars(context) && bothLanded(context),
        note: 'Caen más despacio, porque la gravedad es de 3,72 m/s², y casi a la vez, porque su aire es unas 60 veces más fino que el nuestro.',
      },
      {
        kind: 'question',
        text: 'Las naves que bajan a Marte llevan paracaídas, y además cohetes para el final. ¿Por qué no les basta el paracaídas?',
        options: [
          'Porque allí todo pesa más',
          'Porque el aire es muy fino y frena poco',
          'Porque el paracaídas se congela',
        ],
        answer: 1,
        note: 'El aire es muy fino. Cuanto más fino, más grande o más rápido hay que ir para que frene lo mismo: F = ½ · ρ · C · A · v².',
      },
    ],
    next: 'Vuelve a la Tierra y pon la plancha de espuma de canto. Presenta menos superficie al aire y cae mucho más deprisa.',
  },
];
