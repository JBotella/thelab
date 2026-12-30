import { quatFromEuler, type Vec3 } from '@/core/math';
import type { EntityOptions } from '@/entities/registry';
import { rulesOf } from '@/entities/simulation';
import { getEntityMass } from '@/entities/mass';
import { challenge } from '../challenge';
import { all, named, riseOf, spinOf } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BOX = 'primitive.box';
const HULL = 'fluid.hull';
const FACING = quatFromEuler(Math.PI / 2, 0, 0);

const format = (value: number, digits = 0) =>
  value.toLocaleString('es-ES', { maximumFractionDigits: digits });
const block = (
  name: string,
  materialId: 'concrete' | 'steel' | 'wood',
  [width, height, depth]: Vec3,
  anchored = true,
): EntityOptions => ({ name, materialId, anchored, params: { width, height, depth } });
/** Lleva un rato en marcha: lo que se mide ya no es el arranque. */
const isSettled = ({ lab }: LessonContext, seconds = 4) =>
  lab.phase === 'running' && lab.elapsed > seconds;

const target = challenge({
  id: 'reto-diana',
  category: 'optics',
  title: 'Dos esquinas',
  summary: 'Lleva el láser hasta una diana escondida detrás de un muro.',
  setup: staged((stage) => {
    stage.put('optics.laser', { x: 0, z: 1 }, { name: 'Láser', anchored: true });
    stage.hang(BOX, [2.9, 0.5, 2], block('Muro largo', 'concrete', [2.8, 1, 0.1]));
    stage.hang(BOX, [4.35, 0.5, 1.2], block('Muro corto', 'concrete', [0.1, 1, 1.7]));
    stage.hang('automation.light', [3.8, 0.2, 3], {
      name: 'Diana',
      anchored: true,
      transform: { rotation: quatFromEuler(0, 0, Math.PI / 2) },
    });
  }),
  text: 'Haz que el láser dé en la diana, que está al otro lado del muro. Usa lo que quieras, menos moverlos.',
  goals: [
    {
      text: 'El rayo llega a la diana',
      met: (context) => {
        const diana = named(context, 'Diana');
        return context.lab.lightPaths.some(({ end }) => diana && end === diana.id);
      },
    },
  ],
  fixed: ['Láser', 'Diana', 'Muro largo', 'Muro corto'],
  hint: 'Un espejo a 45 grados dobla una esquina. Aquí hay dos.',
  note: 'Así funciona un periscopio: dos espejos paralelos llevan la luz a otra altura sin cambiar su dirección.',
  next: 'Hazlo con prismas en vez de espejos: girados, la luz rebota dentro. Es lo que llevan los prismáticos.',
});

const SLOW = 'Eje lento';
const slowSpeed = (context: LessonContext) =>
  (spinOf(context, named(context, SLOW)) * 60) / (2 * Math.PI);

const reduction = challenge({
  id: 'reto-reductora',
  category: 'mechanics',
  title: 'Diez vueltas por minuto',
  summary: 'Un motor de 60 rpm y un eje que tiene que girar a 10.',
  setup: staged((stage) => {
    stage.put('motor.electric', { x: 1, z: 2 }, { name: 'Motor', anchored: true });
    const base = stage.put(BOX, { x: 2.6, z: 2 }, block('Soporte', 'concrete', [0.3, 0.3, 0.3]));
    stage.put(
      'mechanics.axle',
      { on: base, y: 0.3 },
      { name: SLOW, params: { radius: 0.04, height: 0.7 } },
    );
  }),
  text: 'El motor gira a 60 rpm. Consigue que el eje del soporte gire a 10 rpm, con un error de media vuelta como mucho.',
  goals: [
    {
      text: 'El eje, entre 9,5 y 10,5 rpm',
      value: (context) => `${format(slowSpeed(context), 1)} rpm`,
      met: (context) => isSettled(context) && Math.abs(slowSpeed(context) - 10) <= 0.5,
    },
  ],
  fixed: ['Motor', 'Soporte', SLOW],
  hint: 'La relación es 6 a 1. Con ruedas que se tocan manda el número de dientes; con una correa, el radio.',
  note: 'Seis veces más lento y seis veces más fuerza de giro. Los relojes, los coches y los taladros llevan reductoras.',
  next: 'Consíguelo ahora con dos etapas, sin ninguna rueda más de tres veces mayor que otra. Ocupa mucho menos.',
});

/** Un casco de acero a flote, con la carga dentro y seca. */
const cargoOf = (context: LessonContext) => {
  const [load, hull] = [named(context, 'Carga'), all(context, HULL)[0]];
  if (!load || !hull) return null;
  const [at, boat] = [context.lab.poseOf(load.id)!, context.lab.poseOf(hull.id)!];
  const [dx, , dz] = at.position.map((v, i) => Math.abs(v - boat.position[i]!));
  return {
    hull,
    aboard: dx! < hull.params.width! / 2 && dz! < hull.params.depth! / 2,
    dry: context.lab.liftOf(load.id) === null && context.lab.levelOf(hull) < 0.02,
    afloat:
      context.lab.liftOf(hull.id) !== null && boat.position[1] - hull.params.height! / 2 > 0.1,
  };
};

