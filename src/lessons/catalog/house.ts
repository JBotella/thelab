import { rulesOf } from '@/entities/simulation';
import { weatherOf } from '@/entities/weather';
import { gauge, isFullyWired, WIRING } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const isRunning = ({ lab }: LessonContext) => lab.phase === 'running';
const rules = ({ world }: LessonContext) => rulesOf(world.simulation);
const TURBINE = 'electric.turbine';
const BATTERY = 'electric.battery';
const METER = 'Vatímetro';
const VANE = 'Anemómetro';
const power = (context: LessonContext) => gauge(context, METER, 'power') ?? 0;

/** Un aerogenerador de los que se orientan solos, medido con la pinza y el anemómetro. */
export const turbine: Lesson = {
  id: 'aerogenerador',
  category: 'electricity',
  title: 'Seguir al viento',
  summary: 'Qué hace un aerogenerador cuando el viento es poco, cambia o es demasiado.',
  openDoor: true,
  rules: { wind: 3 },
  setup: staged((stage) => {
    stage.put(TURBINE, { x: 29, z: 17 });
    stage.put(BATTERY, { x: 30.6, z: 18 }, { params: { charge: 20 } });
    stage.put('measure.clamp', { x: 28.2, z: 18 }, { name: METER });
    stage.put('measure.anemometer', { x: 26.6, z: 18 }, { name: VANE });
  }),
  steps: [
    {
      kind: 'task',
      text: 'Une el aerogenerador a la batería, + con + y − con −, y pulsa «Iniciar».',
      hint: `Sus bornes están en la caja del pie. ${WIRING}`,
      done: (context) =>
        isRunning(context) && isFullyWired(context, [TURBINE, BATTERY]) && power(context) > 15,
      note: 'Mira el vatímetro: la pinza se ha enganchado sola al cable. Con 3 m/s da unos 30 W, lo que una bombilla pequeña.',
    },
    {
      kind: 'question',
      text: 'Si le pones palas el doble de largas, ¿cuánta más potencia dará?',
      options: ['El doble', 'Cuatro veces más', 'Ocho veces más'],
      answer: 1,
      note: 'Recoge el viento de un círculo, y con el doble de radio el círculo es cuatro veces mayor. Vamos a verlo.',
    },
    {
      kind: 'task',
      text: 'Pon palas de 2,4 m, sin tocar el viento, y mira el vatímetro.',
      hint: 'Selecciona el aerogenerador: «Largo de las palas» está en el inspector. Tarda unos segundos en coger velocidad.',
      done: (context) => rules(context).wind <= 3.5 && power(context) > 90,
      note: 'De 30 a casi 120 W con el mismo viento. Los del mar tienen palas de más de 100 m.',
    },
    {
      kind: 'task',
      text: 'En «Clima y luces», sube «Cambios del viento» al 100 % y espera a que gire.',
      hint: 'Se abre con la tecla N. Fíjate en la manga, en la veleta del anemómetro y en la cola del aerogenerador.',
      done: (context) => {
        const from = gauge(context, VANE, 'from');
        return rules(context).gusts >= 0.8 && from !== null && Math.abs(from - 180) > 20;
      },
      note: 'La cola hace de veleta: el viento la empuja hasta que las palas quedan de cara. Los grandes lo hacen con un motor.',
    },
    {
      kind: 'question',
      text: '¿Qué hace un aerogenerador en un temporal?',
      options: ['Da más que nunca', 'Se frena y deja de dar', 'Se da la vuelta'],
      note: 'Apuntado. Compruébalo.',
    },
    {
      kind: 'task',
      text: 'Baja los cambios a cero, sube el viento a 25 m/s y mira qué pasa.',
      hint: 'Espera unos segundos a que se pare.',
      done: (context) => isRunning(context) && rules(context).wind > 20 && power(context) < 5,
      note: 'Se ha parado. Con tanto viento las palas se romperían, así que frena y espera a que amaine.',
    },
  ],
  next: 'Vuelve a 7 m/s con cambios y apunta la potencia en el cuaderno (K) durante un minuto. ¿Se parece a la que da con viento constante?',
};

const BOARD = 'Cuadro';
const board = (context: LessonContext, key: string) => gauge(context, BOARD, key) ?? 0;

