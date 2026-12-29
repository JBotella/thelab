import { tubeSet, vibratingString } from '@/experiments/waves';
import { gauge } from '../checks';
import { onTable } from '../stage';
import type { Lesson, LessonContext } from '../types';

const tube = (context: LessonContext, key: string) => gauge(context, 'Tubo', key) ?? 0;
const resonates = (context: LessonContext, from: number, to: number) => {
  const air = tube(context, 'air');
  return tube(context, 'gain') > 10 && air > from && air < to;
};
const loops = (context: LessonContext, count: number) =>
  gauge(context, 'Cuerda', 'loops') === count && (gauge(context, 'Cuerda', 'amplitude') ?? 0) > 20;

export const wavy: readonly Lesson[] = [
  {
    id: 'armonicos',
    category: 'waves',
    title: 'Las notas de una cuerda',
    summary: 'Por qué una cuerda solo quiere vibrar a ciertas frecuencias.',
    setup: onTable(1.8, (b) => vibratingString(b)),
    steps: [
      {
        kind: 'question',
        text: 'El vibrador del extremo puede mover esta cuerda a la frecuencia que quieras. ¿Con cuáles se moverá mucho?',
        options: ['Con todas igual', 'Cuanto más deprisa, más', 'Solo con algunas'],
        note: 'Apuntado. Vamos a buscarlas.',
      },
      {
        kind: 'task',
        text: 'Selecciona la cuerda y sube el vibrador despacio desde 0, hasta que toda la cuerda suba y baje a la vez, con un solo vientre.',
        hint: 'Está entre 15 y 22 Hz. Su pantalla dice cuándo resuena.',
        done: (context) => loops(context, 1),
        note: 'Un vientre, a unos 18,5 Hz. Cada empujón llega justo cuando la onda vuelve del otro extremo, y se suman.',
      },
      {
        kind: 'question',
        text: 'Con un vientre hacen falta 18,5 Hz. ¿Con cuántos saldrán dos vientres?',
        options: ['Unos 9', 'Unos 37', 'Unos 340'],
        answer: 1,
        note: 'El doble: cada onda mide la mitad, y tarda la mitad.',
      },
      {
        kind: 'task',
        text: 'Compruébalo, y luego sigue hasta los tres vientres.',
        hint: 'Tres veces 18,5 son 55,5 o 56 Hz.',
        done: (context) => loops(context, 3),
        note: 'Son los armónicos: una, dos, tres veces la primera. Una guitarra da todos a la vez, y su mezcla es lo que la distingue de un piano.',
      },
      {
        kind: 'question',
        text: 'Al girar la clavija de una guitarra tensas más la cuerda. ¿Qué le pasa a la nota?',
        options: ['Sube', 'Baja', 'Solo suena más fuerte'],
        answer: 0,
        note: 'Sube: en una cuerda más tensa la onda corre más y vuelve antes. También sube si la acortas pisándola con el dedo.',
      },
    ],
    next: 'Pon 40 N de tensión en vez de 10 y busca otra vez un vientre: hace falta el doble de frecuencia, no cuatro veces más.',
  },
  {
    id: 'velocidad-sonido',
    category: 'waves',
    title: 'Medir la velocidad del sonido',
    summary: 'Con un tubo, un altavoz y una regla.',
    setup: onTable(1.8, (b) => tubeSet(b, 440)),
    steps: [
      {
        kind: 'question',
        text: 'El altavoz da un la: 440 vibraciones por segundo. ¿Cuánto crees que mide cada onda en el aire?',
        options: ['Menos de un milímetro', 'Unos 80 cm', 'Unos 340 m'],
        note: 'Apuntado. Vamos a medirla.',
      },
      {
        kind: 'task',
        text: 'Selecciona el tubo y mete el émbolo hasta que quede poco aire. Después sácalo despacio y para en el primer sitio donde resuene.',
        hint: 'Con cerca de un 22 % de aire. La pantalla dice cuántas veces suena más.',
        done: (context) => resonates(context, 10, 30),
        note: 'Resuena con unos 18 cm: ahí cabe un cuarto de onda. Apúntate el largo.',
      },
      {
        kind: 'task',
        text: 'Sigue sacándolo hasta el siguiente sitio donde resuene.',
        hint: 'Está pasado el 65 %.',
        done: (context) => resonates(context, 45, 70),
        note: 'Ahora caben tres cuartos: unos 57 cm. De un sitio a otro hay 39 cm, que es media onda. La onda entera mide 78.',
      },
      {
        kind: 'question',
        text: 'Cada onda mide 0,78 m y salen 440 por segundo. ¿A qué velocidad va el sonido?',
        options: ['A unos 34 m/s', 'A unos 343 m/s', 'A unos 3430 m/s'],
        answer: 1,
        note: '0,78 × 440 = 343 m/s, más de 1200 km/h. Por eso ves el rayo antes de oír el trueno: tres segundos por cada kilómetro.',
      },
    ],
    next: 'Baja la temperatura del laboratorio a −40 °C: el sonido va más despacio, y el tubo deja de resonar donde antes.',
  },
];
