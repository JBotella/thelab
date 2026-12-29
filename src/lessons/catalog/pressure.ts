import { syringe, waterInJar } from '@/experiments/gases';
import { ATMOSPHERE } from '@/systems/gases/pressure';
import { gauge, goodRows, named } from '../checks';
import { onTable } from '../stage';
import type { Lesson, LessonContext } from '../types';

const ROWS = 4;
/** mL que tiene la jeringa al taparla, con la presión del aire. */
const START = (Math.PI * 0.054 ** 2 * 0.5 * 0.97 * 1e6) / 2;
/** kPa que tocan a unos mL. */
const boyle = (ml: number) => ((ATMOSPHERE / 1000) * START) / ml;
const boyleRows = ({ notebook }: LessonContext) =>
  Math.max(
    goodRows(notebook, boyle, 0.05),
    goodRows(notebook, (y) => boyle(y), 0.05),
  );

const mixture = (context: LessonContext) => {
  const water = named(context, 'Agua');
  return (water && context.lab.mixtureOf(water)?.reading) ?? null;
};
const pressure = (context: LessonContext) => gauge(context, 'Campana', 'pressure') ?? 101;

export const pressures: readonly Lesson[] = [
  {
    id: 'boyle',
    category: 'gases',
    title: 'Apretar un gas',
    summary: 'La ley de Boyle, descubierta con una jeringa y el cuaderno.',
    setup: onTable(1.6, (b) => syringe(b, 0)),
    steps: [
      {
        kind: 'question',
        text: 'Esta jeringa está tapada y a medias, con aire normal: 101 kPa. Si aprietas hasta dejar el aire en la mitad de sitio, ¿qué presión marcará?',
        options: ['La mitad', 'La misma', 'El doble'],
        note: 'Apuntado. Vamos a verlo.',
      },
      {
        kind: 'task',
        text: 'Selecciona la jeringa y baja el émbolo del 50 al 25 %. Espera a que el gas se enfríe.',
        hint: 'El mando está en el inspector. A pie, mira la jeringa y gira la rueda.',
        done: (context) => {
          const [volume, kpa] = ['volume', 'pressure'].map((key) => gauge(context, 'Jeringa', key));
          return volume != null && volume < START * 0.52 && Math.abs(kpa! / 202.6 - 1) < 0.03;
        },
        note: 'El doble: 203 kPa. Las mismas moléculas en la mitad de sitio golpean las paredes el doble de veces.',
      },
      {
        kind: 'task',
        text: 'En el cuaderno (K) pon el volumen en horizontal y la presión en vertical. Apunta cuatro posiciones distintas del émbolo, esperando cada vez unos segundos.',
        hint: 'Prueba con 20, 40, 60 y 100 %. Se apunta con J.',
        done: (context) => boyleRows(context) >= ROWS,
        progress: (context) => [Math.min(ROWS, boyleRows(context)), ROWS],
        note: 'El cuaderno encuentra y = a / x: es la ley de Boyle. El número de arriba es P · V, y sale siempre el mismo.',
      },
      {
        kind: 'question',
        text: 'Una botella vacía y cerrada baja con un buzo a 10 m, donde la presión es el doble que arriba. ¿Qué le pasa al aire de dentro?',
        options: ['Ocupa la mitad y la botella se aplasta', 'Nada', 'Se sale por el tapón'],
        answer: 0,
        note: 'Se queda en la mitad. Por eso los buzos nunca aguantan la respiración al subir: el aire de sus pulmones crecería.',
      },
    ],
    next: 'Aprieta de golpe del 100 al 10 % y mira la temperatura: sube más de 100 grados. ¿De dónde ha salido ese calor?',
  },
  {
    id: 'hervir-frio',
    category: 'gases',
    title: 'Hervir sin fuego',
    summary: 'El agua no siempre hierve a 100 °C: depende de la presión.',
    setup: onTable(1.6, (b) => waterInJar(b, 0)),
    steps: [
      {
        kind: 'question',
        text: 'Dentro de la campana hay un vaso con agua a 20 °C. Vamos a sacar el aire. ¿Qué hará el agua?',
        options: ['Nada', 'Hervirá', 'Se congelará de golpe'],
        note: 'Apuntado. Casi nadie acierta.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y enciende la bomba de la campana. Espera a que salgan burbujas.',
        hint: 'Selecciona la campana: la bomba se enciende en el inspector. A pie, mírala y pulsa E.',
        done: (context) => pressure(context) < 3 && mixture(context)?.boiling === true,
        note: 'Hierve a 20 °C. Hervir es que el vapor consiga empujar al aire: si no hay aire que empujar, basta con muy poco calor.',
      },
      {
        kind: 'task',
        text: 'Déjala así y selecciona el vaso para ver su temperatura. Espera a que baje de 17 °C.',
        hint: 'No la calienta ni la enfría nadie. En la barra de arriba puedes ver el tiempo.',
        done: (context) => (mixture(context)?.temperature ?? 20) < 17,
        note: 'Se enfría sola. Para convertirse en vapor, el agua necesita calor, y lo saca de la que queda. Es lo que hace el sudor, y así enfría una nevera.',
      },
      {
        kind: 'question',
        text: 'En lo alto del Everest la presión es la tercera parte que en la playa. ¿Por qué cuesta cocer unos garbanzos allí?',
        options: [
          'Porque el fuego calienta menos',
          'Porque el agua hierve a unos 70 °C y no pasa de ahí',
          'Porque hace viento',
        ],
        answer: 1,
        note: 'El agua hierve a 71 °C, y de ahí no sube. En una olla exprés ocurre al revés: a 2 atmósferas hierve a 120 °C, y se cocina antes.',
      },
    ],
    next: 'Apaga la bomba: entra el aire y deja de hervir en el acto, aunque el agua esté casi igual.',
  },
];
