import {
  all,
  BULB,
  currentOf,
  isFullyWired,
  isStopped,
  litBulbs,
  wiredTerminals,
  WIRING,
} from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BATTERY = 'electric.battery';
const SWITCH = 'electric.switch';
const RESISTOR = 'electric.resistor';
const LED = 'electronic.led';
const FUSE = 'electric.fuse';

/** A que pasan por un LED encendido y sano; 0 si no hay ninguno. */
const ledCurrent = (context: LessonContext) =>
  Math.max(
    0,
    ...all(context, LED)
      .filter((led) => context.lab.brightnessOf(led) > 0.1 && !context.lab.isBroken(led.id))
      .map((led) => currentOf(context, led)),
  );

export const electricity: readonly Lesson[] = [
  {
    id: 'circuito',
    category: 'electricity',
    title: 'Enciende una bombilla',
    summary: 'Qué es un circuito cerrado, y cómo se conecta en paralelo.',
    setup: staged((stage) => {
      stage.put(BATTERY, { x: 2, z: 2.6 });
      stage.put(SWITCH, { x: 2.9, z: 2.1 });
      stage.put(BULB, { x: 2, z: 1.5 });
    }),
    steps: [
      {
        kind: 'task',
        text: 'Haz un camino de ida y vuelta con tres cables: del + de la batería al interruptor, del interruptor a la bombilla, y de la bombilla al −.',
        hint: `${WIRING} El + de la batería es el borne rojo.`,
        done: (context) => isFullyWired(context, [BATTERY, SWITCH, BULB]),
        progress: (context) => wiredTerminals(context, [BATTERY, SWITCH, BULB]),
        note: 'El camino está hecho, pero el interruptor lo mantiene cortado.',
      },
      {
        kind: 'task',
        text: 'Inicia la simulación y enciende el interruptor.',
        hint: 'Selecciónalo y pulsa «Encender interruptor» en el inspector, o acércate a pie y pulsa E. Si no luce, revisa que cada cable vaya de una pieza a la siguiente.',
        done: (context) => litBulbs(context) >= 1,
        note: 'Con el camino cerrado, la batería empuja la corriente: 20 W a 12 V son 1,7 A. Selecciona la bombilla para verlo.',
      },
      {
        kind: 'question',
        text: 'Si quitas el cable que vuelve al −, pero dejas los demás, ¿qué pasa?',
        options: ['Sigue luciendo', 'Luce la mitad', 'Se apaga'],
        answer: 2,
        note: 'Se apaga. La corriente no se queda en la bombilla: la atraviesa y vuelve a la batería. Sin vuelta no hay corriente.',
      },
      {
        kind: 'task',
        text: 'Añade otra bombilla que luzca igual que la primera.',
        hint: 'Detén la simulación. Pon la nueva y une sus dos bornes con los dos de la primera, uno con uno. Después, inicia.',
        category: 'electricity',
        done: (context) => litBulbs(context) >= 2,
        note: 'Eso es conectar en paralelo: cada una recibe los 12 V completos, y la batería da el doble de corriente. Así están las luces de una casa.',
      },
    ],
    next: 'Ponlas ahora en serie, una detrás de otra en el mismo camino. Se reparten los 12 V y lucen mucho menos.',
  },
  {
    id: 'led',
    category: 'electronics',
    title: 'El LED que se quema',
    summary: 'Para qué sirve una resistencia, con la ley de Ohm.',
    setup: staged((stage) => {
      const battery = stage.put(BATTERY, { x: 2, z: 2.6 });
      const toggle = stage.put(SWITCH, { x: 2.9, z: 2.1 });
      const led = stage.put(LED, { x: 2, z: 1.5 });
      stage.join('wire', battery, '+', toggle, 'a');
      stage.join('wire', toggle, 'b', led, '+');
      stage.join('wire', led, '-', battery, '-');
    }),
    steps: [
      {
        kind: 'task',
        text: 'Este LED está conectado directamente a una batería de 12 V. Inicia y enciende el interruptor.',
        hint: 'Selecciona el interruptor y pulsa «Encender interruptor», o acércate a pie y pulsa E.',
        done: (context) => all(context, LED).some(({ id }) => context.lab.isBroken(id)),
        note: 'Se ha quemado. A un LED le bastan 3 V: con 12 y nada que la frene, la corriente se dispara.',
      },
      {
        kind: 'task',
        text: 'Detén la simulación, que lo deja como nuevo, y pon una Resistencia en medio de uno de los cables.',
        hint: 'Selecciona el LED y, en Uniones, quita con la papelera el cable que va a la batería. Después une el LED con la resistencia, y la resistencia con la batería.',
        category: 'electricity',
        done: (context) => isStopped(context) && isFullyWired(context, [RESISTOR, LED, BATTERY]),
        progress: (context) => wiredTerminals(context, [RESISTOR, LED, BATTERY]),
        note: 'La resistencia frena la corriente. Se queda con los voltios que al LED le sobran.',
      },
      {
        kind: 'task',
        text: 'Inicia otra vez, con el interruptor encendido.',
        hint: 'Si se vuelve a quemar, queda algún cable que se salta la resistencia.',
        done: (context) => ledCurrent(context) > 0,
        note: 'Ahora luce y aguanta.',
      },
      {
        kind: 'question',
        text: 'A la resistencia le tocan 12 − 3 = 9 V, y es de 10 Ω. ¿Cuánta corriente pasa? Recuerda: I = V / R.',
        options: ['0,9 A', '90 A', '1,2 A'],
        answer: 0,
        note: 'I = 9 / 10 = 0,9 A. El LED aguanta 1 A: va justo, pero bien.',
      },
      {
        kind: 'task',
        text: 'Haz que pase la mitad de corriente, para que el LED trabaje descansado.',
        hint: 'Con el doble de ohmios pasa la mitad de corriente. Detén, selecciona la resistencia, ponle 20 Ω e inicia.',
        done: (context) => ledCurrent(context) > 0 && ledCurrent(context) < 0.5,
        note: 'Con 20 Ω pasan 0,45 A y luce la mitad. Cualquier aparato con un LED lleva algo que limita su corriente.',
      },
    ],
    next: 'Da la vuelta al LED, cambiando sus dos cables. No luce ni se quema: solo conduce en un sentido.',
  },
  {
    id: 'fusible',
    category: 'electricity',
    title: 'El que se sacrifica',
    summary: 'Qué es un cortocircuito, y para qué sirve un fusible.',
    setup: staged((stage) => {
      const battery = stage.put(BATTERY, { x: 1.4, z: 2.2 });
      const fuse = stage.put(FUSE, { x: 2.1, z: 1.5 });
      const bulb = stage.put(BULB, { x: 2.9, z: 2.1 }, { params: { radius: 0.18 } });
      stage.join('wire', battery, '+', fuse, 'a');
      stage.join('wire', fuse, 'b', bulb, 'a');
      stage.join('wire', bulb, 'b', battery, '-');
    }),
    steps: [
      {
        kind: 'task',
        text: 'Este circuito ya está terminado: batería, fusible y bombilla. Pulsa «Iniciar».',
        hint: 'También vale la tecla P.',
        done: (context) => litBulbs(context) > 0,
        note: 'Pasan 1,7 A. El fusible, la pieza blanca, aguanta hasta 10 A: ni se entera.',
      },
      {
        kind: 'question',
        text: 'Vamos a unir con un cable los dos bornes de la bombilla. ¿Qué pasará?',
        options: ['Lucirá más', 'Se fundirá la bombilla', 'Se fundirá el fusible'],
        note: 'Apuntado. Se llama cortocircuito. Hazlo aquí, nunca en casa.',
      },
      {
        kind: 'task',
        text: 'Detén la simulación, une con un cable los dos bornes de la bombilla e inicia otra vez.',
        hint: WIRING,
        done: (context) => all(context, FUSE).some(({ id }) => context.lab.isBroken(id)),
        note: 'La corriente va por el camino fácil y, sin nada que la frene, sube a cientos de amperios. El fusible se ha fundido y ha cortado el circuito.',
      },
      {
        kind: 'task',
        text: 'Detén la simulación, quita el cable que sobra e inicia otra vez.',
        hint: 'Selecciona la bombilla. En «Uniones», quita con la papelera el «Cable: Bombilla», el que va de ella a ella misma. Al detener, el fusible vuelve a estar nuevo.',
        done: (context) =>
          litBulbs(context) > 0 && all(context, FUSE).some(({ id }) => !context.lab.isBroken(id)),
        note: 'Todo vuelve a funcionar: lo único que se había roto era el fusible, que es lo más barato.',
      },
      {
        kind: 'question',
        text: '¿Qué fusible pondrías en un circuito que gasta 2 A?',
        options: ['De 1 A', 'De 3 A', 'De 100 A'],
        answer: 1,
        note: 'Uno algo mayor que lo normal. El de 1 A saltaría siempre, y el de 100 A dejaría arder los cables antes de fundirse.',
      },
    ],
    next: 'Quita el fusible, repite el cortocircuito y mira qué se funde ahora.',
  },
];
