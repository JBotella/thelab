import { PLACES } from '@/entities/simulation';
import { all, BULB, hasLink, litBulbs, named, riseOf } from '../checks';
import { quatFromEuler } from '@/core/math';
import type { EntityOptions } from '@/entities/registry';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const MAIN = 'fluid.main';
const TURBINE = 'fluid.turbine';
const SPOUT = 'fluid.spout';
const PULLEY = 'mechanics.pulley';
const ENGINE = 'motor.combustion';
const BOX = 'primitive.box';

/** rpm del eje de la primera pieza de un tipo. */
const shaftOf = (context: LessonContext, type: string) => {
  const [piece] = all(context, type);
  return piece ? (Math.abs(context.lab.outputSpin(piece.id)) * 60) / (2 * Math.PI) : 0;
};

/** Una tubería une dos piezas de esos tipos. */
const isPiped = ({ world }: LessonContext, one: string, other: string) =>
  Object.values(world.connections).some(({ kind, a, b }) => {
    const types = [world.entities[a]?.type, b === null ? undefined : world.entities[b]?.type];
    return kind === 'pipe' && types.includes(one) && types.includes(other);
  });

const isOnMoon = ({ world }: LessonContext) =>
  Math.abs(world.simulation.gravity[1] - MOON.gravity[1]) < 0.05;
const MOON = PLACES.find(({ name }) => name === 'Luna')!.rules;

const engineOf = (context: LessonContext) => {
  const [engine] = all(context, ENGINE);
  return engine ? context.lab.engineOf(engine.id) : null;
};

const loadRise = (context: LessonContext) => {
  const load = named(context, 'Carga');
  return load && context.lab.phase === 'running' ? riseOf(context, load) : 0;
};

const fixed = (name: string, width: number, height: number, depth: number): EntityOptions => ({
  name,
  materialId: 'concrete',
  anchored: true,
  params: { width, height, depth },
});

