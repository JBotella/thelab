import { quatFromEuler } from '@/core/math';
import { rulesOf } from '@/entities/simulation';
import { weatherOf } from '@/entities/weather';
import { all, BULB, named, isFullyWired, litBulbs, spinOf, WIRING } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const SOLAR = 'electric.solar';
const BATTERY = 'electric.battery';
const BLADES = 'mechanics.blades';

const isNight = ({ world }: LessonContext) => weatherOf(rulesOf(world.simulation)).dark;
const isRunning = ({ lab }: LessonContext) => lab.phase === 'running';
const windOf = ({ world }: LessonContext) => rulesOf(world.simulation).wind;

const chargeOf = (context: LessonContext) => {
  const [battery] = all(context, BATTERY);
  return (battery && context.lab.readingOf(battery.id)?.charge) ?? 0;
};

export const sunlight: Lesson = {
  id: 'sol',
  category: 'electricity',
  title: 'Luz para la noche',
  summary: 'Una placa solar da luz de día. Con una batería, también de noche.',
  setup: staged((stage) => {
    // Justo donde da el sol que entra por el lucernario.
    const table = stage.hang('primitive.box', [3, 0.24, 1], {
      name: 'Mesa',
      materialId: 'wood',
      anchored: true,
      params: { width: 1, height: 0.48, depth: 0.7 },
    });
    stage.put(SOLAR, { on: table, y: 0.48 });
    stage.put(BULB, { x: 1.6, z: 1.4 }, { params: { power: 40 } });
    stage.put(BATTERY, { x: 1.6, z: 2.4 }, { params: { capacity: 0.03, charge: 10 } });
  }),
  steps: [
    {
      kind: 'task',
      text: 'Une con cables la placa solar y la bombilla, cerrando el circuito, y pulsa «Iniciar». La batería, todavía no.',
      hint: WIRING,
      category: 'electricity',
      done: (context) => isRunning(context) && !isNight(context) && litBulbs(context) > 0,
      note: 'La luz arranca electrones del silicio y los hace circular. Sin nada que se mueva ni se gaste.',
    },
    {
      kind: 'question',
      text: 'La placa recibe unos 365 W de luz del sol. ¿Cuánto da como mucho en electricidad?',
      options: ['Todo: 365 W', 'La mitad', 'Una quinta parte: unos 73 W'],
      answer: 2,
      note: 'Aprovecha un 20 %, como las de los tejados. Casi todo lo demás la calienta.',
    },
    {
      kind: 'task',
      text: 'Haz que sea de noche: abre «Clima y luces» y elige «Noche».',
      hint: 'Se abre con la nube de arriba o con la tecla N.',
      done: (context) => isRunning(context) && isNight(context) && litBulbs(context) === 0,
      note: 'Sin luz no hay corriente. Y justo de noche es cuando hace falta la bombilla.',
    },
    {
      kind: 'task',
      text: 'Detén, elige «Despejado» para que vuelva a ser de día y une la batería a la bombilla, + con el + de la placa y − con el −. Inicia y espera a que pase del 30 %.',
      hint: 'La batería va en paralelo: del + de la batería al borne de la bombilla que va al + de la placa. Selecciónala para ver su carga.',
      category: 'electricity',
      done: (context) =>
        isRunning(context) && isFullyWired(context, [BATTERY]) && chargeOf(context) > 0.3,
      note: 'De día, la placa da más de lo que gasta la bombilla. Lo que sobra entra en la batería y se guarda.',
    },
    {
      kind: 'task',
      text: 'Sin detener nada, vuelve a hacer que sea de noche.',
      hint: 'Elige «Noche» en «Clima y luces». Si la batería ya se ha gastado, vuelve a «Despejado» para cargarla otra vez.',
      done: (context) => isRunning(context) && isNight(context) && litBulbs(context) > 0,
      note: 'Sigue encendida: ahora la batería devuelve lo que guardó. Es pequeña, y dura unos segundos.',
    },
  ],
  next: 'Inclina la placa hasta que mire al sol y mira la luz que recibe. ¿Y si haces sombra con el cuerpo?',
};

