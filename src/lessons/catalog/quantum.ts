import { counting, photocell } from '@/experiments/quantum';
import { gauge, named } from '../checks';
import { onTable } from '../stage';
import type { Lesson, LessonContext } from '../types';

const age = (context: LessonContext) => gauge(context, 'Fuente', 'age') ?? 0;
const cell = (context: LessonContext, key: string) => gauge(context, 'Célula', key) ?? 0;
const setting = (context: LessonContext, key: string) => named(context, 'Célula')?.params[key] ?? 0;

export const tiny: readonly Lesson[] = [
  {
    id: 'vida-media',
    category: 'quantum',
    title: 'La mitad de la mitad',
    summary: 'Cómo se gasta un material radiactivo, y por qué sirve de reloj.',
    setup: onTable(1.6, (b) => counting(b, -0.1, 3, 0.05)),
    steps: [
      {
        kind: 'question',
        text: 'El contador oye los átomos que se rompen. En 70 segundos marcará la mitad que ahora. ¿Y cuando pasen otros 70?',
        options: ['Cero', 'La cuarta parte', 'La mitad: no cambia más'],
        note: 'Apuntado. Vamos a contarlos.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y mira diez segundos el contador: apunta cuántos por segundo marca.',
        hint: 'Si quieres volver a empezar, mira la fuente a pie y pulsa E: prepara una nueva.',
        done: (context) => age(context) >= 10,
        note: 'El número no para quieto: cada átomo se rompe cuando quiere. Pero de media se sabe muy bien.',
      },
      {
        kind: 'task',
        text: 'Espera a que pasen 140 segundos y compara. Mientras, puedes mirar la ficha del contador con H.',
        hint: 'El tiempo sale en el inspector de la fuente.',
        done: (context) => age(context) >= 140,
        progress: (context) => [Math.min(140, Math.floor(age(context))), 140],
        note: 'La cuarta parte: primero la mitad, y luego la mitad de la mitad. Nunca llega del todo a cero.',
      },
      {
        kind: 'question',
        text: 'El carbono-14 tarda 5730 años en quedarse en la mitad. A un hueso le queda la cuarta parte. ¿Cuántos años tiene?',
        options: ['Unos 2900', 'Unos 5700', 'Unos 11 500'],
        answer: 2,
        note: 'Dos vidas medias: 11 460 años. Así se fechan las momias, las cuevas pintadas y los mamuts.',
      },
    ],
    next: 'Pon una pantalla de aluminio de 5 mm entre la fuente y el contador: los beta no pasan, y solo queda el ruido de fondo.',
  },
  {
    id: 'granos-de-luz',
    category: 'quantum',
    title: 'La luz va en granos',
    summary: 'El experimento por el que Einstein ganó el Nobel.',
    setup: onTable(1.4, (b) => photocell(b)),
    steps: [
      {
        kind: 'question',
        text: 'Una luz roja da en una placa de cesio y no arranca ningún electrón. ¿Qué harías para que salieran?',
        options: ['Poner mucha más luz roja', 'Cambiar el color', 'Esperar más tiempo'],
        note: 'Apuntado. Vamos a probarlo todo.',
      },
      {
        kind: 'task',
        text: 'Selecciona la célula y sube el brillo al 100 %, sin cambiar el color.',
        hint: 'El brillo está en el inspector.',
        done: (context) => setting(context, 'light') >= 99 && cell(context, 'wave') >= 600,
        note: 'Nada. Con el doble de luz, o con mil veces más, tampoco. Para los físicos de 1900 no tenía sentido.',
      },
      {
        kind: 'task',
        text: 'Baja el brillo al 10 % y cambia el color poco a poco hacia el violeta, hasta que pase corriente.',
        hint: 'Con el mando «Color de la luz». Empieza cerca de los 590 nm.',
        done: (context) => setting(context, 'light') <= 10 && cell(context, 'current') > 0,
        note: 'Con poquísima luz ya salen. Lo que cuenta es la energía de cada grano, y la da el color.',
      },
      {
        kind: 'question',
        text: 'A cada electrón le cuesta 2,1 eV salir del cesio. Si le llega un fotón de 3 eV, ¿con cuánta energía sale?',
        options: ['Con 0,9 eV', 'Con 3 eV', 'Con 5,1 eV'],
        answer: 0,
        note: 'Lo que sobra: 3 − 2,1. Un fotón, un electrón. Las placas solares hacen lo mismo con la luz del Sol.',
      },
      {
        kind: 'task',
        text: 'Pon cobre y busca con qué luz suelta electrones.',
        hint: 'Le cuesta 4,65 eV: más de lo que tiene cualquier luz que se vea.',
        done: (context) => setting(context, 'metal') === 3 && cell(context, 'current') > 0,
        note: 'Hace falta ultravioleta, por debajo de 267 nm. Es la misma que quema la piel, porque cada grano pega más fuerte.',
      },
    ],
    next: 'En la mesa de física moderna está la doble rendija: ahí se ve que esos granos también se comportan como olas.',
  },
];
