import { quatFromEuler, rotate } from '@/core/math';
import { controlOf } from '@/systems/electricity/terminals';
import { all, mounted, named, rpm, spinOf } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BOX = 'primitive.box';
const BEVEL = 'mechanics.bevel';
const AXLE = 'mechanics.axle';
const MOTOR = 'motor.electric';
const SERVO = 'motor.servo';

const post = (name: string, width: number, height: number, depth: number) => ({
  name,
  anchored: true,
  materialId: 'concrete' as const,
  params: { width, height, depth },
});

/** Veces que gira el eje tumbado por cada vuelta del motor; 0 si el motor no gira. */
function cornerRatio(context: LessonContext): number {
  const drive = spinOf(context, mounted(context, BEVEL, MOTOR)[0]);
  return drive > rpm(5) ? spinOf(context, named(context, 'Eje tumbado')) / drive : 0;
}

/** Grados que se levanta la barrera sobre la horizontal. */
function barrierAngle(context: LessonContext): number {
  const arm = named(context, 'Brazo');
  const pose = arm && context.lab.poseOf(arm.id);
  if (!pose) return 0;
  const [x, y] = rotate(pose.rotation, [1, 0, 0]);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

const servoAngle = (context: LessonContext) => {
  const [servo] = all(context, SERVO);
  return servo ? controlOf(context.world, servo) : 0;
};

export const turning: readonly Lesson[] = [
  {
    id: 'esquina',
    category: 'mechanics',
    title: 'Girar la esquina',
    summary: 'Los engranajes cónicos: llevar el giro de un eje a otro en ángulo recto.',
    setup: staged((stage) => {
      const motor = stage.put(MOTOR, { x: 1.6, z: 2 }, { params: { speed: 30 } });
      const bevel = stage.put(BEVEL, { on: motor, y: 0.4 });
      // Donde engrana un cónico igual: medio diámetro por encima de los dientes del primero.
      const y = bevel.transform.position[1] + 0.27;
      const lying = quatFromEuler(0, 0, Math.PI / 2);
      const axle = stage.hang(AXLE, [2.6, y, 2], {
        name: 'Eje tumbado',
        params: { radius: 0.03, height: 1.8 },
        transform: { rotation: lying },
      });
      const wheel = stage.hang('mechanics.wheel', [3.4, y, 2], {
        params: { radius: 0.35, height: 0.1 },
        transform: { rotation: lying },
      });
      stage.link('weld', wheel, axle);
      const height = y - 0.04;
      const posts = [2.6, 3.1].map((x) =>
        stage.hang(BOX, [x, height / 2, 2], post('Soporte', 0.08, height, 0.2)),
      );
      stage.link('hinge', axle, posts[0]!, { axis: [0, 1, 0] });
    }),
    steps: [
      {
        kind: 'task',
        text: 'El motor gira de pie y la rueda está en un eje tumbado. Pon otro Engranaje cónico en el eje tumbado, junto al del motor.',
        hint: 'Está en Mecánica. Señala el eje cerca del motor: se desliza solo hasta que los dientes se tocan.',
        category: 'mechanics',
        done: (context) => mounted(context, BEVEL, AXLE).length > 0,
        note: 'Sus dientes van en un cono. Con los dos conos a 45°, los ejes forman un ángulo recto.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y comprueba que la rueda gira.',
        hint: 'Si no gira, quita el cónico y vuelve a ponerlo más cerca del motor. Tienen que tocarse.',
        done: (context) => cornerRatio(context) > 0.8,
        note: 'El giro ha doblado la esquina. Como los dos tienen los mismos dientes, los dos ejes van a la misma velocidad.',
      },
      {
        kind: 'question',
        text: 'Quieres que la rueda vaya el doble de deprisa sin tocar el motor. ¿Qué cónico hay que hacer más grande?',
        options: ['El del motor', 'El de la rueda', 'Los dos'],
        note: 'Apuntado. Pruébalo.',
      },
      {
        kind: 'task',
        text: 'Detén y consigue que la rueda gire unas dos veces más deprisa que el motor.',
        hint: 'Quita el cónico de la rueda, pon 32 dientes al del motor y vuelve a colocar el otro: ahora engrana más lejos.',
        done: (context) => cornerRatio(context) > 1.8,
        note: 'El grande va en el motor. Cada vuelta suya empuja 32 dientes, y el de 16 tiene que dar dos vueltas para seguirlo.',
      },
      {
        kind: 'question',
        text: '¿Dónde hay engranajes cónicos en un coche de tracción trasera?',
        options: [
          'En el volante',
          'En el eje trasero, entre el motor y las ruedas',
          'En los limpiaparabrisas',
        ],
        answer: 1,
        note: 'En el diferencial. El giro llega por un eje a lo largo del coche y tiene que salir hacia los lados, hacia las ruedas.',
      },
    ],
    next: 'Pon un tercer cónico enfrente del que has colocado, en otro eje tumbado: los dos lados girarán en sentidos contrarios.',
  },
  {
    id: 'servo',
    category: 'motors',
    title: 'Un brazo que obedece',
    summary: 'El servo, que va a un ángulo y se queda ahí, y los topes de una bisagra.',
    setup: staged((stage) => {
      stage.hang(BOX, [1.4, 0.5, 2], post('Poste', 0.2, 1, 0.2));
      const servo = stage.hang(SERVO, [1.4, 0.9, 2.2], {
        anchored: true,
        params: { size: 0.2 },
        transform: { rotation: quatFromEuler(Math.PI / 2, 0, 0) },
      });
      const arm = stage.hang(BOX, [1.95, 0.9, 2.31], {
        name: 'Brazo',
        materialId: 'wood',
        params: { width: 1.2, height: 0.1, depth: 0.05 },
      });
      stage.link('hinge', arm, servo, { anchorA: [-0.55, 0, -0.025], axis: [0, 0, 1] });
    }),
    steps: [
      {
        kind: 'question',
        text: 'Esta barrera la mueve un servo. ¿En qué se diferencia de un motor corriente?',
        options: ['Gira más deprisa', 'Va a un ángulo y se queda ahí', 'No necesita energía'],
        answer: 1,
        note: 'Se le pide un ángulo, no una velocidad. Mide dónde está, y empuja hasta llegar. Si algo lo aparta, vuelve.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar», selecciona el servo y lleva su Ángulo a 90° para levantar la barrera.',
        hint: 'El Ángulo está en el inspector. A pie, mira el servo y gira la rueda del ratón.',
        done: (context) => context.lab.phase === 'running' && barrierAngle(context) > 80,
        note: 'Arriba, y sostiene su peso sin caerse. Prueba otros ángulos: siempre va al que le pides.',
      },
      {
        kind: 'task',
        text: 'Imagina un techo bajo. Detén, selecciona el brazo y pon el Tope hacia delante de su bisagra a 45°. Inicia con el servo a 90°.',
        hint: 'El tope está en el inspector del brazo, en «Uniones», debajo de «Bisagra».',
        done: (context) => {
          const angle = barrierAngle(context);
          return servoAngle(context) >= 80 && angle > 38 && angle < 52 && context.lab.elapsed > 2;
        },
        note: 'El servo quiere llegar a 90°, pero el tope lo para a 45°. En las máquinas de verdad, un tope evita que un error rompa algo.',
      },
      {
        kind: 'question',
        text: 'Si el brazo fuera el doble de largo, con el mismo peso repartido, ¿cuánto par necesitaría el servo para levantarlo?',
        options: ['El mismo', 'El doble', 'La mitad'],
        answer: 1,
        note: 'El doble: el peso queda, de media, al doble de distancia. M = F · d, como en la palanca. Por eso los brazos de robot son ligeros en la punta.',
      },
    ],
    next: 'Conecta otro servo al final del brazo, con otro brazo en su eje: ya tienes un robot de dos articulaciones.',
  },
];
