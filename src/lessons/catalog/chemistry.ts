import { INDICATORS, SUBSTANCES } from '@/entities/substances';
import { controlOf } from '@/systems/electricity/terminals';
import { all, isFullyWired } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BURETTE = 'chemistry.burette';
const BEAKER = 'chemistry.beaker';
const HEATER = 'chemistry.heater';
const OUTLET = 'electric.outlet';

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

/** Lo que mediría un termómetro en el vaso. */
const beakerOf = (context: LessonContext) => {
  const [beaker] = all(context, BEAKER);
  return (beaker && context.lab.mixtureOf(beaker)?.reading) ?? null;
};

export const chemistry: readonly Lesson[] = [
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
  {
    id: 'hervir',
    category: 'chemistry',
    title: 'El agua no pasa de 100',
    summary: 'Calor y temperatura no son lo mismo.',
    setup: staged((stage) => {
      stage.put(OUTLET, { x: 1.5, z: 2 });
      const heater = stage.put(HEATER, { x: 2.4, z: 2 }, { params: { power: 3000 } });
      // Poca agua, para que no tarde.
      const params = { radius: 0.08, height: 0.13, fill: 20, substance: substance('Agua') };
      stage.put(BEAKER, { on: heater, y: 0.1 }, { params });
    }),
    steps: [
      {
        kind: 'task',
        text: 'Conecta la placa al enchufe con un Cable de enchufe, que une los dos hilos de una vez.',
        hint: 'Está en Electricidad, abajo, en las uniones. Elígelo y haz clic en el enchufe y después en la placa.',
        category: 'electricity',
        done: (context) => isFullyWired(context, [OUTLET, HEATER]),
        note: 'Da 3000 W, como un hervidor de los potentes.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar», selecciona el vaso y mira su temperatura hasta que pase de 60 °C.',
        hint: 'La temperatura está en el inspector, a la derecha.',
        done: (context) => (beakerOf(context)?.temperature ?? 0) > 60,
        note: 'Sube a ritmo constante: calentar un litro un grado cuesta 4184 J. Q = m · c · ΔT.',
      },
      {
        kind: 'question',
        text: 'La placa va a seguir dando calor sin parar. ¿Hasta dónde subirá la temperatura?',
        options: ['Sin límite', 'Hasta 100 °C', 'Hasta 200 °C'],
        note: 'Apuntado. Sigue mirando.',
      },
      {
        kind: 'task',
        text: 'Espera a que hierva.',
        hint: 'Si la habías parado, inicia otra vez la simulación.',
        done: (context) => beakerOf(context)?.boiling ?? false,
        note: 'Se queda en 100 °C. Desde aquí, todo el calor se gasta en convertir agua en vapor, y no en calentarla más.',
      },
      {
        kind: 'question',
        text: 'El agua de la pasta ya hierve a fuego fuerte. Si subes el fuego al máximo, ¿se hará antes?',
        options: ['Sí, el agua estará más caliente', 'No, solo se irá más agua'],
        answer: 1,
        note: 'No: el agua sigue a 100 °C. Solo se evapora más deprisa. Una olla a presión sí cuece antes, porque dentro el agua hierve a unos 120 °C.',
      },
    ],
    next: 'Déjala hervir y mira cuánto baja el agua. Evaporar un litro cuesta casi siete veces más que llevarlo de 20 a 100 °C.',
  },
];
