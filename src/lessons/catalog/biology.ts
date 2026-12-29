import { dish, microscope } from '@/experiments/biology';
import { gauge, named } from '../checks';
import { onTable } from '../stage';
import type { Lesson, LessonContext } from '../types';

const sees = (context: LessonContext, sample: number, power: number) =>
  named(context, 'Microscopio')?.params.sample === sample &&
  gauge(context, 'Microscopio', 'power') === power;
const count = (context: LessonContext) => gauge(context, 'Placa', 'count') ?? 0;

export const living: readonly Lesson[] = [
  {
    id: 'celula',
    category: 'biology',
    title: 'Cuánto mide una célula',
    summary: 'Tu primer día con un microscopio.',
    setup: onTable(1.8, (b) => microscope(b, 0, 0)),
    steps: [
      {
        kind: 'question',
        text: 'En el microscopio hay un trocito de piel de cebolla, a 40 aumentos. ¿A qué se parece lo que ves?',
        options: ['A una pared de ladrillos', 'A un puñado de arena', 'A una hoja en blanco'],
        answer: 0,
        note: 'Cada ladrillo es una célula. En 1665, Robert Hooke vio algo así en un corcho, y les puso el nombre.',
      },
      {
        kind: 'task',
        text: 'Pasa a 100 aumentos y compara una célula con la regla de abajo.',
        hint: 'Selecciona el microscopio y sube el objetivo. A pie, míralo y gira la rueda.',
        done: (context) => sees(context, 0, 100),
        note: 'La mancha oscura de dentro es el núcleo: ahí está el ADN.',
      },
      {
        kind: 'question',
        text: 'A 100 aumentos se ven 1800 µm de lado a lado, y caben unas siete células seguidas. ¿Cuánto mide cada una?',
        options: ['Unos 25 µm', 'Unos 250 µm', 'Unos 2,5 mm'],
        answer: 1,
        note: 'Un cuarto de milímetro: una célula grande. Casi se podría ver a simple vista.',
      },
      {
        kind: 'task',
        text: 'Pon ahora la gota de sangre y míralas con 1000 aumentos.',
        hint: 'La preparación se cambia en el inspector.',
        done: (context) => sees(context, 1, 1000),
        note: 'Son glóbulos rojos: miden 7,5 µm, treinta veces menos. Llevan el oxígeno, y en cada gota hay millones.',
      },
      {
        kind: 'question',
        text: 'Las bacterias del yogur miden unas 3 µm. ¿Con qué objetivo las buscarías?',
        options: ['Con el de 40 aumentos', 'Con el de 1000 aumentos', 'Con ninguno: no se ven'],
        answer: 1,
        note: 'Con 1000 se ven como bastoncitos. Un virus es otras treinta veces más pequeño: para eso ya no basta la luz.',
      },
    ],
    next: 'Mira una hoja por debajo a 400 aumentos: las bocas que se abren y se cierran son los estomas, por donde respira.',
  },
  {
    id: 'duplicarse',
    category: 'biology',
    title: 'Dos, cuatro, ocho, un millón',
    summary: 'Cómo crecen las bacterias, y por qué la comida va a la nevera.',
    setup: onTable(1.6, (b) => dish(b, 0, 'Placa')),
    steps: [
      {
        kind: 'question',
        text: 'En esta placa hay 100 bacterias, y cada una se parte en dos cada 20 minutos. ¿Cuántas habrá dentro de 5 horas?',
        options: ['Unas 1500', 'Unas 30 000', 'Unos 2 o 3 millones'],
        note: 'Apuntado.',
      },
      {
        kind: 'task',
        text: 'Pon en marcha la placa, acelérala y espera a que pasen de un millón. Fíjate en las horas.',
        hint: 'Con «Acelerar» a 1800, cada segundo es media hora.',
        done: (context) => count(context) > 1e6,
        note: 'En menos de 5 horas. Cuesta creerlo porque pensamos en sumas, y esto son multiplicaciones: 15 veces el doble es 32 768.',
      },
      {
        kind: 'question',
        text: 'La línea de la gráfica cuenta los ceros, y al principio es recta. ¿Seguirá así para siempre?',
        options: ['Sí', 'No: se acabará la comida', 'No: se cansan'],
        answer: 1,
        note: 'Al llenar la placa se para. Si no, en dos días pesarían más que la Tierra.',
      },
      {
        kind: 'task',
        text: 'Pon la placa a 4 °C, como una nevera, y mira cada cuánto se duplican.',
        hint: 'La temperatura está en el inspector.',
        done: (context) => (named(context, 'Placa')?.params.celsius ?? 37) <= 7,
        note: 'No se duplican. Tampoco mueren: están esperando. Por eso lo que sacas de la nevera se estropea igual, solo que más tarde.',
      },
    ],
    next: 'Ponle una pastilla de antibiótico a 37 °C: alrededor queda un círculo limpio. Así se busca qué medicina sirve para cada infección.',
  },
];
