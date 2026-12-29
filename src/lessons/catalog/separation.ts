import { cellRow, electrolysisSet, voltmeter } from '@/experiments/separation';
import { gauge, named } from '../checks';
import { onTable } from '../stage';
import type { Lesson, LessonContext } from '../types';

const volts = (context: LessonContext) =>
  Math.abs(gauge(context, 'Multímetro', 'value') ?? gauge(context, 'Multímetro', 'voltage') ?? 0);
const plates = (context: LessonContext) => {
  const { left, right } = named(context, 'Pila')?.params ?? {};
  return [left, right].sort((a, b) => a! - b!);
};
const hydrogen = (context: LessonContext) => gauge(context, 'Cuba', 'hydrogen') ?? 0;

export const separating: readonly Lesson[] = [
  {
    id: 'pila-casera',
    category: 'separation',
    title: 'Una pila con dos metales',
    summary: 'Qué hay dentro de una pila, y por qué unas dan más voltios que otras.',
    setup: onTable(1.8, (b) => {
      const [cell] = cellRow(b, 1, -0.3, 5, 5);
      const meter = voltmeter(b, 0.3);
      b.join('wire', cell!, '+', meter, 'a');
      b.join('wire', meter, 'b', cell!, '-');
    }),
    steps: [
      {
        kind: 'question',
        text: 'Este vaso tiene agua con sal y dos placas de cobre. El multímetro marca 0. ¿Qué hay que cambiar para que sea una pila?',
        options: ['Poner más agua', 'Que las placas sean de metales distintos', 'Calentarlo'],
        note: 'Apuntado. Vamos a probar.',
      },
      {
        kind: 'task',
        text: 'Selecciona el vaso y pon una placa de cinc y la otra de cobre.',
        hint: 'En el inspector: Placa izquierda, Cinc.',
        done: (context) => plates(context).join() === '2,5' && Math.abs(volts(context) - 1.1) < 0.1,
        note: '1,1 V. El cinc suelta electrones con más ganas que el cobre, y se van por el cable de uno a otro.',
      },
      {
        kind: 'question',
        text: 'Mientras la pila funciona, ¿qué le pasa a la placa de cinc?',
        options: ['Se va gastando', 'Crece', 'Nada'],
        answer: 0,
        note: 'Se disuelve poco a poco. Una pila se agota cuando se acaba uno de sus ingredientes.',
      },
      {
        kind: 'task',
        text: 'Busca la pareja que da más voltios de todas.',
        hint: 'El que más ganas tiene de soltar electrones es el magnesio. El que menos, la plata.',
        done: (context) => volts(context) > 3.1,
        note: '3,17 V con magnesio y plata. Con litio se llega a más de 3,5: por eso lo llevan los móviles.',
      },
    ],
    next: 'Pon zumo de limón en vez de sal: los voltios son los mismos, pero da mucha menos corriente. Con un limón no se enciende casi nada.',
  },
  {
    id: 'romper-agua',
    category: 'separation',
    title: 'Romper el agua',
    summary: 'De qué está hecha el agua, y en qué proporción.',
    setup: onTable(1.8, (b) => electrolysisSet(b)),
    steps: [
      {
        kind: 'question',
        text: 'Cada tubo está lleno de agua. Vamos a pasar corriente entre los dos. ¿Qué crees que saldrá?',
        options: ['Vapor de agua', 'Dos gases distintos', 'Aire'],
        note: 'Apuntado.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y sube la fuente hasta que pase corriente. Fíjate en cuántos voltios hacen falta.',
        hint: 'Selecciona la fuente y sube su tensión. Con 12 V va bien.',
        done: (context) => hydrogen(context) > 0.05,
        note: 'Por debajo de 1,8 V no pasa nada: hace falta un mínimo de energía para separar cada molécula.',
      },
      {
        kind: 'task',
        text: 'Selecciona la cuba y acelérala. Espera a tener al menos 20 mL de hidrógeno.',
        hint: 'El mando «Acelerar» llega a 20 veces.',
        done: (context) => hydrogen(context) >= 20,
        progress: (context) => [Math.min(20, Math.floor(hydrogen(context))), 20],
        note: 'Compara los dos tubos: hay el doble de un gas que del otro.',
      },
      {
        kind: 'question',
        text: 'Sale el doble de hidrógeno que de oxígeno. ¿Qué dice eso de la molécula de agua?',
        options: [
          'Que tiene dos átomos de hidrógeno por cada uno de oxígeno',
          'Que el hidrógeno pesa el doble',
          'Que el oxígeno se ha disuelto',
        ],
        answer: 0,
        note: 'H₂O. Si juntas los dos gases y les acercas una llama, vuelven a ser agua, y devuelven la energía de golpe. Así vuelan muchos cohetes.',
      },
    ],
    next: 'Cambia el líquido por sulfato de cobre: ahora no salen burbujas, y el cobre viaja de una placa a la otra.',
  },
];
