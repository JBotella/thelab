import { quatFromEuler } from '@/core/math';
import type { ConnectionRecord } from '@/entities/connections';
import type { EntityOptions } from '@/entities/registry';
import { named, riseOf } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BOX = 'primitive.box';
/** El eje Y de la pieza, en horizontal hacia el jugador. */
const FACING = quatFromEuler(Math.PI / 2, 0, 0);

const box = (
  name: string,
  materialId: 'steel' | 'concrete',
  [width, height, depth]: readonly [number, number, number],
  anchored = false,
): EntityOptions => ({ name, materialId, anchored, params: { width, height, depth } });

/** La cuerda que sale del tambor o llega a él, si no está rota. */
function rope(context: LessonContext): ConnectionRecord | undefined {
  const { entities, connections } = context.world;
  return Object.values(connections).find(
    ({ kind, a, b }) =>
      kind === 'rope' &&
      [a, b].some((id) => id !== null && entities[id]?.type === 'mechanics.drum'),
  );
}

const throughPulley = (context: LessonContext) => (rope(context)?.route?.length ?? 0) > 0;

const loadRise = (context: LessonContext) => {
  const load = named(context, 'Carga');
  return load ? riseOf(context, load) : 0;
};

export const lifting: readonly Lesson[] = [
  {
    id: 'polipasto',
    category: 'mechanics',
    title: 'La mitad de fuerza',
    summary: 'La polea móvil: cómo levantar lo que el motor no puede.',
    setup: staged((stage) => {
      for (const x of [1.1, 2.9]) {
        stage.hang(BOX, [x, 1.4, 2], box('Columna', 'concrete', [0.12, 2.8, 0.12], true));
      }
      stage.hang(BOX, [2, 2.85, 2], box('Viga', 'concrete', [1.92, 0.1, 0.2], true));
      const motor = stage.hang('motor.electric', [1.8, 2.4, 1.69], {
        anchored: true,
        params: { radius: 0.15, height: 0.3, speed: 20, torque: 100 },
        transform: { rotation: FACING },
      });
      const drum = stage.hang('mechanics.drum', [1.8, 2.4, 2], {
        params: { radius: 0.08, height: 0.3 },
        transform: { rotation: FACING },
      });
      stage.link('hinge', drum, motor);
      // La carga, con una polea entre dos chapas y un asa encima. La cuerda baja por la derecha
      // del tambor, y la polea queda debajo.
      const x = 2.008;
      const load = stage.hang(BOX, [x, 0.125, 2], box('Carga', 'steel', [0.25, 0.25, 0.25]));
      const plates = [-0.06, 0.06].map((side) =>
        stage.hang(BOX, [x, 0.45, 2 + side], box('Chapa', 'steel', [0.08, 0.4, 0.015])),
      );
      const handle = stage.hang(BOX, [x, 0.64, 2], box('Asa', 'steel', [0.04, 0.02, 0.12]));
      const pin = stage.hang('mechanics.axle', [x, 0.42, 2], {
        params: { radius: 0.015, height: 0.14 },
        transform: { rotation: FACING },
      });
      const pulley = stage.hang('mechanics.pulley', [x, 0.42, 2], {
        params: { radius: 0.15, height: 0.08 },
        transform: { rotation: FACING },
      });
      for (const piece of [...plates, handle, pin]) stage.link('weld', piece, load);
      stage.link('hinge', pulley, pin);
      stage.link('rope', drum, handle);
    }),
    steps: [
      {
        kind: 'task',
        text: 'El motor enrolla la cuerda en el tambor, y la cuerda está atada al asa de la carga, de unos 175 kg. Pulsa «Iniciar».',
        hint: 'Selecciona el tambor para ver la tensión de la cuerda en el inspector, en «Uniones».',
        done: (context) => {
          const link = rope(context);
          const tension = link ? (context.lab.ropeReading(link)?.tension ?? 0) : 0;
          return (
            context.lab.elapsed > 1.5 &&
            !throughPulley(context) &&
            tension > 300 &&
            loadRise(context) < 0.03
          );
        },
        note: 'No puede. La carga pesa unos 1700 N, y el motor solo tira de la cuerda con 1250.',
      },
      {
        kind: 'question',
        text: 'Si la cuerda baja, pasa por la polea de la carga y vuelve a subir hasta la viga, ¿cuántos tramos aguantarán el peso?',
        options: ['Uno', 'Dos', 'Ninguno: lo aguanta la polea'],
        answer: 1,
        note: 'Dos: el que sube al tambor y el que sube a la viga. Cada uno aguanta la mitad.',
      },
      {
        kind: 'task',
        text: 'Detén, quita la cuerda y ata otra: haz clic en el tambor, en la polea y en la cara de abajo de la viga.',
        hint: 'La cuerda se quita en el inspector del tambor, en «Uniones». Para atar otra, pulsa U y elige Cuerda.',
        category: 'mechanics',
        done: throughPulley,
        note: 'Eso es una polea móvil: sube con la carga.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar».',
        hint: 'Si no sube, mira que la cuerda pase por la polea y acabe en la viga, casi encima de la carga.',
        done: (context) => throughPulley(context) && loadRise(context) > 0.3,
        note: 'El mismo motor la levanta. Mira la tensión: es más o menos la mitad del peso.',
      },
      {
        kind: 'question',
        text: 'Se levanta con la mitad de fuerza. ¿Qué se pierde a cambio?',
        options: ['Nada', 'Hay que recoger el doble de cuerda', 'La carga pesa el doble al bajar'],
        answer: 1,
        note: 'Para subirla un metro hay que recoger dos de cuerda. Como en la palanca: se gana fuerza y se pierde recorrido.',
      },
    ],
    next: 'Añade una polea en la viga y ata la cuerda al asa: con tres tramos, cada uno aguanta un tercio.',
  },
];
