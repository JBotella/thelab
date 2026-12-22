import { SUBSTANCES } from '@/entities/substances';
import { controlOf } from '@/systems/electricity/terminals';
import { all, named } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BURETTE = 'chemistry.burette';
const BEAKER = 'chemistry.beaker';

const substance = (name: string) => SUBSTANCES.findIndex((item) => item.name === name);

const contentsOf = (context: LessonContext, name: string) => {
  const beaker = named(context, name);
  return beaker ? (context.lab.mixtureOf(beaker)?.contents ?? null) : null;
};

const METALS = [
  ['Magnesio', 'Magnesio (cinta)'],
  ['Cinc', 'Cinc (granalla)'],
  ['Cobre', 'Cobre (virutas)'],
] as const;

export const metals: readonly Lesson[] = [
  {
    id: 'reactividad',
    category: 'chemistry',
    title: 'Metales que se disuelven',
    summary: 'La serie de reactividad: por qué unos metales se comen el ácido y otros no.',
    setup: staged((stage) => {
      METALS.forEach(([name, metal], i) => {
        const burette = stage.put(
          BURETTE,
          { x: 1.3 + i * 0.7, z: 2 },
          {
            name: `Bureta del ${name.toLowerCase()}`,
            params: { substance: substance('Ácido clorhídrico'), concentration: 3 },
          },
        );
        const foot = burette.transform.position[1] - burette.params.height! * 0.47;
        const params = { substance: substance(metal), concentration: 0.2, fill: 30 };
        stage.put(BEAKER, { on: burette, y: foot }, { name, params });
      });
    }),
    steps: [
      {
        kind: 'question',
        text: 'En los vasos hay, de izquierda a derecha, magnesio, cinc y cobre, en agua. Las buretas tienen ácido. ¿Qué pasará al echarlo?',
        options: ['Se disolverán los tres', 'Alguno se disolverá y alguno no', 'No pasará nada'],
        note: 'Apuntado. Vamos a verlo.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y abre la llave de las tres buretas.',
        hint: 'Selecciona cada bureta y sube su Llave en el inspector. A pie, acércate y usa la rueda del ratón.',
        done: (context) =>
          context.lab.phase === 'running' &&
          all(context, BURETTE).every((burette) => controlOf(context.world, burette) > 0),
        note: 'Las burbujas son hidrógeno: el ácido se lleva electrones del metal, y el metal se disuelve. Selecciona cada vaso para ver su temperatura.',
      },
      {
        kind: 'task',
        text: 'Espera a que uno de los metales se acabe.',
        hint: 'Si has cerrado alguna llave, ábrela otra vez. Si se vacían las buretas, pulsa «Reiniciar».',
        done: (context) => {
          const magnesium = contentsOf(context, 'Magnesio');
          return magnesium !== null && magnesium.magnesiumMetal < magnesium.magnesium * 0.05;
        },
        note: 'Primero el magnesio, después el cinc, y el cobre ni se inmuta. Es la serie de reactividad: ordena los metales según cuánto les cuesta soltar electrones.',
      },
      {
        kind: 'question',
        text: 'El sulfato de cobre es azul porque lleva cobre disuelto. ¿Qué hará si lo echas sobre el cinc?',
        options: [
          'Nada, no es un ácido',
          'El cinc se disolverá y saldrá cobre',
          'El cinc se volverá azul',
        ],
        note: 'Apuntado. Pruébalo.',
      },
      {
        kind: 'task',
        text: 'Detén, cambia la Sustancia de la bureta del cinc a Sulfato de cobre e inicia otra vez.',
        hint: 'Es la bureta del centro. La Sustancia está en el inspector. Su llave tiene que seguir abierta.',
        done: (context) => (contentsOf(context, 'Cinc')?.copperMetal ?? 0) > 0.002,
        note: 'El cinc cede sus electrones al cobre, que vuelve a ser metal: Zn + CuSO₄ → ZnSO₄ + Cu. El más reactivo echa al otro de la disolución.',
      },
      {
        kind: 'question',
        text: 'En el casco de acero de los barcos se atornillan bloques de cinc. ¿Para qué?',
        options: [
          'Para que pesen más',
          'Para que se gaste el cinc y no el casco',
          'Para que brillen',
        ],
        answer: 1,
        note: 'El cinc es más reactivo que el hierro, así que se corroe él primero. Es un ánodo de sacrificio, y se cambia cuando se gasta.',
      },
    ],
    next: 'Pon Sodio en un vaso con agua, sin ácido. Es tan reactivo que le basta el agua, y la deja muy básica.',
  },
];