/** Lo que se produce, lo que se gasta y lo que se guarda. */
export const house: Lesson = {
  id: 'casa',
  category: 'electricity',
  title: 'Una casa con su propia luz',
  summary: 'Producir, gastar y guardar: lo que hace un cuadro eléctrico.',
  openDoor: true,
  rules: { wind: 6 },
  setup: staged((stage) => {
    const main = stage.put('electric.switchboard', { x: 28, z: 19 }, { name: BOARD });
    const battery = stage.put(
      BATTERY,
      { x: 29.4, z: 19 },
      { params: { capacity: 0.5, charge: 35 } },
    );
    const panel = stage.put('electric.solar', { x: 26.2, z: 19 }, { name: 'Placa' });
    const lamp = stage.put(
      'electric.bulb',
      { x: 27, z: 20.6 },
      { name: 'Luz', params: { power: 60 } },
    );
    const extra = stage.put(
      'electric.bulb',
      { x: 29, z: 20.6 },
      { name: 'Foco del jardín', params: { power: 100 } },
    );
    stage.put(TURBINE, { x: 31, z: 16 });
    for (const [piece, port] of [
      [battery, 'battery'],
      [panel, 'sun'],
    ] as const) {
      stage.join('wire', piece, '+', main, `${port}+`);
      stage.join('wire', piece, '-', main, `${port}-`);
    }
    for (const [bulb, port] of [
      [lamp, 'out1'],
      [extra, 'out3'],
    ] as const) {
      stage.join('wire', main, `${port}+`, bulb, 'a');
      stage.join('wire', bulb, 'b', main, `${port}-`);
    }
  }),
  steps: [
    {
      kind: 'task',
      text: 'Pulsa «Iniciar» y mira la pantalla del cuadro: lo que se produce, lo que se gasta y la batería.',
      hint: 'La luz está en la salida 1, y el foco del jardín, en la 3.',
      done: (context) => isRunning(context) && board(context, 'spent') > 120,
      note: 'Se gastan unos 160 W y la placa da menos de 60. Los 100 que faltan salen de la batería.',
    },
    {
      kind: 'question',
      text: 'A la batería le quedan unos 2 Wh, y le faltan 100 W. ¿Cuánto durará?',
      options: ['Poco más de un minuto', 'Un cuarto de hora', 'Dos horas'],
      answer: 0,
      note: '2 Wh son 100 W durante 0,02 horas: 72 segundos. Los vatios dicen lo deprisa que se gasta; los Wh, cuánto hay.',
    },
    {
      kind: 'task',
      text: 'Espera sin tocar nada. ¿Qué hace el cuadro cuando queda poca batería?',
      hint: 'Pasa al bajar del 20 %.',
      done: (context) =>
        isRunning(context) && board(context, 'level') < 30 && board(context, 'spent') < 80,
      note: 'Ha cortado el jardín para que la casa siga con luz. Por eso lo importante va en la salida 1.',
    },
    {
      kind: 'task',
      text: 'Une el aerogenerador a la entrada «Viento» del cuadro, y haz que produzca más de lo que se gasta.',
      hint: WIRING,
      done: (context) =>
        isRunning(context) && board(context, 'made') > Math.max(100, board(context, 'spent')),
      note: 'Ahora sobra, y lo que sobra carga la batería. Al pasar del 30 %, el cuadro vuelve a dar luz al jardín.',
    },
    {
      kind: 'question',
      text: '¿De dónde saldrá la luz de noche, si no hay viento?',
      options: ['De la placa', 'De la batería', 'De ningún sitio'],
      answer: 1,
      note: 'La batería no crea energía: guarda la que sobró de día.',
    },
    {
      kind: 'task',
      text: 'Compruébalo: en «Clima y luces», pon las 23:00 y el viento en calma.',
      hint: 'Si la batería se había quedado baja, déjala cargar antes un poco.',
      done: (context) =>
        isRunning(context) &&
        weatherOf(rules(context)).dark &&
        rules(context).wind === 0 &&
        board(context, 'made') < 2 &&
        board(context, 'spent') > 40,
      note: 'Luz sin sol y sin viento, hasta que se gaste. Para toda una noche hace falta una batería mucho mayor.',
    },
  ],
  next: 'Haz el reto «Un día entero con luz»: el día pasa solo, y la luz no puede apagarse.',
};
