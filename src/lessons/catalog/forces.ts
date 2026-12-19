import { getEntityMass } from '@/entities/mass';
import type { ConnectionRecord } from '@/entities/connections';
import type { EntityOptions } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { all } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BOX = 'primitive.box';

/** Cubo de acero: así su peso se ve en su tamaño. */
const steelCube = (name: string, side: number): EntityOptions => ({
  name,
  materialId: 'steel',
  params: { width: side, height: side, depth: side },
});
/** Parte de la estructura: no se mueve. */
const fixed = (name: string, width: number, height: number, depth: number): EntityOptions => ({
  name,
  anchored: true,
  materialId: 'concrete',
  params: { width, height, depth },
});

/** Las dos cajas sueltas, de más a menos pesada. */
const weights = (context: LessonContext): EntityRecord[] =>
  all(context, BOX)
    .filter(({ anchored, materialId }) => !anchored && materialId === 'steel')
    .sort((a, b) => getEntityMass(b) - getEntityMass(a));

/** m que ha subido una pieza desde donde se construyó. */
const riseOf = ({ lab }: LessonContext, { id, transform }: EntityRecord) =>
  (lab.poseOf(id) ?? transform).position[1] - transform.position[1];

/** El muelle, con lo que cuelga de él. */
function hanging({
  world,
}: LessonContext): { spring: ConnectionRecord; load: EntityRecord } | null {
  const spring = Object.values(world.connections).find(({ kind }) => kind === 'spring');
  const load = spring && world.entities[spring.a];
  return spring && load ? { spring, load } : null;
}

/** El peso cuelga quieto y el muelle mide lo que dice la ley de Hooke, entre esos dos límites. */
function hangsStill(context: LessonContext, min: number, max: number): boolean {
  const found = hanging(context);
  if (!found) return false;
  const { spring, load } = found;
  const gravity = -context.world.simulation.gravity[1];
  const expected = (getEntityMass(load) * gravity) / spring.params.stiffness!;
  const stretch = -riseOf(context, load);
  const still = context.lab.motionOf(load.id).speed < 0.03 && Math.abs(stretch - expected) < 0.03;
  return still && stretch > min && stretch < max;
}

