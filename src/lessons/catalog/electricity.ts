import { quatFromEuler } from '@/core/math';
import { all, currentOf, isFullyWired, isStopped, wiredTerminals } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BATTERY = 'electric.battery';
const SWITCH = 'electric.switch';
const BULB = 'electric.bulb';
const RESISTOR = 'electric.resistor';
const LED = 'electronic.led';
const PRESENCE = 'automation.presence';
const RECEIVER = 'automation.receiver';

const WIRING =
  'Pulsa C, haz clic en un borne y después en el otro. Al acabar, elige «Seleccionar», arriba.';

const litBulbs = (context: LessonContext) =>
  all(context, BULB).filter((bulb) => context.lab.brightnessOf(bulb) > 0.8).length;

/** A que pasan por un LED encendido y sano; 0 si no hay ninguno. */
const ledCurrent = (context: LessonContext) =>
  Math.max(
    0,
    ...all(context, LED)
      .filter((led) => context.lab.brightnessOf(led) > 0.1 && !context.lab.isBroken(led.id))
      .map((led) => currentOf(context, led)),
  );

/** V con los que obedece el mando de la persiana. */
const DOOR_VOLTAGE = 7.2;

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
    id: 'puerta',
    category: 'automation',
    title: 'Una puerta que te ve',
    summary: 'Sensores: que una máquina reaccione sola.',
    setup: staged((stage) => {
      stage.hang('primitive.cylinder', [1.05, 0.5, 7], {
        name: 'Poste',
        anchored: true,
        materialId: 'steel',
        params: { radius: 0.08, height: 1 },
      });
      // Mira hacia +X: su rayo cruza por delante de la persiana.
      stage.hang(PRESENCE, [1.19, 0.85, 7], {
        anchored: true,
        params: { range: 5.5 },
        transform: { rotation: quatFromEuler(0, 0, -Math.PI / 2) },
      });
      stage.put(BATTERY, { x: 1.7, z: 6.2 });
      // De frente a quien mira hacia la persiana.
      stage.put(RECEIVER, { x: 2.5, z: 6.2, yaw: Math.PI });
    }),
    yaw: Math.PI,
    steps: [
      {
        kind: 'task',
        text: 'Junto a la persiana hay un sensor en un poste, una batería y el mando de la persiana. Únelos en un solo camino: del + al sensor, del sensor al mando y del mando al −.',
        hint: `${WIRING} Son tres cables, como con una bombilla y un interruptor. Si no llegas a un borne, acércate con la rueda del ratón.`,
        done: (context) => isFullyWired(context, [BATTERY, PRESENCE, RECEIVER]),
        progress: (context) => wiredTerminals(context, [BATTERY, PRESENCE, RECEIVER]),
        note: 'Es el circuito de la bombilla: el sensor hace de interruptor y el mando, de bombilla.',
      },
      {
        kind: 'question',
        text: '¿Cuándo dejará pasar corriente el sensor?',
        options: ['Siempre', 'Cuando algo corte su rayo', 'Cuando no haya nada delante'],
        answer: 1,
        note: 'Al cortarse el rayo, cierra el contacto. El rayo se ve rojo, y pasa a verde cuando detecta algo.',
      },
      {
        kind: 'task',
        text: 'Inicia, pasa a pie y camina hacia la persiana hasta cruzar el rayo.',
        hint: 'Tab cambia entre construir y explorar. La persiana es la puerta grande de la pared, la misma que has visto al empezar.',
        done: ({ lab, world }) =>
          Object.values(world.entities).some(
            ({ id, type }) =>
              type === RECEIVER && Math.abs(lab.readingOf(id)?.voltage ?? 0) > DOOR_VOLTAGE,
          ),
        note: 'Te ha visto y ha abierto. Algo que siente, algo que decide y algo que actúa: así funcionan los ascensores, los grifos automáticos y los robots.',
      },
      {
        kind: 'question',
        text: 'Al salir del rayo, la persiana se cierra enseguida. ¿Qué le falta para esperar unos segundos?',
        options: ['Más voltaje', 'Un cable más grueso', 'Algo con memoria y reloj'],
        answer: 2,
        note: 'Un microcontrolador: lee el sensor por una entrada y decide cuándo dar corriente por la salida.',
      },
    ],
    next: 'Pon un Microcontrolador entre el sensor y el mando, con la regla «Se apaga con retraso si…».',
  },
];
