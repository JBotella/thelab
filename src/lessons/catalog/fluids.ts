import { getEntityMass } from '@/entities/mass';
import type { EntityRecord } from '@/entities/types';
import { all, hasLink, riseOf } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const TANK = 'fluid.tank';
const PUMP = 'fluid.pump';
const MAIN = 'fluid.main';
const VALVE = 'fluid.valve';
const CYLINDER = 'fluid.cylinder';

/** Base de cada depósito, parte llena y altura de su agua, en el mundo. */
const tanks = (context: LessonContext) =>
  all(context, TANK).map((tank) => {
    const height = tank.params.height!;
    const base = tank.transform.position[1] - height / 2;
    const level = context.lab.levelOf(tank);
    return { base, level, surface: base + level * height };
  });

/** Hay agua en los dos, a la misma altura. `raised`: con uno más alto que el otro. */
const isLevel = (context: LessonContext, raised = false) => {
  const [a, b] = tanks(context);
  return (
    a !== undefined &&
    b !== undefined &&
    Math.min(a.level, b.level) > 0.03 &&
    Math.abs(a.surface - b.surface) < 0.02 &&
    (!raised || Math.abs(a.base - b.base) > 0.2)
  );
};

/** El depósito que está en el suelo y el que está en alto. */
const wellAndTower = (context: LessonContext) =>
  all(context, TANK).sort((a, b) => a.transform.position[1] - b.transform.position[1]);

/** Parte llena del depósito alto. */
const raised = (context: LessonContext) => {
  const high = wellAndTower(context)[1];
  return high ? context.lab.levelOf(high) : 0;
};

/** Una tubería une esa pieza con otra de ese tipo. */
const isPiped = ({ world }: LessonContext, piece: EntityRecord | undefined, type: string) =>
  Object.values(world.connections).some(({ kind, a, b }) => {
    const other = a === piece?.id ? b : b === piece?.id ? a : null;
    return kind === 'pipe' && other !== null && world.entities[other]?.type === type;
  });

/** m que ha subido la carga del cilindro; null si ya no es la misma o hay más de 3 bar. */
const liftOf = (context: LessonContext) => {
  const [load] = all(context, 'primitive.box');
  const fair =
    load !== undefined &&
    getEntityMass(load) > 300 &&
    all(context, MAIN).every(({ params }) => params.pressure! <= 3);
  return fair && context.lab.phase === 'running' ? riseOf(context, load) : null;
};

