import { distance, quatFromEuler, type Vec3 } from '@/core/math';
import { all, isStopped } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const MOON = 1.62;

const isOnMoon = ({ world }: LessonContext) => Math.abs(world.simulation.gravity[1] + MOON) < 0.01;

const haveLanded = (context: LessonContext) => {
  const balls = all(context, 'primitive.sphere');
  return (
    context.lab.phase === 'running' &&
    balls.length >= 2 &&
    balls.every(({ id, params }) => context.lab.poseOf(id)!.position[1] < params.radius! + 0.1)
  );
};

const cubesOf = (context: LessonContext) => all(context, 'primitive.box');

/** m que se ha movido cada cubo desde su sitio. */
const cubeSlides = (context: LessonContext) =>
  cubesOf(context).map(({ id, transform }) =>
    distance((context.lab.poseOf(id) ?? transform).position, transform.position),
  );
const isStill = (moved: number) => moved < 0.1;

/** Los dos péndulos de igual largo. */
const LONG = ['Acero', 'Madera'] as const;

/** Los dos han llegado a la vez al otro lado. */
const haveCrossed = (context: LessonContext) => {
  const balls = LONG.map((wanted) =>
    Object.values(context.world.entities).find(({ name }) => name === wanted),
  );
  return balls.every((ball) => ball && (context.lab.poseOf(ball.id)?.position[0] ?? 2) < 1.5);
};

