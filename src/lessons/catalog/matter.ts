import { INDICATORS, SUBSTANCES } from '@/entities/substances';
import type { EntityRecord } from '@/entities/types';
import { controlOf } from '@/systems/electricity/terminals';
import { all, hasLink } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const TANK = 'fluid.tank';
const PUMP = 'fluid.pump';
const BURETTE = 'chemistry.burette';
const BEAKER = 'chemistry.beaker';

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

const phOf = (context: LessonContext) => {
  const [beaker] = all(context, BEAKER);
  return (beaker && context.lab.mixtureOf(beaker)?.reading.ph) ?? 0;
};
/** Llave de la bureta, en %. */
const tapOf = (context: LessonContext) => {
  const [burette] = all(context, BURETTE);
  return burette ? controlOf(context.world, burette) : 0;
};
const substance = (name: string) => SUBSTANCES.findIndex((item) => item.name === name);

export const matter: readonly Lesson[] = [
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
    id: 'neutralizar',
    category: 'chemistry',
    title: 'Ni ácido ni básico',
    summary: 'El pH, los indicadores y cómo se neutraliza un ácido.',
    setup: staged((stage) => {
      const burette = stage.put(
        BURETTE,
        { x: 2.4, z: 2 },
        { params: { substance: substance('Sosa cáustica'), concentration: 1 } },
      );
      const foot = burette.transform.position[1] - burette.params.height! * 0.47;
      const contents = {
        substance: substance('Ácido clorhídrico'),
        indicator: INDICATORS.indexOf('Universal'),
      };
      stage.put(BEAKER, { on: burette, y: foot }, { params: contents });
    }),
    steps: [
      {
        kind: 'question',
        text: 'El vaso tiene ácido con un indicador, que cambia de color según el pH. Está rojo. ¿Qué pH tendrá?',
        options: ['Cerca de 0', '7', 'Cerca de 14'],
        answer: 0,
        note: 'Cerca de 0: muy ácido. El 7 es neutro, como el agua, y hacia el 14 están las bases, como la sosa que hay en la bureta.',
      },
      {
        kind: 'task',
        text: 'Inicia y abre la llave de la bureta, para que caiga sosa en el ácido.',
        hint: 'Selecciona la bureta y sube la Llave en el inspector. A pie, acércate y usa la rueda del ratón.',
        done: (context) => context.lab.phase === 'running' && tapOf(context) > 0,
        note: 'Cae la sosa. Selecciona el vaso para ver cómo cambia el pH.',
      },
      {
        kind: 'question',
        text: 'Cada segundo cae la misma cantidad de sosa. ¿Cómo subirá el pH?',
        options: [
          'Poco a poco, siempre igual',
          'Casi nada, y de golpe al final',
          'Deprisa al principio',
        ],
        note: 'Apuntado. Mira el color del vaso.',
      },
      {
        kind: 'task',
        text: 'Cierra la llave en cuanto el vaso deje de ser ácido.',
        hint: 'Cuando el rojo empiece a cambiar, cierra casi toda la llave y sigue poco a poco. Si te pasas no importa: pulsa «Reiniciar» para repetirlo.',
        done: (context) => phOf(context) >= 6 && tapOf(context) === 0,
        note: 'Casi nada, y de golpe al final. Mientras queda ácido, se come toda la sosa que cae. Cuando se acaba, unas gotas bastan para pasar de ácido a básico.',
      },
      {
        kind: 'question',
        text: 'Has juntado ácido clorhídrico (HCl) y sosa (NaOH). ¿Qué hay ahora en el vaso?',
        options: ['Un ácido más fuerte', 'Agua con sal', 'Agua pura'],
        answer: 1,
        note: 'Agua con sal común: HCl + NaOH → NaCl + H₂O. Fuera de aquí no lo pruebes: son peligrosos, y al juntarse se calientan y salpican.',
      },
    ],
    next: 'Cambia el ácido por Vinagre y repítelo. El pH sube de otra forma, porque es un ácido débil.',
  },
];
