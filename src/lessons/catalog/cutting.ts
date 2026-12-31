import { named } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BOX = 'primitive.box';
/** °C a los que ya se ve bien roja a la luz del día. */
const RED = 700;

/** °C del punto más caliente de una pieza. */
const hottest = (context: LessonContext, name: string) => {
  const id = named(context, name)?.id;
  const spots = [...context.lab.hotSpots].filter((spot) => spot.id === id);
  return Math.max(0, ...spots.map(({ core, rise }) => core + rise));
};

export const cutting: Lesson = {
  id: 'cortar-y-soldar',
  category: 'chemistry',
  title: 'Partir el acero con fuego',
  summary: 'Una chapa, dos barras y dos sopletes: cómo se corta y se suelda el metal.',
  setup: staged((stage) => {
    const steel = { materialId: 'steel', anchored: true } as const;
    const post = { materialId: 'concrete', anchored: true } as const;
    stage.hang(BOX, [0, 0.55, -1], {
      ...post,
      name: 'Pie de la chapa',
      params: { width: 0.12, height: 1.1, depth: 0.12 },
    });
    stage.hang(BOX, [0, 1.2, -1], {
      ...steel,
      name: 'Chapa',
      params: { width: 0.2, height: 0.2, depth: 0.005 },
    });
    stage.hang(BOX, [1.2, 0.5, -1], {
      ...post,
      name: 'Pie de las barras',
      params: { width: 0.12, height: 1, depth: 0.12 },
    });
    const bar = { width: 0.04, height: 0.1, depth: 0.01 };
    stage.hang(BOX, [1.2, 1.05, -1], {
      ...steel,
      anchored: false,
      name: 'Barra de abajo',
      params: bar,
    });
    stage.hang(BOX, [1.2, 1.151, -1], { ...steel, name: 'Barra de arriba', params: bar });
    stage.put('chemistry.torch', { x: -0.9, z: 0.2 }, { name: 'Propano', anchored: true });
    stage.put(
      'chemistry.torch',
      { x: -0.9, z: 0.7 },
      { name: 'Acetileno', anchored: true, params: { gas: 1 } },
    );
  }),
  steps: [
    {
      kind: 'question',
      text: 'El acero se funde a 1500 °C, y la llama de propano está a 1950. ¿Cortará una chapa de 5 mm?',
      options: ['Sí, está más caliente', 'No, el calor se le escapa'],
      note: 'Apuntado. Vamos a probarlo.',
    },
    {
      kind: 'task',
      text: 'Coge el soplete de propano y calienta un punto de la chapa hasta que se ponga rojo.',
      hint: 'Inicia y, a pie, mira el soplete «Propano» y haz clic para cogerlo. Acércate a la chapa y mantén el clic sin moverte.',
      done: (context) => hottest(context, 'Chapa') > RED,
      note: 'Se pone rojo donde da la llama, pero no se funde: el resto de la chapa le roba el calor tan deprisa como llega. Lo ves en «Por dentro», que apenas sube.',
    },
    {
      kind: 'task',
      text: 'Ahora parte la chapa en dos con el de acetileno.',
      hint: 'Deja el de propano con E y coge «Acetileno». Empieza en un borde, espera a que salten chispas y cruza despacio, sin soltar el clic, hasta el otro borde.',
      done: ({ lab }) => lab.offcuts.length > 0,
      note: 'No hace falta fundirlo. A 900 °C el hierro arde en un chorro de oxígeno, y ese fuego calienta lo que viene detrás: por eso, una vez que empieza, avanza solo.',
    },
    {
      kind: 'question',
      text: 'Con este método no se puede cortar el cobre. ¿Por qué?',
      options: [
        'No arde, y reparte el calor muy deprisa',
        'Es más duro que el acero',
        'Es demasiado caro',
      ],
      answer: 0,
      note: 'Conduce el calor ocho veces mejor que el acero y no arde con oxígeno. Para cortarlo se usa una sierra, un láser o agua a presión.',
    },
    {
      kind: 'task',
      text: 'Suelda las dos barras: deja quieta la llama de acetileno donde se tocan.',
      hint: 'Están en el otro pie. Apunta justo a la junta y espera: primero se pone roja y luego saltan chispas.',
      done: (context) => {
        const [a, b] = [named(context, 'Barra de arriba'), named(context, 'Barra de abajo')];
        return a !== undefined && b !== undefined && context.lab.areTorchWelded(a.id, b.id);
      },
      note: 'Con una varilla de latón basta con unos 900 °C: se funde ella y no las barras. Es soldadura fuerte, la de los cuadros de bicicleta de acero.',
    },
  ],
  next: 'Corta un círculo en una plancha: lo de dentro se cae. Y prueba una chapa de estaño con propano: se funde a 232 °C y no necesita arder.',
};