export const forces: readonly Lesson[] = [
  {
    id: 'palanca',
    category: 'construction',
    title: 'Dadme un punto de apoyo',
    summary: 'La palanca: cómo algo ligero levanta algo pesado.',
    setup: staged((stage) => {
      const support = stage.hang(BOX, [2, 0.25, 2], fixed('Apoyo', 0.12, 0.5, 0.4));
      const plank = stage.hang(BOX, [2, 0.54, 2], {
        name: 'Tabla',
        materialId: 'wood',
        params: { width: 4, height: 0.08, depth: 0.4 },
      });
      stage.link('hinge', plank, support, { anchorA: [0, -0.04, 0], axis: [0, 0, 1] });
      stage.hang(BOX, [1.5, 0.71, 2], steelCube('Pesada', 0.26));
      stage.hang(BOX, [2.5, 0.67, 2], steelCube('Ligera', 0.18));
    }),
    steps: [
      {
        kind: 'task',
        text: 'La caja grande pesa el triple que la pequeña, y las dos están a medio metro del apoyo. Pulsa «Iniciar» y mira hacia dónde cae la tabla.',
        hint: 'También vale la tecla P.',
        done: (context) => {
          const [heavy] = weights(context);
          return heavy !== undefined && riseOf(context, heavy) < -0.05;
        },
        note: 'Gana la pesada, como era de esperar.',
      },
      {
        kind: 'question',
        text: 'Sin cambiar los pesos, ¿puede la ligera levantar a la pesada?',
        options: ['No, pesa demasiado poco', 'Sí, si se pone en el sitio adecuado'],
        note: 'Apuntado. Compruébalo.',
      },
      {
        kind: 'task',
        text: 'Detén la simulación y mueve las cajas por la tabla hasta que la ligera levante a la pesada.',
        hint: 'Arrastra la ligera hacia su extremo de la tabla. Tiene que quedar a más del triple de distancia del apoyo que la otra.',
        done: (context) => {
          const [heavy, light] = weights(context);
          return (
            heavy !== undefined &&
            light !== undefined &&
            getEntityMass(heavy) > getEntityMass(light) * 2.5 &&
            riseOf(context, heavy) > 0.05 &&
            riseOf(context, light) < -0.05
          );
        },
        note: 'Cuenta el peso por la distancia al apoyo: eso es el momento, M = F · d. Con el triple de distancia basta un tercio del peso.',
      },
      {
        kind: 'question',
        text: 'La ligera ha bajado mucho y la pesada ha subido poco. ¿Por qué?',
        options: [
          'Porque la tabla se dobla',
          'Se gana fuerza a cambio de recorrido',
          'Porque la pesada roza más',
        ],
        answer: 1,
        note: 'Nadie regala nada: con el triple de fuerza se avanza un tercio. El trabajo, fuerza por recorrido, es el mismo en los dos lados.',
      },
      {
        kind: 'question',
        text: '¿Dónde hay que empujar una puerta para abrirla con menos esfuerzo?',
        options: ['Junto a las bisagras', 'En el centro', 'Lejos de las bisagras'],
        answer: 2,
        note: 'Lejos, y por eso el pomo está en el otro lado. Una llave larga, unas tijeras o un abrebotellas son la misma idea.',
      },
    ],
    next: 'Cambia el material de la ligera a hormigón y busca dónde hay que poner la pesada para que aún la levante.',
  },
  {
    id: 'muelle',
    category: 'mechanics',
    title: 'El muelle que pesa',
    summary: 'La ley de Hooke: cómo funcionan una balanza y un coche.',
    setup: staged((stage) => {
      for (const x of [1.4, 2.6]) {
        stage.hang(BOX, [x, 1.25, 2], fixed('Columna', 0.1, 2.5, 0.1));
      }
      const beam = stage.hang(BOX, [2, 2.55, 2], fixed('Viga', 1.3, 0.1, 0.1));
      const load = stage.hang(BOX, [2, 1.6, 2], steelCube('Peso', 0.18));
      stage.link(
        'spring',
        load,
        beam,
        { anchorA: [0, 0.09, 0], anchorB: [0, -0.05, 0] },
        { stiffness: 1000, damping: 200 },
      );
    }),
    steps: [
      {
        kind: 'task',
        text: 'De este muelle cuelga un peso de 46 kg. Pulsa «Iniciar» y espera a que se quede quieto.',
        hint: 'Tarda unos segundos en dejar de moverse.',
        done: (context) => hangsStill(context, 0.35, 1),
        note: 'Se ha estirado unos 45 cm. El peso tira con 450 N y el muelle, de 1000 N/m, tira hacia arriba con lo mismo: F = k · x.',
      },
      {
        kind: 'question',
        text: 'Con un muelle el doble de rígido, ¿cuánto se estirará?',
        options: ['El doble', 'Lo mismo', 'La mitad'],
        note: 'Apuntado. Vamos a verlo.',
      },
      {
        kind: 'task',
        text: 'Detén la simulación, selecciona el peso y ponle al muelle una Rigidez de 2000 N/m. Inicia otra vez y espera.',
        hint: 'La Rigidez está en el inspector, en «Uniones», debajo de «Muelle».',
        done: (context) => hangsStill(context, 0.18, 0.27),
        note: 'La mitad: unos 22 cm. Como se estira en proporción al peso, sirve para pesar. Así funciona una balanza de muelle.',
      },
      {
        kind: 'task',
        text: 'Ahora baja la Amortiguación a 10 N·s/m e inicia otra vez.',
        hint: 'Está junto a la Rigidez. Recuerda detener antes la simulación.',
        done: (context) => {
          const found = hanging(context);
          return (
            found !== null &&
            found.spring.params.damping! <= 20 &&
            context.lab.motionOf(found.load.id).speed > 0.3
          );
        },
        note: 'No para de botar: sube y baja una vez por segundo, más o menos. La amortiguación es lo que gasta esa energía.',
      },
      {
        kind: 'question',
        text: 'La suspensión de un coche lleva muelles y amortiguadores. ¿Qué pasaría sin los amortiguadores?',
        options: [
          'Se hundiría hasta el suelo',
          'Seguiría botando después de cada bache',
          'Iría más duro',
        ],
        answer: 1,
        note: 'Seguiría botando. El muelle aguanta el peso y absorbe el golpe; el amortiguador hace que el vaivén se acabe pronto.',
      },
    ],
    next: 'Cuelga otro peso del primero con un segundo muelle y mira cómo se pasan el movimiento.',
  },
];
