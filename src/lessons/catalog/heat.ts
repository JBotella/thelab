import { boundsOf } from '@/core/geometry';
import { createEntity, getEntityShapes } from '@/entities/registry';
import { all, named } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BOX = 'primitive.box';
const BEAKER = 'chemistry.beaker';
const FURNACE = 'chemistry.furnace';
const MOULD = 'chemistry.mould';
const GEAR = 'mechanics.gear';

/** m */
const TABLE = 0.8;

const cube = (side: number) => ({ width: side, height: side, depth: side });

/** °C a los que está una pieza, o los del laboratorio si aún no se ha calentado. */
const celsiusOf = (context: LessonContext, name: string) => {
  const piece = named(context, name);
  return piece ? context.lab.glowOf(piece.id) : 0;
};
const waterOf = (context: LessonContext) => {
  const [beaker] = all(context, BEAKER);
  return (beaker && context.lab.mixtureOf(beaker)?.reading.temperature) ?? 0;
};

const isSubmerged = (context: LessonContext, name: string) => {
  const piece = named(context, name);
  return piece !== undefined && context.lab.isBathed(piece.id);
};

/** El cobre está en el agua, y los dos a la misma temperatura. */
const isEven = (context: LessonContext) => {
  const water = waterOf(context);
  const gap = Math.abs(celsiusOf(context, 'Cubo de cobre') - water);
  return isSubmerged(context, 'Cubo de cobre') && water > 23 && gap < 3;
};

const HOT = 120;
const degrees = (value: number) => `${Math.round(value)} °C`;

const calorimetry: Lesson = {
  id: 'calor',
  category: 'chemistry',
  title: 'El calor no se pierde',
  summary: 'Un metal caliente en agua fría: a qué temperatura acaban los dos.',
  setup: staged((stage) => {
    const outlet = stage.put('electric.outlet', { x: 0.6, z: 2 });
    const heater = stage.put('chemistry.heater', { x: 1.5, z: 2 }, { params: { power: 3000 } });
    stage.join('cord', outlet, '+', heater, '+');
    const top = heater.transform.position[1] * 2;
    stage.hang(BOX, [1.5, top + 0.026, 2], {
      name: 'Cubo de cobre',
      materialId: 'copper',
      params: cube(0.05),
    });
    const params = { radius: 0.07, height: 0.16, fill: 70 };
    stage.put(BEAKER, { x: 2.3, z: 2 }, { params });
  }),
  steps: [
    {
      kind: 'task',
      text: 'Inicia y espera a que el cubo de cobre, que está sobre la placa, pase de 120 °C.',
      hint: 'Tarda algo menos de un minuto. A pie, también se la puedes medir con el termómetro láser de la mesa de química.',
      goals: [
        {
          text: `El cobre pasa de ${HOT} °C`,
          value: (context) => degrees(celsiusOf(context, 'Cubo de cobre')),
          met: (context) => celsiusOf(context, 'Cubo de cobre') > HOT,
        },
      ],
      done: (context) => celsiusOf(context, 'Cubo de cobre') > HOT,
      note: 'Pesa algo más de un kilo, y ya está para freír un huevo. En el vaso hay litro y medio de agua a 20 °C.',
    },
    {
      kind: 'question',
      text: 'Vas a meter el cubo, a más de 120 °C, en el agua, a 20 °C. ¿A qué temperatura acabarán los dos?',
      options: ['A medio camino, a unos 70 °C', 'Mucho más cerca de 20 °C', 'El agua hervirá'],
      note: 'Apuntado. Vamos a verlo.',
    },
    {
      kind: 'task',
      text: 'A pie, coge el cubo con E y mételo en el vaso. Espera a que los dos estén a la misma temperatura.',
      hint: 'Mira el cubo y pulsa E: lo llevas con las pinzas. Mira el vaso y pulsa E otra vez. Si se ha enfriado por el camino, déjalo antes en la placa.',
      goals: [
        {
          text: 'El cobre está en el agua',
          value: (context) => degrees(celsiusOf(context, 'Cubo de cobre')),
          met: (context) => isSubmerged(context, 'Cubo de cobre'),
        },
        {
          text: 'El agua está igual que él',
          value: (context) => degrees(waterOf(context)),
          met: isEven,
        },
      ],
      done: isEven,
      note: 'Mucho más cerca de 20 °C. El calor que pierde el cobre es el que gana el agua, pero a ella le cuesta once veces más subir un grado: Q = m · c · ΔT.',
    },
    {
      kind: 'question',
      text: 'Un kilo de aluminio y uno de cobre, los dos a 150 °C. ¿Cuál calentaría más el agua?',
      options: ['El de aluminio', 'El de cobre', 'Los dos igual'],
      answer: 0,
      note: 'El de aluminio: cada kilo guarda más del doble de calor por grado, 900 J frente a 385. Así se averigua de qué está hecho un metal sin rascarlo.',
    },
    {
      kind: 'question',
      text: 'En la costa hace menos frío en invierno que tierra adentro. ¿Por qué?',
      options: [
        'El mar está más cerca del sol',
        'La sal calienta el aire',
        'El agua guarda mucho calor y lo suelta despacio',
      ],
      answer: 2,
      note: 'Es lo mismo que has visto: el agua necesita mucho calor para subir un grado, y lo devuelve al enfriarse. El mar se calienta en verano y calienta en invierno.',
    },
  ],
  next: 'Cambia el Material del cubo a aluminio y repítelo. Pesa tres veces menos: ¿calienta el agua más o menos?',
};

