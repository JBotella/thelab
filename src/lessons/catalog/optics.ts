import { distance, quatFromEuler, type Vec3 } from '@/core/math';
import { all, BULB, litBulbs, named } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const LASER = 'optics.laser';
const LAMP = 'optics.lamp';
const LENS = 'optics.converging';
const PRISM = 'optics.prism';

const isOn = ({ lab }: LessonContext) => lab.phase === 'running';
/** Los rayos que acaban en una pieza con ese nombre. */
const raysOn = (context: LessonContext, name: string) => {
  const target = named(context, name);
  return context.lab.lightPaths.filter(({ end }) => target && end === target.id);
};
/** m entre los dos rayos que caen más separados en una pieza; null si no están todos. */
const spreadOn = (context: LessonContext, name: string): number | null => {
  const ends = raysOn(context, name).map(({ points }) => points.at(-1)!);
  if (ends.length < 2 || ends.length < context.lab.lightPaths.length) return null;
  return Math.max(...ends.flatMap((a) => ends.map((b) => distance(a, b))));
};
const screen = (x: number, z: number, depth: number) =>
  [
    'primitive.box',
    [x, 0.4, z] as Vec3,
    {
      name: 'Pantalla',
      materialId: 'plastic-white' as const,
      anchored: true,
      params: { width: 0.05, height: 0.8, depth },
    },
  ] as const;

export const reflection: Lesson = {
  id: 'reflejo',
  category: 'optics',
  title: 'La luz dobla la esquina',
  summary: 'Con un espejo, un láser enciende una bombilla que no tiene delante.',
  setup: staged((stage) => {
    stage.put(LASER, { x: 0, z: 1 }, { anchored: true });
    stage.hang('primitive.box', [3, 0.4, 1], {
      name: 'Muro',
      materialId: 'wood',
      anchored: true,
      params: { width: 0.2, height: 0.8, depth: 1 },
    });
    const sensor = stage.hang('automation.light', [1.5, 0.2, 3.5], {
      anchored: true,
      transform: { rotation: quatFromEuler(-Math.PI / 2, 0, 0) },
    });
    const battery = stage.put('electric.battery', { x: 2.6, z: 3.6 });
    const bulb = stage.put(BULB, { x: 2.6, z: 2.8 }, { params: { power: 40 } });
    stage.join('wire', battery, '+', sensor, 'a');
    stage.join('wire', sensor, 'b', bulb, 'a');
    stage.join('wire', bulb, 'b', battery, '-');
  }),
  steps: [
    {
      kind: 'question',
      text: 'El láser da en el muro. El sensor de luz está a un lado. ¿Cómo hacer que le llegue el rayo sin mover nada?',
      options: ['Con un espejo en medio', 'Con más potencia', 'Con una lente'],
      answer: 0,
      note: 'La luz va siempre recta. Para que cambie de camino hay que ponerle algo delante.',
    },
    {
      kind: 'task',
      text: 'Pon un espejo en el camino del rayo, justo enfrente del sensor, y gíralo 45 grados.',
      hint: 'Está en Óptica. Colócalo sobre el rayo y gíralo con la herramienta de rotar, tecla R. Si el rayo sale para el otro lado, gíralo al revés.',
      category: 'optics',
      done: (context) =>
        all(context, 'automation.light').some(({ id }) =>
          context.lab.lightPaths.some(({ end }) => end === id),
        ),
      note: 'El rayo sale con el mismo ángulo con el que llega. Llega a 45 grados y sale a 45: en total, una esquina de 90.',
    },
    {
      kind: 'task',
      text: 'Pulsa «Iniciar».',
      hint: 'Si la bombilla no luce, mira que el rayo dé en el sensor.',
      done: (context) => isOn(context) && litBulbs(context) > 0,
      note: 'El sensor cierra el circuito mientras le da la luz. Crúzate en el camino y verás apagarse la bombilla.',
    },
    {
      kind: 'question',
      text: 'Si giras el espejo 10 grados más, ¿cuánto se desvía el rayo?',
      options: ['10 grados', '20 grados', 'Nada'],
      answer: 1,
      note: 'El doble: cambian a la vez el ángulo de llegada y el de salida.',
    },
  ],
  next: 'Añade un segundo espejo y lleva el rayo hasta detrás del muro.',
};