export const windmill: Lesson = {
  id: 'viento',
  category: 'electricity',
  title: 'Electricidad del viento',
  summary: 'Un aerogenerador: por qué se ponen donde más sopla.',
  openDoor: true,
  setup: staged((stage) => {
    const [x, z] = [2.6, 1.6];
    const facing = { rotation: quatFromEuler(Math.PI / 2, 0, 0) };
    stage.hang('primitive.box', [x, 0.8, z - 0.3], {
      name: 'Torre',
      materialId: 'concrete',
      anchored: true,
      params: { width: 0.2, height: 1.6, depth: 0.2 },
    });
    const motor = stage.hang('motor.electric', [x, 1.4, z], {
      name: 'Generador',
      anchored: true,
      transform: facing,
    });
    const blades = stage.hang(BLADES, [x, 1.4, z + 0.28], { transform: facing });
    stage.link('hinge', blades, motor);
    const bulb = stage.put(BULB, { x: 1.4, z: 2.6 });
    stage.join('wire', motor, '+', bulb, 'a');
    stage.join('wire', bulb, 'b', motor, '-');
  }),
  steps: [
    {
      kind: 'task',
      text: 'Pulsa «Iniciar» y pon 2,5 m/s de Viento en «Clima y luces».',
      hint: 'Se abre con la nube de arriba o con la tecla N. El viento entra por la persiana, que está abierta: si la cierras, se para.',
      done: (context) =>
        isRunning(context) &&
        windOf(context) >= 2 &&
        windOf(context) <= 3 &&
        spinOf(context, all(context, BLADES)[0]) > 0.8,
      note: 'Las aspas están algo torcidas: el aire, al pasar, las empuja de lado. Giran, pero la bombilla apenas luce.',
    },
    {
      kind: 'question',
      text: 'Si el viento sopla el doble de rápido, ¿cuánta energía trae?',
      options: ['El doble', 'Cuatro veces más', 'Ocho veces más'],
      answer: 2,
      note: 'Pasa el doble de aire, y cada kilo lleva cuatro veces más energía: 2 × 4 = 8. Por eso importa tanto dónde se ponen.',
    },
    {
      kind: 'task',
      text: 'Compruébalo: sube el viento a 5 m/s.',
      hint: 'Tarda unos segundos en coger velocidad. No te pases de 6, o se quemará la bombilla.',
      done: (context) => isRunning(context) && windOf(context) >= 4 && litBulbs(context) > 0,
      note: 'Encendida. El motor, movido por las aspas, hace de generador.',
    },
    {
      kind: 'question',
      text: '¿Podrían las aspas quedarse con toda la energía del viento?',
      options: ['Sí, con más aspas', 'No: el aire tiene que seguir su camino'],
      answer: 1,
      note: 'Si se la quitaran toda, el aire se quedaría parado detrás y no dejaría pasar más. El máximo es un 59 %: el límite de Betz.',
    },
  ],
  next: 'Pon el aire a 0, como en la Luna, y sube el viento. ¿Qué pasa? Después prueba unas aspas más grandes.',
};

const SUN_BULB = 'Bombilla del sol';
const WIND_BULB = 'Bombilla del viento';

/** De 0 a 1, lo que luce una de las dos. */
const glow = (context: LessonContext, name: string) => {
  const bulb = named(context, name);
  return bulb && isRunning(context) ? context.lab.brightnessOf(bulb) : 0;
};
const cloudsOf = ({ world }: LessonContext) => weatherOf(rulesOf(world.simulation)).clouds;

