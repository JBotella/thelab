import { controlOf } from '@/systems/electricity/terminals';
import {
  all,
  BULB,
  isFullyWired,
  litBulbs,
  SCOPE,
  waveOf,
  wiredTerminals,
  WIRING,
} from '../checks';
import { staged, type Stage } from '../stage';
import type { Lesson } from '../types';

const ALTERNATOR = 'electric.alternator';
const DIODE = 'electronic.diode';
const CAPACITOR = 'electronic.capacitor';

/** Generador con el canal 1 de un osciloscopio ya conectado. */
function withScope(stage: Stage) {
  const source = stage.put(ALTERNATOR, { x: 1.3, z: 2.2 });
  const scope = stage.put(SCOPE, { x: 2.2, z: 1.2 });
  stage.join('wire', scope, '1+', source, 'a');
  stage.join('wire', scope, '1-', source, 'b');
  return { source, scope };
}

export const alternating: readonly Lesson[] = [
  {
    id: 'alterna',
    category: 'electricity',
    title: 'Corriente que va y viene',
    summary: 'La corriente alterna, a cámara lenta.',
    setup: staged((stage) => {
      withScope(stage);
      stage.put(BULB, { x: 2.8, z: 2.4 });
    }),
    steps: [
      {
        kind: 'task',
        text: 'El aparato naranja es un generador de corriente alterna. Conéctale la bombilla con dos cables.',
        hint: `${WIRING} Da igual qué borne vaya con cuál.`,
        done: (context) => isFullyWired(context, [BULB]),
        progress: (context) => wiredTerminals(context, [BULB]),
        note: 'La pantalla del fondo es un osciloscopio: dibuja la tensión del generador.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar». Mira la bombilla y la onda de la pantalla.',
        hint: 'Selecciona el osciloscopio para ver su pantalla en grande.',
        done: (context) => {
          const wave = waveOf(context, 0);
          return wave !== null && wave.max > 11 && wave.min < -11 && litBulbs(context) > 0;
        },
        note: 'La onda sube hasta 12 V, baja a cero y sigue hasta −12 V: la corriente va en un sentido, se para y vuelve en el otro.',
      },
      {
        kind: 'question',
        text: 'El generador va a 1 Hz: una ida y vuelta por segundo. ¿Cuántas veces por segundo se enciende la bombilla?',
        options: ['Una', 'Dos', 'Está siempre encendida'],
        answer: 1,
        note: 'Dos: una a la ida y otra a la vuelta. A la bombilla le da igual el sentido, y se apaga cada vez que la onda cruza el cero.',
      },
      {
        kind: 'task',
        text: 'La corriente de casa va a 50 Hz. Sube la frecuencia del generador hasta el máximo, 5 Hz.',
        hint: 'Selecciona el generador y mueve la Frecuencia en el inspector. No hace falta parar.',
        done: (context) =>
          context.lab.phase === 'running' &&
          all(context, ALTERNATOR).some((source) => controlOf(context.world, source) >= 5),
        note: 'Parpadea diez veces por segundo. En casa son cien: demasiado rápido para que el ojo lo note.',
      },
      {
        kind: 'question',
        text: 'Si en vez de la bombilla hubiera un motor de juguete, de los de pila, ¿qué haría?',
        options: ['Giraría el doble de rápido', 'Iría y vendría', 'Giraría igual'],
        answer: 1,
        note: 'Cambiaría de sentido con cada media onda. Por eso muchos aparatos necesitan convertir la alterna en continua.',
      },
    ],
    next: 'Cambia la bombilla por un Motor de 12 V y compruébalo. O pon una Bobina en medio y sube la frecuencia.',
  },
  {
    id: 'rectificar',
    category: 'electronics',
    title: 'De alterna a continua',
    summary: 'Lo que hay dentro de un cargador: diodo y condensador.',
    setup: staged((stage) => {
      const { source, scope } = withScope(stage);
      const bulb = stage.put(BULB, { x: 3.2, z: 2 });
      stage.put(DIODE, { x: 2.2, z: 2.2 });
      stage.put(CAPACITOR, { x: 3.2, z: 2.9 }, { params: { capacitance: 500 } });
      stage.join('wire', bulb, 'b', source, 'b');
      stage.join('wire', scope, '2+', bulb, 'a');
      stage.join('wire', scope, '2-', bulb, 'b');
    }),
    steps: [
      {
        kind: 'task',
        text: 'Cierra el circuito con el diodo, la pieza negra: del borne izquierdo del generador al + del diodo, y de su − al borne izquierdo de la bombilla.',
        hint: `${WIRING} El + del diodo es el rojo.`,
        done: (context) => isFullyWired(context, [DIODE]),
        progress: (context) => wiredTerminals(context, [DIODE]),
        note: 'El canal amarillo del osciloscopio mide el generador. El azul, la bombilla.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y compara las dos ondas.',
        hint: 'Selecciona el osciloscopio. Si la azul va por debajo del cero, el diodo está al revés.',
        done: (context) => {
          const wave = waveOf(context, 1);
          return wave !== null && wave.max > 10 && wave.min > -1;
        },
        note: 'El diodo solo deja pasar la corriente en un sentido: de la onda quedan las mitades de arriba. La bombilla ya solo se enciende una vez por segundo.',
      },
      {
        kind: 'question',
        text: 'El bote naranja es un condensador: guarda carga y la devuelve. ¿Qué hará con la onda si se une a los dos bornes de la bombilla?',
        options: ['Rellenar los huecos', 'Hacerla más alta', 'Darle la vuelta'],
        note: 'Apuntado. Vamos a verlo.',
      },
      {
        kind: 'task',
        text: 'Detén la simulación y une el condensador a la bombilla: su + al borne izquierdo, el del diodo, y su − al otro. Inicia otra vez.',
        hint: 'Son dos cables. El + del condensador va al borne de la bombilla al que llega el diodo.',
        done: (context) => (waveOf(context, 1)?.min ?? 0) > 6,
        note: 'Los huecos se rellenan: el condensador se carga en cada cresta y alimenta la bombilla hasta la siguiente. Casi es corriente continua.',
      },
      {
        kind: 'question',
        text: 'La corriente de casa da 50 ondas por segundo en vez de una. ¿Qué condensador hará falta?',
        options: ['Uno mucho mayor', 'Uno mucho menor', 'El mismo'],
        answer: 1,
        note: 'Mucho menor: entre cresta y cresta pasan 20 milésimas, y hay poco hueco que rellenar. Por eso un cargador cabe en la mano.',
      },
    ],
    next: 'Sube la frecuencia a 5 Hz y mira cómo se alisa la onda. Con cuatro diodos en puente se aprovechan también las mitades de abajo.',
  },
];