export const counterweight: Lesson = {
  id: 'contrapeso',
  category: 'fluids',
  title: 'Subir pesos con agua',
  summary: 'El contrapeso: lo que baja levanta a lo que sube.',
  setup: staged((stage) => {
    const [x, z] = [2, 2];
    for (const at of [0.9, 3.5]) {
      stage.hang(BOX, [at, 1.5, z], fixed('Columna', 0.12, 3, 0.12));
    }
    stage.hang(BOX, [2.2, 3.05, z], fixed('Viga', 2.72, 0.1, 0.3));
    for (const side of [-0.09, 0.09]) {
      stage.hang(BOX, [x, 2.65, z + side], fixed('Chapa', 0.08, 0.7, 0.02));
    }
    const axle = stage.hang('mechanics.axle', [x, 2.4, z], {
      anchored: true,
      params: { radius: 0.02, height: 0.26 },
      transform: { rotation: quatFromEuler(Math.PI / 2, 0, 0) },
    });
    const pulley = stage.hang(PULLEY, [x, 2.4, z], {
      params: { radius: 0.4, height: 0.08 },
      transform: { rotation: quatFromEuler(Math.PI / 2, 0, 0) },
    });
    stage.link('hinge', pulley, axle);
    const reach = 0.4 * 0.85;
    const side = 0.17;
    const load = stage.hang(BOX, [x - reach, side / 2, z], {
      name: 'Carga',
      materialId: 'steel',
      params: { width: side, height: side, depth: side },
    });
    const tank = stage.hang('fluid.tank', [x + reach, 1.6, z], {
      params: { radius: 0.2, height: 0.45, fill: 0 },
    });
    // El asa cruza la boca: la cuerda tira del centro y el chorro cae a un lado.
    const handle = stage.hang(BOX, [x + reach, 1.84, z], {
      name: 'Asa',
      materialId: 'steel',
      params: { width: 0.4, height: 0.03, depth: 0.03 },
    });
    stage.link('weld', handle, tank);
    stage.link('rope', load, handle, {
      anchorA: [0, side / 2, 0],
      anchorB: [0, 0.015, 0],
      route: [pulley.id],
    });
    const main = stage.put(MAIN, { x: 3.9, z: 2.6 }, { params: { pressure: 0.25 } });
    const spout = stage.hang(SPOUT, [x + reach + 0.6, 1.075, z + 0.1], {
      anchored: true,
      params: { radius: 0.03, height: 2.15, reach: 0.6 },
      transform: { rotation: quatFromEuler(0, Math.PI, 0) },
    });
    stage.join('pipe', main, 'a', spout, 'a');
  }),
  steps: [
    {
      kind: 'question',
      text: 'La carga pesa 38 kg y cuelga de la misma cuerda que el depósito, que con su asa pesa 12 kg. ¿Cuánta agua hará falta para levantarla?',
      options: ['Unos 10 litros', 'Unos 30 litros', 'Unos 100 litros'],
      answer: 1,
      note: 'Unos 27: cada litro pesa un kilo, y con los 12 del depósito igualan a la carga.',
    },
    {
      kind: 'task',
      text: 'Pulsa «Iniciar» y mira cómo se llena.',
      hint: 'Selecciona el depósito para ver sus litros en el inspector.',
      done: (context) => !isOnMoon(context) && loadRise(context) > 0.3,
      note: 'Con unos pocos litros no pasa nada. En cuanto el depósito pesa más que la carga, baja y la levanta.',
    },
    {
      kind: 'question',
      text: 'En la Luna todo pesa seis veces menos. ¿Cuánta agua haría falta allí?',
      options: ['Seis veces menos', 'La misma', 'Seis veces más'],
      note: 'Apuntado. Vamos a probarlo.',
    },
    {
      kind: 'task',
      text: 'Detén, elige «Luna» en Configuración → Laboratorio e inicia otra vez.',
      hint: 'La configuración se abre con el engranaje de arriba. Fíjate en los litros cuando empiece a subir.',
      done: (context) => isOnMoon(context) && loadRise(context) > 0.3,
      note: 'La misma: también la carga pesa seis veces menos. Una balanza compara masas, y por eso da lo mismo en cualquier planeta.',
    },
    {
      kind: 'question',
      text: 'Casi todos los ascensores llevan un contrapeso al otro lado del cable. ¿Qué ganan?',
      options: [
        'Que el motor solo levante la diferencia',
        'Que la cabina no se balancee',
        'Que el cable no se gaste',
      ],
      answer: 0,
      note: 'El motor solo tiene que levantar la diferencia entre la cabina y el contrapeso, así que basta con uno mucho más pequeño.',
    },
  ],
  next: 'Haz la carga de cobre, sin cambiar su tamaño, y calcula antes de probarlo cuántos litros harán falta ahora.',
};