export const focusing: Lesson = {
  id: 'foco',
  category: 'optics',
  title: 'Un punto de luz',
  summary: 'Una lente junta los rayos. Encuentra su foco.',
  setup: staged((stage) => {
    stage.put(LASER, { x: 0, z: 2 }, { anchored: true, params: { rays: 5 } });
    stage.hang(...screen(2.4, 2, 1));
  }),
  steps: [
    {
      kind: 'task',
      text: 'Pon una lente convergente delante del láser, de modo que la crucen los cinco rayos y lleguen a la pantalla.',
      hint: 'Está en Óptica. Colócala centrada en el rayo de en medio, cerca del láser.',
      category: 'optics',
      done: (context) =>
        all(context, LENS).length > 0 &&
        context.lab.lightPaths.filter(({ points }) => points.length === 4).length === 5 &&
        raysOn(context, 'Pantalla').length === 5,
      note: 'Los rayos se cruzan y luego se separan. Donde se cruzan está el foco, a 0,8 m de esta lente.',
    },
    {
      kind: 'task',
      text: 'Mueve la pantalla o la lente hasta que los cinco rayos caigan en un solo punto.',
      hint: 'Tiene que haber 0,8 m del centro de la lente a la cara de la pantalla. Muévela con las flechas del gizmo.',
      done: (context) => {
        const spread = spreadOn(context, 'Pantalla');
        return all(context, LENS).length > 0 && spread !== null && spread < 0.01;
      },
      note: 'Toda la luz en un punto. Así quema una lupa al sol, y así se forma la imagen en el fondo del ojo.',
    },
    {
      kind: 'question',
      text: 'Quien es miope ve borroso porque el foco cae antes del fondo del ojo. ¿Qué lente lo arregla?',
      options: ['Una convergente', 'Una divergente'],
      answer: 1,
      note: 'Abre un poco los rayos antes de entrar, y el foco se va más atrás.',
    },
    {
      kind: 'task',
      text: 'Cambia la distancia focal de la lente a menos de 0,5 m y vuelve a juntar los rayos en la pantalla.',
      hint: 'Selecciona la lente: la distancia focal está en el inspector. Después acerca la pantalla a esa distancia.',
      done: (context) => {
        const spread = spreadOn(context, 'Pantalla');
        const strong = all(context, LENS).some(({ params }) => params.focal! < 0.5);
        return strong && spread !== null && spread < 0.01;
      },
      note: 'Cuanto más abombada es, más dobla la luz. La potencia de unas gafas, en dioptrías, es 1 entre la focal en metros.',
    },
  ],
  next: 'Pon dos lentes con el mismo foco en medio: los rayos vuelven a salir en paralelo. Es un telescopio.',
};

export const rainbow: Lesson = {
  id: 'arcoiris',
  category: 'optics',
  title: 'Los colores del blanco',
  summary: 'Repite el experimento de Newton: saca un arcoíris de un rayo blanco.',
  setup: staged((stage) => {
    stage.put(LAMP, { x: 0, z: 3 }, { anchored: true });
    stage.hang('primitive.box', [2, 0.4, 0.3], {
      name: 'Pantalla',
      materialId: 'plastic-white',
      anchored: true,
      params: { width: 3, height: 0.8, depth: 0.05 },
    });
  }),
  steps: [
    {
      kind: 'task',
      text: 'Pon un prisma en el camino del rayo, a menos de un metro del foco.',
      hint: 'Está en Óptica. Colócalo centrado en el rayo, sin girarlo.',
      category: 'optics',
      done: (context) => {
        const spread = spreadOn(context, 'Pantalla');
        return all(context, PRISM).length > 0 && spread !== null && spread > 0.1;
      },
      note: 'Los colores ya estaban en la luz blanca. El prisma solo los separa.',
    },
    {
      kind: 'question',
      text: '¿Qué color se ha desviado más de su camino?',
      options: ['El rojo', 'El verde', 'El violeta'],
      answer: 2,
      note: 'El vidrio frena un poco más el violeta, y lo que más frena es lo que más se dobla.',
    },
    {
      kind: 'task',
      text: 'Cambia el material del prisma a «Vidrio», el de las ventanas, y compara.',
      hint: 'Selecciona el prisma y elige el material en el inspector.',
      done: (context) => {
        const prism = all(context, PRISM)[0];
        const spread = spreadOn(context, 'Pantalla');
        return prism?.materialId === 'glass' && spread !== null && spread > 0.01;
      },
      note: 'Dobla menos y separa mucho menos. Las buenas lentes combinan los dos vidrios para que no se vean bordes de colores.',
    },
  ],
  next: 'Pon una lente convergente detrás del prisma e intenta juntar los colores para volver a tener blanco.',
};