export const cloudy: Lesson = {
  id: 'nublado',
  category: 'electricity',
  title: 'Cuando no hay sol',
  summary: 'El sol y el viento no siempre están: por qué se combinan.',
  openDoor: true,
  setup: staged((stage) => {
    const table = stage.hang('primitive.box', [3, 0.24, 1], {
      name: 'Mesa',
      materialId: 'wood',
      anchored: true,
      params: { width: 1, height: 0.48, depth: 0.7 },
    });
    const panel = stage.put(SOLAR, { on: table, y: 0.48 });
    const sunny = stage.put(BULB, { x: 1.6, z: 1.4 }, { name: SUN_BULB, params: { power: 40 } });
    stage.join('wire', panel, '+', sunny, 'a');
    stage.join('wire', sunny, 'b', panel, '-');

    const [x, z] = [4.8, 2.4];
    const facing = { rotation: quatFromEuler(Math.PI / 2, 0, 0) };
    stage.hang('primitive.box', [x, 0.8, z - 0.3], {
      name: 'Torre',
      materialId: 'concrete',
      anchored: true,
      params: { width: 0.2, height: 1.6, depth: 0.2 },
    });
    const motor = stage.hang('motor.electric', [x, 1.4, z], {
      name: 'Generador',
      anchored: true,
      transform: facing,
    });
    const blades = stage.hang(BLADES, [x, 1.4, z + 0.28], { transform: facing });
    stage.link('hinge', blades, motor);
    const windy = stage.put(BULB, { x: 3.6, z: 3.4 }, { name: WIND_BULB });
    stage.join('wire', motor, '+', windy, 'a');
    stage.join('wire', windy, 'b', motor, '-');
  }),
  steps: [
    {
      kind: 'task',
      text: 'Hay una placa solar y un aerogenerador, cada uno con su bombilla. Pulsa «Iniciar».',
      hint: 'El botón está arriba, en el centro. También con la tecla P.',
      done: (context) => glow(context, SUN_BULB) > 0.8 && glow(context, WIND_BULB) < 0.1,
      note: 'Con sol y sin viento, solo luce la de la placa.',
    },
    {
      kind: 'question',
      text: 'Si se nubla del todo, ¿qué hará la placa?',
      options: ['Dar lo mismo', 'Dar una parte pequeña', 'No dar nada'],
      note: 'Apuntado. Compruébalo.',
    },
    {
      kind: 'task',
      text: 'Nubla el cielo del todo en «Clima y luces», todavía sin viento.',
      hint: 'Se abre con la nube de arriba o con la tecla N. Sube «Nubes» al máximo.',
      done: (context) =>
        isRunning(context) && cloudsOf(context) > 0.9 && glow(context, SUN_BULB) < 0.5,
      note: 'Las nubes dejan pasar cerca de la cuarta parte de la luz. Aquí dentro llega aún menos, y a la bombilla no le basta.',
    },
    {
      kind: 'task',
      text: 'Sin quitar las nubes, pon 5 m/s de viento.',
      hint: 'Está en el mismo apartado. Dale unos segundos, y no pases de 6 o se quemará la bombilla.',
      done: (context) =>
        cloudsOf(context) > 0.9 && glow(context, WIND_BULB) > 0.8 && glow(context, SUN_BULB) < 0.5,
      note: 'Se han cambiado los papeles. Los días de borrasca suelen ser ventosos: una energía cubre los huecos de la otra.',
    },
    {
      kind: 'question',
      text: 'Es de noche y no sopla el viento. ¿De dónde sale entonces la luz?',
      options: [
        'De lo que se haya guardado, o de otra fuente',
        'De la placa, que guarda sol',
        'De poner más molinos',
      ],
      answer: 0,
      note: 'De baterías, o de agua que se subió a un embalse cuando sobraba. Guardar energía es el gran problema de las renovables.',
    },
  ],
  next: 'Une las dos bombillas a una misma batería y haz pasar un día entero, con ratos de nubes y de viento. ¿Aguanta?',
};