export const hydropower: Lesson = {
  id: 'central',
  category: 'fluids',
  title: 'Luz del agua',
  summary: 'Una central hidroeléctrica: del agua al giro, y del giro a la luz.',
  setup: staged((stage) => {
    stage.put(MAIN, { x: 0.9, z: 1.6 }, { params: { pressure: 1 } });
    const plinth = stage.hang(BOX, [1.8, 0.1042, 1.6], fixed('Peana', 0.6, 0.2084, 0.6));
    const turbine = stage.put(TURBINE, { on: plinth, y: 0.2084 });
    stage.put(PULLEY, { on: turbine, y: 0.6 }, { name: 'Polea de la turbina' });
    stage.put(SPOUT, { x: 2.7, z: 1.4 });
    const motor = stage.put('motor.electric', { x: 1.8, z: 3 });
    stage.put(PULLEY, { on: motor, y: 0.6 }, { name: 'Polea del motor' });
    const bulb = stage.put(BULB, { x: 2.7, z: 3 });
    stage.join('wire', motor, '+', bulb, 'a');
    stage.join('wire', bulb, 'b', motor, '-');
  }),
  steps: [
    {
      kind: 'task',
      text: 'Haz pasar el agua por la turbina con dos tuberías: de la toma a su entrada, y de su salida al caño.',
      hint: 'Selecciona la toma de agua, pulsa C y haz clic en una boca azul de cada pieza.',
      category: 'fluids',
      done: (context) => isPiped(context, MAIN, TURBINE) && isPiped(context, TURBINE, SPOUT),
      note: 'La toma hace aquí de presa: 1 bar es la presión que hay al pie de un salto de 10 metros.',
    },
    {
      kind: 'task',
      text: 'Pulsa «Iniciar» y mira girar la polea.',
      hint: 'Si no gira, comprueba que el agua sale por el caño.',
      done: (context) => shaftOf(context, TURBINE) > 20,
      note: 'El agua empuja los álabes y sale con menos presión. Lo que ha perdido se lo ha llevado el eje.',
    },
    {
      kind: 'question',
      text: 'El motor está cableado a una bombilla, sin pilas ni enchufe. ¿Qué pasará si algo hace girar su eje?',
      options: ['Nada: le falta corriente', 'Dará corriente él', 'Se frenará y se quemará'],
      note: 'Apuntado. Vamos a verlo.',
    },
    {
      kind: 'task',
      text: 'Detén, une las dos poleas con una Correa e inicia otra vez.',
      hint: 'Selecciona una polea, pulsa C y haz clic en la otra.',
      category: 'mechanics',
      done: (context) => hasLink(context, 'belt', PULLEY) && litBulbs(context) > 0,
      note: 'Se enciende. Un motor al que se hace girar es un generador: el mismo aparato, usado al revés.',
    },
    {
      kind: 'question',
      text: 'Con la bombilla puesta, la turbina gira más despacio que sola. ¿Por qué?',
      options: [
        'La correa patina',
        'La luz se paga con giro: el generador frena',
        'Llega menos agua a la toma',
      ],
      answer: 1,
      note: 'El generador frena el eje. Cuanta más corriente se le pide, más cuesta girarlo: la energía de la luz sale del agua.',
    },
  ],
  next: 'Sube la presión de la toma a 3 bar: gira tan deprisa que da demasiada tensión y funde la bombilla.',
};

export const petrol: Lesson = {
  id: 'gasolina',
  category: 'motors',
  title: 'Gasolina y aire',
  summary: 'Qué necesita un motor de gasolina, y qué deja al salir.',
  setup: staged((stage) => {
    const engine = stage.put(ENGINE, { x: 2, z: 2 });
    stage.put('mechanics.wheel', { on: engine, y: 0.6 });
  }),
  steps: [
    {
      kind: 'task',
      text: 'Pulsa «Iniciar» y espera a que el motor coja velocidad.',
      hint: 'El acelerador empieza a la mitad.',
      done: (context) => shaftOf(context, ENGINE) > 120,
      note: 'Quema gasolina a golpes: cada explosión empuja un pistón, y el pistón, el eje.',
    },
    {
      kind: 'task',
      text: 'Selecciona el motor y pisa a fondo: Acelerador al 100 %.',
      hint: 'Está en el inspector. A pie, míralo y gira la rueda del ratón.',
      done: (context) => shaftOf(context, ENGINE) > 270,
      note: 'Va el doble de rápido y gasta más. El inspector enseña el consumo y el CO₂ que ha soltado.',
    },
    {
      kind: 'question',
      text: 'Un litro de gasolina pesa unos 0,75 kg, y al quemarse da 2,3 kg de CO₂. ¿De dónde sale lo que sobra?',
      options: ['Del metal del motor', 'Del oxígeno del aire', 'De ningún sitio: es un error'],
      answer: 1,
      note: 'Del aire. Quemar es unirse al oxígeno: cada átomo de carbono se lleva dos, y pesan más que él.',
    },
    {
      kind: 'question',
      text: 'En la Luna no hay aire. ¿Funcionará allí?',
      options: ['Sí, si lleva gasolina', 'Sí, y mejor: nada lo frena', 'No'],
      note: 'Apuntado. Compruébalo.',
    },
    {
      kind: 'task',
      text: 'Detén, elige «Luna» en Configuración → Laboratorio e inicia otra vez.',
      hint: 'La configuración se abre con el engranaje de arriba.',
      done: (context) => context.lab.elapsed > 2 && engineOf(context)?.choked === true,
      note: 'No arranca: sin oxígeno no arde nada. Los coches que fueron a la Luna eran eléctricos, y los cohetes llevan su propio oxígeno.',
    },
  ],
  next: 'De vuelta en la Tierra, pon en su eje un tambor con una carga. Compara su par, parado y en marcha, con el de un motor eléctrico.',
};