export const motion: readonly Lesson[] = [
  {
    id: 'caida',
    category: 'construction',
    title: 'Qué cae antes',
    summary: 'La gravedad, y cómo se maneja la simulación.',
    setup: staged((stage) => {
      const params = { radius: 0.2 };
      stage.hang('primitive.sphere', [2, 4, 2], { name: 'Acero', materialId: 'steel', params });
      stage.hang('primitive.sphere', [2.8, 4, 2], { name: 'Madera', materialId: 'wood', params });
    }),
    steps: [
      {
        kind: 'question',
        text: 'Hay dos bolas iguales a 4 m de altura. La de acero pesa más de diez veces más que la de madera. ¿Cuál llegará antes al suelo?',
        options: ['La de acero', 'La de madera', 'Las dos a la vez'],
        note: 'Apuntado. Lo mejor es probarlo.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar», arriba, y míralas caer.',
        hint: 'También vale la tecla P. Si te lo pierdes, pulsa «Reiniciar» (tecla I) y vuelven a su sitio.',
        done: haveLanded,
        note: 'Llegan a la vez. La Tierra tira más de la de acero, pero también cuesta más moverla, y una cosa compensa la otra. Una pluma cae despacio solo porque la frena el aire.',
      },
      {
        kind: 'task',
        text: 'Ahora, en la Luna. Pulsa «Detener» y elige «Luna» en la lista de la gravedad, arriba, junto al tiempo.',
        hint: 'Está en la misma barra que «Iniciar». Si estás a pie, pulsa Tab para tener el ratón.',
        done: (context) => isStopped(context) && isOnMoon(context),
        note: 'En la Luna la gravedad es seis veces menor: 1,62 m/s² en lugar de 9,81.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y fíjate en el tiempo que tardan.',
        hint: 'El tiempo está en la barra de arriba. Si seleccionas una bola, el inspector enseña su velocidad.',
        done: (context) => isOnMoon(context) && haveLanded(context),
        note: 'En la Tierra tardan 0,9 s; en la Luna, 2,2 s. Depende de la altura y de la gravedad, no del peso: t = √(2 · h / g).',
      },
      {
        kind: 'question',
        text: 'Si las soltaras desde cuatro veces más alto, ¿cuánto tardarían?',
        options: ['El doble', 'Cuatro veces más', 'Lo mismo'],
        answer: 0,
        note: 'El doble. Al caer van cada vez más deprisa, así que el último tramo se hace mucho antes que el primero.',
      },
    ],
    next: 'Sube una bola y calcula cuánto tardará antes de probarlo. O elige «Sin gravedad» y mira qué pasa.',
  },
  {
    id: 'rozamiento',
    category: 'construction',
    title: 'Quién resbala',
    summary: 'El rozamiento, y de qué depende.',
    setup: staged((stage) => {
      const [width, height, depth, side] = [2.4, 1.2, 2, 0.3];
      const slope = Math.atan(height / depth);
      stage.hang('primitive.ramp', [2, height / 2, 2], {
        anchored: true,
        materialId: 'steel',
        params: { width, height, depth },
      });
      // Cerca de lo alto, apoyados en la pendiente.
      const along = 0.3;
      const y = height * (1 - along) + (side / 2) * Math.cos(slope);
      const z = 2 - depth / 2 + depth * along + (side / 2) * Math.sin(slope);
      const cubes = [
        ['Caucho', 'rubber'],
        ['Madera', 'wood'],
        ['Plástico', 'plastic'],
      ] as const;
      cubes.forEach(([name, materialId], i) =>
        stage.hang('primitive.box', [1.2 + i * 0.8, y, z], {
          name,
          materialId,
          params: { width: side, height: side, depth: side },
          transform: { rotation: quatFromEuler(slope, 0, 0) },
        }),
      );
    }),
    steps: [
      {
        kind: 'question',
        text: 'Hay tres cubos iguales en una rampa: de caucho, de madera y de plástico. ¿Cuál aguantará sin resbalar?',
        options: ['El de caucho', 'El de madera', 'El de plástico'],
        note: 'Apuntado. Vamos a verlo.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y mira qué hace cada uno.',
        hint: 'El de caucho, la goma de las ruedas, es el negro de la izquierda.',
        done: (context) => {
          const slides = cubeSlides(context);
          return context.lab.elapsed > 2 && slides.some((d) => d > 0.3) && slides.some(isStill);
        },
        note: 'El caucho se agarra. El rozamiento depende de los dos materiales que se tocan: por eso las ruedas y las suelas son de goma.',
      },
      {
        kind: 'question',
        text: 'Si el cubo de madera pesara el doble, ¿resbalaría?',
        options: ['No, se agarraría más', 'Sí, igual que antes', 'Sí, más deprisa'],
        answer: 1,
        note: 'Igual. Con más peso se aprieta más contra la rampa y roza más, pero también tira más hacia abajo: una cosa compensa la otra.',
      },
      {
        kind: 'task',
        text: 'Consigue que ninguno de los tres resbale, sin quitar cubos ni fijarlos.',
        hint: 'Detén la simulación y cambia el material de la rampa, o el de los cubos que resbalan.',
        done: (context) => {
          const slides = cubeSlides(context);
          const loose = cubesOf(context).every(({ anchored }) => !anchored);
          return context.lab.elapsed > 2 && loose && slides.length >= 3 && slides.every(isStill);
        },
        note: 'Si el agarre es mayor que la pendiente, nada se mueve: μ > tan α. Esta rampa sube 60 cm por metro, así que hace falta un μ de más de 0,6.',
      },
      {
        kind: 'question',
        text: '¿Por qué es peligroso conducir con hielo?',
        options: ['El coche pesa menos', 'El motor pierde fuerza', 'Las ruedas casi no rozan'],
        answer: 2,
        note: 'Sin rozamiento no se puede frenar, ni girar, ni siquiera arrancar: es lo que permite empujar el suelo.',
      },
    ],
    next: 'Cambia un cubo por una Esfera del mismo material. Rueda aunque el cubo se quede quieto.',
  },
  {
    id: 'pendulo',
    category: 'construction',
    title: 'El reloj de péndulo',
    summary: 'De qué depende lo que tarda en ir y volver.',
    setup: staged((stage) => {
      const [top, angle] = [2.5, 0.45];
      const stand = { anchored: true, materialId: 'concrete' } as const;
      const beam = stage.hang('primitive.box', [2, top, 2], {
        ...stand,
        name: 'Viga',
        params: { width: 0.2, height: 0.1, depth: 2.2 },
      });
      for (const z of [0.95, 3.05]) {
        stage.hang('primitive.box', [2, top / 2 - 0.025, z], {
          ...stand,
          name: 'Columna',
          params: { width: 0.1, height: top - 0.05, depth: 0.1 },
        });
      }
      const hung = [
        [LONG[0], 'steel', 1.6, -0.6],
        [LONG[1], 'wood', 1.6, 0],
        ['Corto', 'steel', 0.4, 0.6],
      ] as const;
      for (const [name, materialId, length, offset] of hung) {
        const at = (along: number): Vec3 => [
          2 + Math.sin(angle) * along,
          top - 0.05 - Math.cos(angle) * along,
          2 + offset,
        ];
        const rod = stage.hang('primitive.bar', at(length / 2), {
          name: 'Varilla',
          // Ligera, para que casi todo el peso esté en la bola.
          materialId: 'wood',
          params: { radius: 0.008, height: length },
          transform: { rotation: quatFromEuler(0, 0, angle) },
        });
        const ball = stage.hang('primitive.sphere', at(length), {
          name,
          materialId,
          params: { radius: 0.12 },
        });
        stage.link('weld', ball, rod);
        stage.link('hinge', rod, beam, {
          anchorA: [0, length / 2, 0],
          anchorB: [0, -0.05, offset],
          axis: [0, 0, 1],
        });
      }
    }),
    steps: [
      {
        kind: 'question',
        text: 'Hay dos péndulos igual de largos, uno de acero y otro de madera. El de acero pesa doce veces más. ¿Cuál irá más deprisa?',
        options: ['El de acero', 'El de madera', 'Irán a la vez'],
        note: 'Apuntado. Vamos a verlo.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y míralos ir y volver.',
        hint: 'También vale la tecla P.',
        done: haveCrossed,
        note: 'Van a la vez. Como al caer, el peso no importa: más peso tira más, pero también cuesta más moverlo.',
      },
      {
        kind: 'question',
        text: 'Mira el tercero, que es cuatro veces más corto. ¿Cuántas veces va y vuelve mientras los largos lo hacen una?',
        options: ['Una', 'Dos', 'Cuatro'],
        answer: 1,
        note: 'Dos. El tiempo crece con la raíz del largo: T = 2π · √(L / g). Cuatro veces más largo, el doble de tiempo.',
      },
      {
        kind: 'task',
        text: 'Llévalos a la Luna: detén la simulación, elige «Luna» en la gravedad e inicia otra vez.',
        hint: 'La gravedad está en la barra de arriba, junto al tiempo.',
        done: (context) => isOnMoon(context) && haveCrossed(context),
        note: 'Van mucho más despacio: con seis veces menos gravedad, tardan dos veces y media más.',
      },
      {
        kind: 'question',
        text: 'Un reloj de péndulo se retrasa un poco cada día. ¿Cómo se arregla?',
        options: ['Con un péndulo más corto', 'Con un péndulo más largo', 'Con más peso'],
        answer: 0,
        note: 'Acortándolo, va más deprisa. Los relojes antiguos llevan debajo un tornillo para subir o bajar el peso.',
      },
    ],
    next: 'Detén la simulación, cambia el material de las bolas y comprueba que siguen yendo a la vez.',
  },
];