export const fluids: readonly Lesson[] = [
  {
    id: 'vasos-comunicantes',
    category: 'fluids',
    title: 'El agua busca su nivel',
    summary: 'Por qué el agua sube sola a los pisos.',
    setup: staged((stage) => {
      stage.put(TANK, { x: 1.6, z: 2 }, { name: 'Ancho', params: { radius: 0.4, fill: 80 } });
      stage.put(TANK, { x: 2.9, z: 2 }, { name: 'Estrecho', params: { radius: 0.2, fill: 0 } });
    }),
    steps: [
      {
        kind: 'task',
        text: 'Une los dos depósitos por abajo con una Tubería.',
        hint: 'Selecciona un depósito y pulsa C, o elige Tubería en Fluidos. Después haz clic en la boca de abajo de cada uno.',
        category: 'fluids',
        done: (context) => hasLink(context, 'pipe', TANK),
        note: 'Unidos. El ancho está al 80 % y el estrecho, vacío.',
      },
      {
        kind: 'question',
        text: 'En el estrecho cabe mucha menos agua. ¿Hasta dónde subirá?',
        options: [
          'Más arriba que en el ancho',
          'Igual de alta en los dos',
          'Más abajo que en el ancho',
        ],
        note: 'Apuntado. Vamos a verlo.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y espera a que el agua se pare.',
        hint: 'Si no se mueve, comprueba que la tubería va de la boca de abajo de uno a la de abajo del otro.',
        done: isLevel,
        note: 'Igual de alta en los dos. La presión en el fondo depende de la altura del agua, no de cuánta hay. Cuando las alturas se igualan, nada la empuja.',
      },
      {
        kind: 'task',
        text: 'Detén la simulación, sube el depósito estrecho 30 cm e inicia otra vez.',
        hint: 'Selecciónalo y súbelo con la flecha vertical de «Mover», o suma 0,3 a su posición Y en el inspector.',
        done: (context) => isLevel(context, true),
        note: 'La superficie vuelve a quedar a la misma altura del suelo en los dos, así que en el estrecho hay menos agua.',
      },
      {
        kind: 'question',
        text: 'En muchos pueblos, el depósito de agua está en lo alto de una torre. ¿Por qué?',
        options: [
          'Para que esté fresca',
          'Para que suba sola a las casas',
          'Para que no se evapore',
        ],
        answer: 1,
        note: 'El agua sube por las tuberías casi hasta la altura del depósito, sin bombas. Cada 10 m de altura dan 1 bar de presión.',
      },
    ],
    next: 'Pon una Bomba entre los dos y consigue subir el agua a un depósito más alto.',
  },
  {
    id: 'bomba',
    category: 'fluids',
    title: 'Agua cuesta arriba',
    summary: 'Qué hace una bomba, y cuánta presión pide cada metro.',
    setup: staged((stage) => {
      stage.put(TANK, { x: 1.2, z: 2 }, { name: 'Pozo', params: { radius: 0.4, fill: 90 } });
      stage.put(PUMP, { x: 2.1, z: 2 });
      const tower = stage.hang('primitive.box', [3.2, 1.5, 2], {
        name: 'Torre',
        anchored: true,
        materialId: 'concrete',
        params: { width: 0.7, height: 3, depth: 0.7 },
      });
      stage.put(TANK, { on: tower, y: 3 }, { name: 'Depósito alto', params: { fill: 0 } });
    }),
    steps: [
      {
        kind: 'task',
        text: 'Lleva el agua del pozo a lo alto de la torre con dos tuberías: del pozo a la entrada de la bomba, y de su salida al depósito de arriba.',
        hint: 'Selecciona el pozo, pulsa C y une su boca de abajo con la entrada de la bomba. Repítelo con la otra boca de la bomba y cualquiera del depósito alto.',
        category: 'fluids',
        done: (context) => {
          const [low, high] = wellAndTower(context);
          return isPiped(context, low, PUMP) && isPiped(context, high, PUMP);
        },
        note: 'Sin bomba no subiría ni una gota: el agua sola va hacia abajo.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y espera a que llegue arriba.',
        hint: 'La bomba funciona sola mientras no tenga cables. Si no sube, puede que esté al revés: el pozo va en la entrada.',
        done: (context) => raised(context) > 0.15,
        note: 'La bomba da hasta 3 bar, de sobra para esos tres metros.',
      },
      {
        kind: 'question',
        text: 'Con una bomba de solo 0,2 bar, ¿llegaría el agua arriba?',
        options: ['Sí, pero más despacio', 'No subiría bastante'],
        note: 'Apuntado. Compruébalo en el paso siguiente.',
      },
      {
        kind: 'task',
        text: 'Detén la simulación y ponle a la bomba 0,2 bar de Presión máxima. Si no llega, busca la más baja con la que suba, sin pasar de 0,4 bar.',
        hint: 'Se cambia en el inspector, con la simulación detenida. Prueba 0,2, 0,3 y 0,4.',
        done: (context) =>
          all(context, PUMP).every(({ params }) => params.pressure! <= 0.4) &&
          raised(context) > 0.03,
        note: 'Cada metro de altura pide 0,1 bar: P = ρ · g · h. Con 0,2 bar solo sube unos 2 m sobre el agua del pozo, y la torre es más alta.',
      },
      {
        kind: 'question',
        text: '¿Qué presión hace falta, como mínimo, para subir agua a una azotea a 20 m?',
        options: ['0,2 bar', '2 bar', '20 bar'],
        answer: 1,
        note: '2 bar, y algo más para que salga con fuerza. Por eso los edificios altos tienen bombas en el sótano.',
      },
    ],
    next: 'Pon un Caño que devuelva el agua de la torre al pozo: ya tienes una fuente que no se acaba.',
  },
  {
    id: 'gato',
    category: 'fluids',
    title: 'La fuerza del agua',
    summary: 'Cómo levanta una excavadora: presión por área.',
    setup: staged((stage) => {
      stage.put(MAIN, { x: 1.1, z: 2 });
      stage.put(VALVE, { x: 1.9, z: 2.2 });
      const cylinder = stage.put(CYLINDER, { x: 2.9, z: 2 }, { params: { radius: 0.06 } });
      const side = 0.35;
      stage.put(
        'primitive.box',
        { on: cylinder, y: 1 },
        {
          name: 'Carga',
          materialId: 'steel',
          params: { width: side, height: side, depth: side },
        },
      );
    }),
    steps: [
      {
        kind: 'task',
        text: 'Lleva el agua al cilindro con dos tuberías: de la toma a la válvula, y de la válvula a la boca de abajo del cilindro.',
        hint: 'Selecciona la toma de agua y pulsa C. Después haz clic en una boca azul de cada pieza.',
        category: 'fluids',
        done: (context) => {
          const [[main], [cylinder]] = [all(context, MAIN), all(context, CYLINDER)];
          return isPiped(context, main, VALVE) && isPiped(context, cylinder, VALVE);
        },
        note: 'La toma da 3 bar, la presión de una casa.',
      },
      {
        kind: 'task',
        text: 'Encima hay un cubo de acero de 337 kg. Pulsa «Iniciar» y mira si el agua puede con él.',
        hint: 'Espera unos segundos. La válvula ya está abierta.',
        done: (context) => {
          const lift = liftOf(context);
          return lift !== null && lift < 0.02 && context.lab.elapsed > 3;
        },
        note: 'No puede. El agua empuja con 2200 N y el cubo pesa 3300.',
      },
      {
        kind: 'question',
        text: 'El aviso propone un cilindro con más radio. Con la misma presión, ¿por qué iba a empujar más?',
        options: [
          'El agua empuja sobre más superficie',
          'El agua entra más deprisa',
          'Un cilindro más grande pesa más',
        ],
        note: 'Apuntado. Pruébalo en el paso siguiente.',
      },
      {
        kind: 'task',
        text: 'Levanta la carga sin tocar el cubo ni la presión de la toma.',
        hint: 'Detén la simulación, selecciona el cilindro y dale 0,1 m de Radio.',
        done: (context) => (liftOf(context) ?? 0) > 0.3,
        note: 'La misma presión sobre más superficie da más fuerza: F = P · A. Con 10 cm de radio empuja con 6000 N.',
      },
      {
        kind: 'question',
        text: 'Con el doble de radio, ¿cuánta más fuerza hace?',
        options: ['El doble', 'Cuatro veces más', 'La misma'],
        answer: 1,
        note: 'Cuatro veces más, porque el área crece con el cuadrado del radio. A cambio, para subir lo mismo hace falta cuatro veces más agua.',
      },
    ],
    next: 'Cierra la válvula a mitad de la subida: la carga se queda quieta, porque el agua no se puede comprimir.',
  },
];
