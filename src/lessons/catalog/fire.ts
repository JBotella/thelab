import { all, named } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const BOX = 'primitive.box';
const CAN = 'fuel.can';
const MOTOR = 'motor.electric';
const OUTLET = 'electric.outlet';

const isBurning = ({ lab }: LessonContext, id: string) => lab.burnOf(id)?.burning === true;
/** Ha ardido, ya no, y sigue ahí. */
const isPutOut = ({ lab }: LessonContext, id: string) =>
  !lab.isGone(id) && (lab.burnOf(id)?.burnt ?? 0) > 0 && !lab.burnOf(id)!.burning;

const woodOf = (context: LessonContext) => named(context, 'Madera');

export const extinguishing: Lesson = {
  id: 'extintores',
  category: 'chemistry',
  title: '¿Con qué se apaga?',
  summary: 'Madera, gasolina y un aparato enchufado: a cada fuego, su extintor.',
  setup: staged((stage) => {
    stage.put(
      BOX,
      { x: -0.6, z: -1.6 },
      {
        name: 'Madera',
        materialId: 'wood',
        anchored: true,
        params: { width: 0.4, height: 0.4, depth: 0.4 },
      },
    );
    stage.put(CAN, { x: 1.8, z: -3.4 }, { anchored: true });
    const outlet = stage.put(OUTLET, { x: 3.3, z: -0.8 });
    const motor = stage.put(
      MOTOR,
      { x: 4.1, z: -0.8 },
      { params: { voltage: 230 }, anchored: true },
    );
    stage.join('cord', outlet, '+', motor, '+');
    // A mano, y lejos de lo que va a arder.
    stage.put('chemistry.torch', { x: 0.3, z: 0.3 }, { anchored: true });
    stage.put('chemistry.extinguisher', { x: 1.3, z: 0.3 }, { name: 'Extintor de CO₂' });
    stage.put(
      'chemistry.extinguisher',
      { x: 1.8, z: 0.3 },
      { name: 'Extintor de agua', params: { agent: 1 } },
    );
  }),
  steps: [
    {
      kind: 'task',
      text: 'Inicia y, a pie, prende el cubo de madera con el soplete.',
      hint: 'Mira el soplete y haz clic para cogerlo. Acércate a la madera y mantén el clic hasta que arda.',
      done: (context) => {
        const wood = woodOf(context);
        return wood !== undefined && isBurning(context, wood.id);
      },
      note: 'Para que algo arda hacen falta tres cosas: combustible, aire y calor. Quitando una de ellas, se apaga.',
    },
    {
      kind: 'task',
      text: 'Apágalo con el extintor de agua.',
      hint: 'Deja el soplete con E, coge el extintor de agua con E y mantén el clic un segundo sobre las llamas. Si se ha quemado del todo, pulsa «Reiniciar» y préndelo otra vez.',
      done: (context) => {
        const wood = woodOf(context);
        return wood !== undefined && isPutOut(context, wood.id);
      },
      note: 'El agua le quita el calor, también a las brasas. El CO₂ le quita el aire, pero casi no enfría: con la madera bien quemada, vuelve a arder.',
    },
    {
      kind: 'question',
      text: 'Ahora arde un bidón de gasolina. ¿Qué pasará si le echas agua?',
      options: ['Se apagará igual', 'No le hará nada', 'Saldrá ardiendo por todas partes'],
      note: 'Apuntado. Aquí se puede probar; en la vida real, nunca.',
    },
    {
      kind: 'task',
      text: 'Prende el bidón con el soplete y échale agua desde lejos.',
      hint: 'El agua llega a 4 metros. Date prisa: ardiendo, el bidón revienta solo en unos segundos.',
      done: (context) => all(context, CAN).some(({ id }) => context.lab.isGone(id)),
      note: 'El agua se hunde bajo la gasolina, que flota, y hierve de golpe: la lanza ardiendo. Pasa lo mismo con el aceite de una sartén.',
    },
    {
      kind: 'task',
      text: 'Pulsa «Reiniciar», prende otra vez el bidón y apágalo con CO₂ antes de que reviente.',
      hint: 'El de CO₂ solo llega a 2,5 metros: acércate y mantén el clic. Ten claro dónde está antes de prender nada.',
      done: (context) => all(context, CAN).some(({ id }) => isPutOut(context, id)),
      note: 'El CO₂ pesa más que el aire: cubre la gasolina y la deja sin oxígeno. En casa, para una sartén, basta con taparla.',
    },
    {
      kind: 'question',
      text: 'El motor está enchufado a 230 V. ¿Qué pasará si lo mojas?',
      options: ['Nada, es de metal', 'Un cortocircuito', 'Se enfriará y girará más'],
      note: 'Apuntado. Compruébalo.',
    },
    {
      kind: 'task',
      text: 'Con todo en marcha, moja el motor con el extintor de agua.',
      hint: 'Mantén el clic sobre él y espera un par de segundos a ver qué hace el enchufe.',
      done: ({ lab, world }) => {
        const broken = (type: string) =>
          all({ lab, world }, type).some(({ id }) => lab.isBroken(id));
        return broken(MOTOR) && broken(OUTLET);
      },
      note: 'El agua conduce y une los dos bornes: el motor se quema y el enchufe salta. Con un chorro, la corriente podría llegar hasta quien lo sujeta.',
    },
    {
      kind: 'question',
      text: 'En casa arde un televisor enchufado. ¿Qué es lo correcto?',
      options: ['Echarle un cubo de agua', 'Cortar la corriente y usar CO₂', 'Soplar con fuerza'],
      answer: 1,
      note: 'Cortar la corriente y CO₂, que no conduce. Y si el fuego es más grande que tú: salir, cerrar la puerta y llamar al 112.',
    },
  ],
  next: 'Quema bien la madera, apágala con CO₂ y espera unos segundos sin quitarle ojo.',
};
