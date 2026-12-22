import { quatFromEuler } from '@/core/math';
import { DEFAULT_PROGRAM, type RuleMode } from '@/entities/program';
import { all, BULB, isFullyWired, litBulbs, wiredTerminals, WIRING } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BATTERY = 'electric.battery';
const PRESENCE = 'automation.presence';
const RECEIVER = 'automation.receiver';
const BUTTON = 'automation.button';
const CONTROLLER = 'automation.controller';

/** V con los que obedece el mando de la persiana. */
const DOOR_VOLTAGE = 7.2;

/** El microcontrolador tiene algo conectado en ese borne. */
const uses = (context: LessonContext, terminal: string) =>
  Object.values(context.world.connections).some(({ a, b, terminals }) =>
    [a, b].some(
      (id, i) =>
        id !== null &&
        context.world.entities[id]?.type === CONTROLLER &&
        terminals?.[i] === terminal,
    ),
  );

/** La entrada E1 tiene corriente: alguien aprieta el pulsador. */
const isPressed = (context: LessonContext) =>
  all(context, CONTROLLER).some(({ id }) => context.lab.readingOf(id)?.signals?.[0] ?? false);

/** Luz encendida sin apretar nada, gracias a esa regla de la salida S1. */
const staysOn = (context: LessonContext, mode: RuleMode) =>
  litBulbs(context) > 0 &&
  !isPressed(context) &&
  all(context, CONTROLLER).some(
    ({ id }) => (context.world.programs[id] ?? DEFAULT_PROGRAM)[0]?.mode === mode,
  );

export const automation: readonly Lesson[] = [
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
        hint: 'La tecla Tab cambia entre construir y explorar. La persiana es la puerta grande de la pared, la misma que has visto al empezar.',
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
  {
    id: 'escalera',
    category: 'automation',
    title: 'La luz de la escalera',
    summary: 'Programar un microcontrolador: leer, decidir y actuar.',
    setup: staged((stage) => {
      const battery = stage.put(BATTERY, { x: 1.4, z: 2.6 });
      const controller = stage.put(CONTROLLER, { x: 2.3, z: 2 });
      const bulb = stage.put(BULB, { x: 3.1, z: 2.5 });
      stage.put(BUTTON, { x: 2.3, z: 1.3 });
      stage.join('wire', battery, '+', controller, '+');
      stage.join('wire', battery, '-', controller, '-');
      stage.join('wire', bulb, 'b', controller, '-');
    }),
    steps: [
      {
        kind: 'task',
        text: 'La placa verde es un microcontrolador. Ponle tres cables: del + de la batería al pulsador, del pulsador a E1, y de S1 a la bombilla.',
        hint: `${WIRING} Al acercar el ratón a un borne se ve su nombre.`,
        done: (context) =>
          isFullyWired(context, [BUTTON, BULB]) && uses(context, 'E1') && uses(context, 'S1'),
        progress: (context) => wiredTerminals(context, [BUTTON, BULB]),
        note: 'E1 es una entrada: por ahí lee. S1 es una salida: por ahí actúa. El resto ya estaba conectado.',
      },
      {
        kind: 'task',
        text: 'Inicia la simulación y mantén apretado el pulsador.',
        hint: 'Selecciónalo y mantén «Pulsar» en el inspector, o acércate a pie y mantén E. Si no luce, revisa los cables.',
        done: (context) => litBulbs(context) > 0 && isPressed(context),
        note: 'Al soltarlo se apaga. De fábrica, la placa copia en cada salida lo que ve en su entrada.',
      },
      {
        kind: 'task',
        text: 'En una escalera la luz debe durar un rato. Selecciona la placa y elige en la salida S1 «Se apaga con retraso si…», con 5 segundos. Después, pulsa y suelta.',
        hint: 'El programa está en el inspector, y se puede cambiar en marcha. La condición ya está puesta: E1 encendida.',
        done: (context) => staysOn(context, 'hold'),
        note: 'Ya no la aprieta nadie y sigue encendida. La placa tiene reloj: cuenta el tiempo desde que sueltas.',
      },
      {
        kind: 'task',
        text: 'Ahora, que una pulsación la encienda y otra la apague. Elige «Cambia cada vez que…» y púlsalo.',
        hint: 'Si la bombilla estaba encendida, la primera pulsación la apaga: pulsa otra vez.',
        done: (context) => staysOn(context, 'toggle'),
        note: 'La placa también tiene memoria: recuerda si estaba encendida. Has cambiado cómo funciona sin mover un solo cable.',
      },
      {
        kind: 'question',
        text: '¿Qué hace sin parar un programa como este, muchas veces por segundo?',
        options: [
          'Leer, decidir y actuar',
          'Esperar a que alguien lo encienda',
          'Guardar electricidad',
        ],
        answer: 0,
        note: 'Leer sus entradas, decidir con sus reglas y actuar con sus salidas. Es lo mismo en un ascensor, una lavadora o un robot.',
      },
    ],
    next: 'Añade otra bombilla en S2 que parpadee mientras S1 esté apagada, para encontrar el pulsador a oscuras.',
  },
];