const ferry = challenge({
  id: 'reto-carguero',
  category: 'fluids',
  title: 'Carguero de acero',
  summary: 'Un barco que lleve 100 kg sin mojarlos ni pesar más que ellos.',
  setup: staged((stage) => {
    stage.put('fluid.pool', { x: 2.2, z: 1.8 }, { name: 'Piscina' });
    const side = 0.2335;
    stage.hang(BOX, [0.3, side / 2, 1.8], block('Carga', 'steel', [side, side, side], false));
  }),
  text: 'Construye un barco de acero que flote en la piscina con la carga dentro, seca, y que pese menos que ella.',
  goals: [
    {
      text: 'Un casco de acero de menos de 100 kg',
      value: (context) => {
        const [hull] = all(context, HULL);
        return hull ? `${format(getEntityMass(hull))} kg` : '—';
      },
      met: (context) => {
        const [hull] = all(context, HULL);
        return hull?.materialId === 'steel' && getEntityMass(hull) < 100;
      },
    },
    {
      text: 'La carga va dentro, seca y a flote',
      met: (context) => {
        const cargo = isSettled(context, 5) && cargoOf(context);
        return Boolean(cargo && cargo.aboard && cargo.dry && cargo.afloat);
      },
    },
  ],
  // La carga hay que moverla: de ella solo se comprueba el peso.
  fixed: ['Piscina'],
  hint: 'Para sostener 200 kg hay que apartar 200 litros. Mira cuánta agua cabe en el casco y lo gruesa que es la chapa.',
  note: 'Lo que cuenta es el volumen que se aparta, no el material. Un petrolero lleva seis veces su peso.',
  next: 'Sube la carga a un lado del casco. ¿Cuánto aguanta antes de volcar? Prueba un barco más ancho.',
});

const LAMP = 'Farola';
const lampPower = (context: LessonContext) => {
  const lamp = named(context, LAMP);
  return lamp ? context.lab.brightnessOf(lamp) * lamp.params.power! : 0;
};

const breeze = challenge({
  id: 'reto-brisa',
  category: 'electricity',
  title: 'Luz con brisa',
  openDoor: true,
  summary: 'Una farola de 60 W, un viento flojo y nada más.',
  setup: staged((stage) => {
    stage.hang(BOX, [2, 1.5, 1.4], block('Torre', 'concrete', [0.3, 3, 0.3]));
    stage.put('electric.bulb', { x: 3.6, z: 2.6 }, { name: LAMP, params: { power: 60 } });
  }),
  text: 'Enciende la farola solo con el viento, y que no pase de 4 m/s. Ni baterías, ni enchufes, ni placas.',
  goals: [
    {
      text: 'La farola recibe al menos 50 W',
      value: (context) => `${format(lampPower(context))} W`,
      met: (context) => isSettled(context, 5) && lampPower(context) >= 50,
    },
    {
      text: 'El viento no pasa de 4 m/s',
      value: ({ world }) => `${format(rulesOf(world.simulation).wind, 1)} m/s`,
      met: ({ world }) => {
        const { wind } = rulesOf(world.simulation);
        return wind > 0 && wind <= 4;
      },
    },
    {
      text: 'Nada más da corriente',
      met: ({ world }) =>
        !Object.values(world.entities).some(({ type }) =>
          [
            'electric.battery',
            'electric.outlet',
            'electric.supply',
            'electric.solar',
            'electric.turbine',
          ].includes(type),
        ),
    },
  ],
  fixed: ['Torre', LAMP],
  hint: 'Un motor movido por unas aspas da corriente. Con el doble de radio recogen cuatro veces más viento. Mira la lección del aerogenerador.',
  note: 'Con viento flojo, la única salida es barrer más aire. Por eso los aerogeneradores modernos tienen palas de más de 100 m.',
  next: 'Añade una batería para que la farola siga encendida cuando pare el viento.',
});

const spentOf = (context: LessonContext) => {
  const battery = named(context, 'Batería');
  if (!battery) return 0;
  const charge = context.lab.readingOf(battery.id)?.charge ?? 1;
  return (1 - charge) * battery.params.capacity! * 3600 * battery.params.voltage!;
};
const loadRise = (context: LessonContext) => {
  const load = named(context, 'Carga');
  return load && context.lab.phase === 'running' ? riseOf(context, load) : 0;
};

