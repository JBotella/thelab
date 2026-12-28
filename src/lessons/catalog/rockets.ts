import { PLACES } from '@/entities/simulation';
import { all, riseOf } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const ROCKET = 'motor.rocket';
const GOAL = 150;
const FUEL = 0.3;

const rocketOf = (context: LessonContext) => all(context, ROCKET)[0];
const riseNow = (context: LessonContext) => {
  const rocket = rocketOf(context);
  return rocket ? riseOf(context, rocket) : 0;
};
const isThrusting = (context: LessonContext) => {
  const rocket = rocketOf(context);
  return rocket !== undefined && (context.lab.rocketOf(rocket.id)?.power ?? 0) > 0;
};
/** Con el combustible que traía: la gracia es no ponerle más. */
const isSameFuel = (context: LessonContext) =>
  (rocketOf(context)?.params.propellant ?? Infinity) <= FUEL;

const metres = (value: number) => `${Math.round(value).toLocaleString('es-ES')} m`;

export const liftoff: Lesson = {
  id: 'despegar',
  category: 'motors',
  title: 'Despegar',
  summary: 'Qué necesita un cohete para subir, y cómo llegar más alto con lo mismo.',
  openDoor: true,
  setup: staged((stage) => {
    stage.put(ROCKET, { x: 5, z: 28 }, { params: { thrust: 50, propellant: FUEL } });
  }),
  steps: [
    {
      kind: 'task',
      text: 'El cohete está en el patio. Inicia y mira qué hace.',
      hint: 'Empuja con 50 N. Espera un par de segundos.',
      done: (context) =>
        context.lab.elapsed > 2 && isThrusting(context) && Math.abs(riseNow(context)) < 0.1,
      note: 'Echa fuego, pero no se mueve: empuja menos de lo que pesa, y el suelo aguanta el resto.',
    },
    {
      kind: 'task',
      text: 'Detén, sube el «Empuje» en el inspector lo justo para que despegue e inicia otra vez.',
      hint: 'Tiene que pasar de su peso: unos 7,5 kg por 9,81 son 74 N. Prueba con 90.',
      done: (context) => riseNow(context) > 2,
      note: 'Despega. Solo acelera con lo que sobra: a = (empuje − peso) / masa. Y como quema combustible, cada vez pesa menos.',
    },
    {
      kind: 'question',
      text: 'Con el mismo combustible, ¿cuándo llegará más alto?',
      options: [
        'Quemándolo despacio, que dura más',
        'Quemándolo deprisa',
        'Igual: es el mismo combustible',
      ],
      note: 'Apuntado. Vamos a verlo.',
    },
    {
      kind: 'task',
      text: `Haz que pase de ${GOAL} metros sin ponerle más combustible.`,
      hint: 'Deja el Combustible como está y cambia solo el Empuje. Prueba con mucho más.',
      goals: [
        {
          text: `Sube más de ${GOAL} m`,
          value: (context) => metres(riseNow(context)),
          met: (context) => riseNow(context) > GOAL,
        },
        { text: `Con ${FUEL.toLocaleString('es-ES')} kg de combustible o menos`, met: isSameFuel },
      ],
      done: (context) => riseNow(context) > GOAL && isSameFuel(context),
      note: 'Deprisa. Cada segundo que pasa subiendo despacio gasta combustible solo en aguantar su peso. Por eso los cohetes de verdad salen con tanta fuerza.',
    },
    {
      kind: 'question',
      text: 'En la Luna no hay aire. ¿Funcionará el cohete?',
      options: ['No, no tiene en qué apoyarse', 'Sí, y subirá más', 'Sí, pero subirá menos'],
      note: 'Apuntado. En Configuración puedes llevar el laboratorio a la Luna.',
    },
    {
      kind: 'task',
      text: 'Detén, elige la Luna en las reglas del laboratorio e inicia.',
      hint: 'Están en Configuración, en el apartado del laboratorio.',
      done: ({ world, lab }) => {
        const moon = PLACES.find(({ name }) => name === 'Luna')!.rules;
        return world.simulation.air === moon.air && riseNow({ world, lab }) > GOAL;
      },
      note: 'Y sube más: pesa seis veces menos y nada lo frena. No se apoya en el aire, sino en los gases que él mismo echa hacia atrás: acción y reacción.',
    },
  ],
  next: 'Suelda dos cohetes a una tabla y hazla volar. Después prueba con uno solo, a un lado.',
};