const furnaceOf = (context: LessonContext) => all(context, FURNACE)[0];
const tinMelted = (context: LessonContext) => {
  const tin = named(context, 'Estaño');
  return (tin && context.lab.meltOf(tin)?.melted) ?? 0;
};
const tinIsLiquid = (context: LessonContext) => tinMelted(context) >= 1;

const casting: Lesson = {
  id: 'fundir',
  category: 'chemistry',
  title: 'Fundir y colar',
  summary: 'De un trozo de metal a un engranaje, con un horno, un crisol y un molde.',
  setup: staged((stage) => {
    const outlet = stage.put('electric.outlet', { x: 0.6, z: 2 });
    // En alto, para poder mirar dentro del horno estando de pie.
    stage.hang(BOX, [1.8, TABLE / 2, 2], {
      name: 'Mesa',
      materialId: 'concrete',
      anchored: true,
      params: { width: 1.4, height: TABLE, depth: 0.7 },
    });
    const side = 0.32;
    const [x, z] = [1.5, 1.95];
    const furnace = stage.hang(FURNACE, [x, TABLE + side / 2, z], {
      params: { target: 150, power: 3500, width: side, height: side, depth: side },
      anchored: true,
    });
    stage.join('cord', outlet, '+', furnace, '+');
    // Dentro, apoyado en el suelo de la cámara.
    const floor = TABLE + side * 0.18;
    stage.hang('chemistry.crucible', [x, floor + 0.051, z], { name: 'Crisol' });
    stage.hang(BOX, [x, floor + 0.027, z], {
      name: 'Estaño',
      materialId: 'tin',
      params: cube(0.03),
    });
    const params = { pattern: 2, size: 0.06, height: 0.008 };
    const mould = createEntity(MOULD, { params });
    const { min } = boundsOf(getEntityShapes(mould));
    stage.hang(MOULD, [2.1, TABLE - min[1], 2.1], { params, anchored: true });
  }),
  steps: [
    {
      kind: 'task',
      text: 'En el horno hay un crisol con estaño, que se funde a 232 °C. Sube la «Temperatura elegida» del horno e inicia.',
      hint: 'Selecciona el horno: está a 150 °C. Ponle 1000, para que vaya deprisa.',
      done: (context) =>
        context.lab.phase === 'running' && (furnaceOf(context)?.params.target ?? 0) > 240,
      note: 'La resistencia calienta la cámara, y la cámara, el crisol. El metal tarda más: el calor le llega el último.',
    },
    {
      kind: 'question',
      text: 'Cuando el estaño llegue a 232 °C empezará a fundirse. ¿Qué hará su temperatura mientras se funde?',
      options: ['Seguirá subiendo', 'Se quedará quieta', 'Bajará'],
      note: 'Apuntado. Mira su temperatura en el paso siguiente.',
    },
    {
      kind: 'task',
      text: 'Espera a que el estaño esté todo líquido: tarda un par de minutos.',
      hint: 'Con la puerta abierta el calor se escapa: ciérrala. Si tarda, sube la temperatura del horno.',
      goals: [
        {
          text: 'Temperatura del estaño',
          value: (context) => degrees(celsiusOf(context, 'Estaño')),
          met: (context) => celsiusOf(context, 'Estaño') > 231,
        },
        {
          text: 'Líquido del todo',
          value: (context) => `${Math.floor(tinMelted(context) * 100)} %`,
          met: tinIsLiquid,
        },
      ],
      done: tinIsLiquid,
      note: 'Se queda quieta: mientras se funde, todo el calor se gasta en soltar los átomos de su sitio. Es el calor latente, el mismo que gasta el hielo al derretirse.',
    },
    {
      kind: 'task',
      text: 'A pie, abre el horno, coge el crisol con las pinzas y viértelo en el molde.',
      hint: 'Todo con E: mira la puerta, después el crisol y, con él en las pinzas, el molde. No te entretengas, que se enfría.',
      done: (context) => all(context, MOULD).some((mould) => context.lab.mouldOf(mould) !== null),
      note: 'El metal toma la forma del hueco. Lo que no cabe rebosa: en un taller se recoge y se vuelve a fundir.',
    },
    {
      kind: 'task',
      text: 'Espera a que se ponga sólido y saca la pieza del molde.',
      hint: 'Deja antes el crisol en la mesa, con E. Mira el molde: cuando esté listo, E saca la pieza. Si no se llenó, sale solo un trozo: pulsa «Reiniciar» y viértelo todo.',
      done: (context) => all(context, GEAR).some(({ materialId }) => materialId === 'tin'),
      note: 'Un engranaje de estaño. Ya es una pieza de tu laboratorio: se puede montar en un eje, aunque quema un rato.',
    },
    {
      kind: 'question',
      text: 'Con este molde quieres hacer el mismo engranaje de aluminio, que es casi tres veces menos denso. ¿Cuánto hace falta?',
      options: ['El mismo peso', 'El mismo volumen, que pesa menos', 'Más volumen'],
      answer: 1,
      note: 'El hueco es el mismo, así que cabe el mismo volumen: m = ρ · V. Pero el aluminio se funde a 660 °C: el horno tendría que estar mucho más caliente.',
    },
  ],
  next: 'Mete también un cubo de plomo en el crisol. Sale soldadura, que se funde antes que cualquiera de los dos.',
};

export const heat: readonly Lesson[] = [calorimetry, casting];