const thrifty = challenge({
  id: 'reto-ahorro',
  category: 'mechanics',
  title: 'Subir gastando poco',
  summary: 'El cabrestante sube la carga, pero derrocha. Mejóralo.',
  setup: staged((stage) => {
    for (const x of [1.1, 2.9]) {
      stage.hang(BOX, [x, 1.4, 2], block('Columna', 'concrete', [0.12, 2.8, 0.12]));
    }
    stage.hang(BOX, [2, 2.85, 2], block('Viga', 'concrete', [1.92, 0.1, 0.2]));
    const motor = stage.hang('motor.electric', [1.8, 2.4, 1.69], {
      name: 'Motor',
      anchored: true,
      params: { radius: 0.15, height: 0.3, speed: 20, torque: 100 },
      transform: { rotation: FACING },
    });
    const drum = stage.hang('mechanics.drum', [1.8, 2.4, 2], {
      params: { radius: 0.16, height: 0.3 },
      transform: { rotation: FACING },
    });
    stage.link('hinge', drum, motor);
    const side = 0.1855;
    const load = stage.hang(
      BOX,
      [1.96, side / 2, 2],
      block('Carga', 'steel', [side, side, side], false),
    );
    stage.link('rope', drum, load, { anchorB: [0, side / 2, 0] });
    const battery = stage.put(
      'electric.battery',
      { x: 0.4, z: 2.6 },
      { name: 'Batería', params: { capacity: 0.1 } },
    );
    stage.join('wire', battery, '+', motor, '+');
    stage.join('wire', motor, '-', battery, '-');
  }),
  text: 'Sube la carga de 50 kg un metro sin gastar más de 750 julios de la batería. Tal como está, gasta casi cuatro veces más.',
  goals: [
    {
      text: 'La carga sube al menos 1 m',
      value: (context) => `${format(Math.max(0, loadRise(context)), 2)} m`,
      met: (context) => loadRise(context) >= 1,
    },
    {
      text: 'Con 750 J como mucho',
      value: (context) => `${format(spentOf(context))} J`,
      met: (context) => context.lab.phase === 'running' && spentOf(context) <= 750,
    },
  ],
  fixed: ['Motor', 'Batería', 'Carga'],
  hint: 'Subir 50 kg un metro cuesta 490 J: el resto se pierde en calentar el motor, y más cuanto más se esfuerza. ¿Cómo hacer que se esfuerce menos?',
  note: 'Un motor casi parado gasta mucho y mueve poco. Con un tambor pequeño, una polea móvil o una reductora trabaja ligero y rinde más.',
  next: 'Baja de 650 J. Fíjate en lo que tarda: ahorrar energía cuesta tiempo.',
});

/** Un día de cuatro minutos. */
const SHORT_DAY = 360;
const servedOf = (context: LessonContext) => {
  const board = named(context, 'Cuadro');
  const gauge = board && context.lab.gaugeOf(board.id);
  return gauge?.quantities.find(({ key }) => key === 'served')?.value ?? 0;
};

const night = challenge({
  id: 'reto-noche',
  category: 'electricity',
  title: 'Un día entero con luz',
  summary: 'Una casa con su cuadro y una batería pequeña. Que no se apague ni de noche.',
  openDoor: true,
  rules: { hour: 8, pace: SHORT_DAY, wind: 3, gusts: 1, clouds: 0.2 },
  setup: staged((stage) => {
    const board = stage.put('electric.switchboard', { x: 28, z: 19 }, { name: 'Cuadro' });
    const battery = stage.put(
      'electric.battery',
      { x: 29.2, z: 19 },
      { name: 'Batería', params: { capacity: 0.25, charge: 60 } },
    );
    const lamp = stage.put(
      'electric.bulb',
      { x: 26.6, z: 19.4 },
      { name: 'Luz de la casa', params: { power: 60 } },
    );
    stage.join('wire', battery, '+', board, 'battery+');
    stage.join('wire', battery, '-', board, 'battery-');
    stage.join('wire', board, 'out1+', lamp, 'a');
    stage.join('wire', lamp, 'b', board, 'out1-');
  }),
  text: 'Aquí un día dura cuatro minutos. Con sol y viento, consigue que la luz pase 24 horas seguidas sin apagarse.',
  goals: [
    {
      text: 'La luz lleva 24 horas sin cortes',
      value: (context) => `${format(servedOf(context), 1)} h`,
      met: (context) => servedOf(context) >= 24,
    },
    {
      text: 'Un día dura al menos 4 min',
      met: ({ world }) => {
        const { pace } = rulesOf(world.simulation);
        return pace > 0 && pace <= SHORT_DAY;
      },
    },
    {
      text: 'El viento no pasa de 4 m/s',
      value: ({ world }) => `${format(rulesOf(world.simulation).wind, 1)} m/s`,
      met: ({ world }) => rulesOf(world.simulation).wind <= 4,
    },
    {
      text: 'Ni más baterías ni enchufes',
      met: ({ world }) =>
        Object.values(world.entities).filter(({ type }) =>
          [
            'electric.battery',
            'electric.pack',
            'electric.outlet',
            'electric.supply',
            'electric.alternator',
          ].includes(type),
        ).length === 1,
    },
  ],
  fixed: ['Cuadro', 'Batería', 'Luz de la casa'],
  hint: 'Mira en la pantalla del cuadro lo que se produce y lo que se gasta. De noche solo cuenta el viento y lo que hayas guardado.',
  note: 'Sol y viento se ayudan: uno cubre los ratos flojos del otro, y así basta una batería pequeña. Con uno solo haría falta mucha más.',
  next: 'Consíguelo solo con placas, y luego solo con viento. ¿Qué sale más caro?',
});

/** Problemas abiertos: se dice qué hay que conseguir, no cómo. */
export const challenges: readonly Lesson[] = [target, reduction, ferry, breeze, thrifty, night];
