import { ohmCircuit, pendulum } from '@/experiments/measuring';
import type { Page } from '@/systems/notebook/types';
import { all, named } from '../checks';
import { onTable } from '../stage';
import type { Lesson, LessonContext } from '../types';

const GATE = 'measure.photogate';

/** Lo que marca un aparato. */
const gauge = (context: LessonContext, name: string, key: string): number | null => {
  const piece = named(context, name);
  const reading = piece && context.lab.gaugeOf(piece.id);
  return reading?.quantities.find((quantity) => quantity.key === key)?.value ?? null;
};

/** Medidas de la página que cumplen una ley, con un margen, y con x distintas. */
export function goodRows(page: Page | null | undefined, law: (x: number) => number, slack = 0.04) {
  const good = (page?.rows ?? []).filter(([x, y]) => Math.abs(y / law(x) - 1) < slack);
  return new Set(good.map(([x]) => x.toPrecision(2))).size;
}

/** m a s: lo que tarda un péndulo en ir y volver. */
const period = (length: number) => 2 * Math.PI * Math.sqrt(length / 9.81);
/** El largo puede apuntarse en cm o en m. */
const pendulumRows = ({ notebook }: LessonContext) =>
  Math.max(
    goodRows(notebook, period),
    goodRows(notebook, (x) => period(x / 100)),
  );

const RESISTANCE = 47;
const ohmRows = ({ notebook }: LessonContext) =>
  Math.max(
    goodRows(notebook, (x) => x / RESISTANCE),
    goodRows(notebook, (x) => x * RESISTANCE),
  );

const ROWS = 3;

export const measuring: readonly Lesson[] = [
  {
    id: 'formula-pendulo',
    category: 'measure',
    title: 'Descubre una fórmula',
    summary: 'Cómo se encuentra una ley: medir, apuntar y buscar la curva que encaja.',
    setup: onTable(2.8, (b) => {
      [0.25, 0.5, 1].forEach((length, i) =>
        pendulum(b, i * 0.8 - 0.85, length, `de ${length * 100} cm`),
      );
    }),
    steps: [
      {
        kind: 'question',
        text: 'Hay tres péndulos: de 25, 50 y 100 cm. El de 100 es cuatro veces más largo que el de 25. ¿Cuánto más tardará en ir y volver?',
        options: ['Lo mismo', 'El doble', 'Cuatro veces más'],
        note: 'Apuntado. Vamos a medirlo.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y espera a que las tres barreras de luz enseñen el periodo: lo que tarda en ir y volver.',
        hint: 'Está en la pantalla del pie de cada barrera. Si seleccionas una, también sale en el inspector.',
        done: (context) => {
          const gates = all(context, GATE);
          return gates.length > 0 && gates.every(({ name }) => gauge(context, name, 'period'));
        },
        note: 'Cada barrera cuenta el tiempo entre un corte del rayo y el segundo siguiente, porque en una ida y vuelta el péndulo la cruza dos veces.',
      },
      {
        kind: 'task',
        text: 'Abre el cuaderno con K. En vertical elige «Periodo» de una barrera; en horizontal, «A mano», y escribe el largo en cm. Pulsa «Apuntar». Haz lo mismo con las tres.',
        hint: 'Al cambiar a la barrera siguiente, la tabla sigue. Escribe 25, 50 y 100: el largo de cada una está en su nombre.',
        done: (context) => pendulumRows(context) >= ROWS,
        progress: (context) => [Math.min(ROWS, pendulumRows(context)), ROWS],
        note: 'Con tres medidas, el cuaderno ya busca la fórmula. La curva amarilla es la que mejor pasa por tus puntos.',
      },
      {
        kind: 'question',
        text: 'Mira la fórmula que ha encontrado el cuaderno. ¿De qué depende el periodo?',
        options: ['Del largo', 'De la raíz del largo', 'Del cuadrado del largo'],
        answer: 1,
        note: 'De la raíz: T = 2π · √(L / g). Por eso, para que tarde el doble hay que hacerlo cuatro veces más largo.',
      },
      {
        kind: 'question',
        text: 'En esa fórmula está la gravedad. ¿Qué podrías medir con un péndulo y un reloj?',
        options: ['El peso de la bola', 'La gravedad del sitio en el que estás', 'La hora'],
        answer: 1,
        note: 'Así se midió durante siglos: con un péndulo de largo conocido se despeja g. Hasta se notaba que en el ecuador tira un poco menos.',
      },
    ],
    next: 'Elige la gravedad de la Luna y repite las medidas: la forma de la curva es la misma, pero el número de delante es otro.',
  },
  {
    id: 'ohm-medido',
    category: 'measure',
    title: 'La resistencia misteriosa',
    summary: 'Medir tensión y corriente, y sacar de ahí la ley de Ohm.',
    setup: onTable(2, (b) => ohmCircuit(b, RESISTANCE, false)),
    steps: [
      {
        kind: 'question',
        text: 'El amperímetro está en medio del circuito: la corriente pasa por él. ¿Dónde hay que poner el voltímetro para medir la tensión de la resistencia?',
        options: ['También en medio', 'A sus dos lados, sin cortar nada'],
        answer: 1,
        note: 'La tensión es una diferencia entre dos puntos: se toca en los dos a la vez. La corriente es lo que pasa: hay que ponerse en su camino.',
      },
      {
        kind: 'task',
        text: 'Une con dos cables los bornes del voltímetro a los dos lados de la resistencia, y pulsa «Iniciar».',
        hint: 'Pulsa C, haz clic en un borne y después en el otro.',
        category: 'electricity',
        done: (context) => Math.abs(gauge(context, 'Voltímetro', 'voltage') ?? 0) > 1,
        note: 'Ya se ven las dos medidas. El voltímetro casi no deja pasar corriente, así que el circuito ni se entera.',
      },
      {
        kind: 'task',
        text: 'En el cuaderno (K) pon la tensión en horizontal y la corriente en vertical. Apunta tres medidas con tensiones distintas en la fuente.',
        hint: 'La tensión se cambia al seleccionar la fuente, en su inspector. Espera un momento y pulsa J.',
        done: (context) => ohmRows(context) >= ROWS,
        progress: (context) => [Math.min(ROWS, ohmRows(context)), ROWS],
        note: 'Los puntos están en una recta que pasa por el cero: el doble de tensión da el doble de corriente. Es la ley de Ohm, I = V / R.',
      },
      {
        kind: 'question',
        text: 'Divide la tensión entre la corriente en cualquiera de tus medidas. ¿Cuánto vale la resistencia misteriosa?',
        options: ['Unos 22 Ω', 'Unos 47 Ω', 'Unos 100 Ω'],
        answer: 1,
        note: 'R = V / I = 47 Ω, y sale lo mismo en todas las medidas. Eso es lo que hace que sea una ley.',
      },
    ],
    next: 'Cambia la resistencia por una bombilla y repite: al calentarse su filamento, no todas las cosas siguen una recta.',
  },
];
