import { SUBSTANCES } from '@/entities/substances';
import { all } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const FLASK = 'chemistry.erlenmeyer';
const BALLOON = 'chemistry.balloon';
const VINEGAR = SUBSTANCES.findIndex(({ name }) => name.startsWith('Vinagre'));
/** Gas de aire en el catálogo de globos: deshinchado. */
const LIMP = 1;

const gasOf = (context: LessonContext) => {
  const [balloon] = all(context, BALLOON);
  return (balloon && context.lab.balloonOf(balloon.id)?.moles) ?? 0;
};
const mixtureOf = (context: LessonContext) => {
  const [flask] = all(context, FLASK);
  return flask ? context.lab.mixtureOf(flask) : null;
};

export const inflating: Lesson = {
  id: 'globo',
  category: 'chemistry',
  title: 'Un globo que se hincha solo',
  summary: 'Una reacción que da gas, y por qué se para.',
  setup: staged((stage) => {
    const flask = stage.put(
      FLASK,
      { x: 2, z: 2 },
      { params: { substance: VINEGAR, concentration: 0.2, fill: 60, radius: 0.09, height: 0.22 } },
    );
    stage.put(BALLOON, { on: flask, y: 0.22 }, { params: { gas: LIMP } });
  }),
  steps: [
    {
      kind: 'question',
      text: 'El matraz tiene vinagre, y un globo vacío en la boca. Al echarle bicarbonato saldrán burbujas. ¿De qué gas?',
      options: ['Oxígeno', 'Dióxido de carbono', 'Vapor de agua'],
      answer: 1,
      note: 'Dióxido de carbono, CO₂: el mismo de los refrescos. El ácido del vinagre rompe el bicarbonato, y suelta el gas que llevaba dentro.',
    },
    {
      kind: 'task',
      text: 'Inicia y echa 10 g de bicarbonato en el matraz.',
      hint: 'Selecciona el matraz y usa «Echar un sólido» en el inspector. A pie, coge el frasco del estante de química, elige los gramos con la rueda y pulsa E.',
      category: 'chemistry',
      done: (context) => gasOf(context) > 0.04,
      note: 'Unos pocos gramos de polvo dan litros de gas: al pasar a gas, las moléculas se separan y ocupan cientos de veces más.',
    },
    {
      kind: 'question',
      text: 'Si sigues echando bicarbonato, 10 g, y otros 10, y otros 10, ¿qué hará el globo?',
      options: ['Hincharse igual cada vez', 'Hincharse hasta cierto punto', 'Reventar'],
      note: 'Apuntado. Pruébalo.',
    },
    {
      kind: 'task',
      text: 'Echa otros 60 g y espera a que dejen de salir burbujas.',
      hint: 'El inspector del matraz dice si aún sale gas. Da igual echarlos de una vez o en varias.',
      done: (context) => {
        const mixture = mixtureOf(context);
        if (!mixture) return false;
        const { sodium, acetate } = mixture.contents;
        return sodium > acetate * 1.5 && gasOf(context) > 0.05 && mixture.reading.gas < 1e-5;
      },
      note: 'Se ha acabado el vinagre. Por mucho bicarbonato que eches, sin ácido no hay reacción: el vinagre es el reactivo limitante.',
    },
    {
      kind: 'task',
      text: 'Detén y cambia lo que haga falta para que el globo reviente.',
      hint: 'Lo que falta es vinagre: sube su Concentración en el inspector del matraz, a 2 mol/L, inicia y échale mucho más bicarbonato.',
      done: (context) => all(context, BALLOON).some(({ id }) => context.lab.isGone(id)),
      note: 'Con vinagre de sobra, el gas depende otra vez del bicarbonato. Los airbag funcionan igual: un sólido que suelta gas, pero en 30 milésimas de segundo.',
    },
    {
      kind: 'question',
      text: 'Un bizcocho lleva levadura química, que es bicarbonato con un ácido en polvo. ¿Para qué?',
      options: ['Para que esté dulce', 'Para que no se queme', 'Para que suba'],
      answer: 2,
      note: 'Para que suba: al mojarse reaccionan, y el CO₂ hincha la masa. Por eso hay que meterlo pronto en el horno, antes de que se escape.',
    },
  ],
  next: 'Llena un globo de helio y otro de CO₂, y suéltalos a la vez.',
};
