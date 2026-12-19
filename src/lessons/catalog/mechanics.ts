import type { EntityRecord } from '@/entities/types';
import { gearsMesh } from '@/systems/mechanics/transmission';
import { all, hasLink, isStopped, isTurning, mounted, rpm, spinOf } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const GEAR = 'mechanics.gear';
const MOTOR = 'motor.electric';
const AXLE = 'mechanics.axle';
const PULLEY = 'mechanics.pulley';

type Pair = readonly [EntityRecord, EntityRecord];

/** El engranaje del motor y el del eje, si se tocan. */
function gearPair(context: LessonContext): Pair | null {
  for (const driver of mounted(context, GEAR, MOTOR)) {
    const driven = mounted(context, GEAR, AXLE).find((gear) => gearsMesh(driver, gear));
    if (driven) return [driver, driven];
  }
  return null;
}

/** La polea del motor y la del eje, si las une una correa. */
function pulleyPair(context: LessonContext): Pair | null {
  const [driver, driven] = [mounted(context, PULLEY, MOTOR)[0], mounted(context, PULLEY, AXLE)[0]];
  return driver && driven && hasLink(context, 'belt', PULLEY) ? [driver, driven] : null;
}

/** Vueltas de la segunda por cada una de la primera; null si no giran las dos. */
const ratioOf = (context: LessonContext, pair: Pair | null): number | null =>
  pair?.every((wheel) => isTurning(context, wheel))
    ? spinOf(context, pair[1]) / spinOf(context, pair[0])
    : null;

const motorGears = (context: LessonContext) => mounted(context, GEAR, MOTOR);

export const mechanics: readonly Lesson[] = [
  {
    id: 'primera-maquina',
    category: 'motors',
    title: 'Tu primera máquina',
    summary: 'Colocar piezas, montarlas y ponerlas en marcha.',
    setup: staged(() => {}),
    steps: [
      {
        kind: 'task',
        text: 'Coge un Motor de la biblioteca, a la izquierda, y arrástralo hasta el suelo.',
        hint: 'Está en el apartado Motores. También puedes hacer clic en él y luego en el suelo. Si estás a pie, pulsa Tab.',
        category: 'motors',
        done: (context) => all(context, MOTOR).length > 0,
        note: 'Este motor lleva su propia energía mientras no le conectes cables.',
      },
      {
        kind: 'task',
        text: 'Pon un Engranaje en la punta del motor.',
        hint: 'Está en Mecánica. Acércalo a la punta: cuando se pone azul, al soltarlo queda montado.',
        category: 'mechanics',
        done: (context) => motorGears(context).length > 0,
        note: 'Montado. Ahora el engranaje gira con el motor.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y míralo girar.',
        hint: 'También vale la tecla P.',
        done: (context) => motorGears(context).some((gear) => isTurning(context, gear)),
        note: 'Da 60 vueltas por minuto (rpm): una por segundo.',
      },
      {
        kind: 'task',
        text: 'Haz que vaya el doble de rápido: 120 rpm.',
        hint: 'Pulsa «Detener», selecciona el motor y cambia su Velocidad en el inspector, a la derecha. Después, inicia otra vez.',
        done: (context) => motorGears(context).some((gear) => spinOf(context, gear) > rpm(110)),
        note: 'Con la simulación en marcha no se construye: primero se detiene, y todo vuelve a su sitio.',
      },
      {
        kind: 'task',
        text: 'Déjalo funcionando solo: detén la simulación, selecciona el motor y pulsa «Poner en marcha».',
        hint: 'El botón está arriba en el inspector. A pie se hace acercándose y pulsando E.',
        done: (context) =>
          isStopped(context) && motorGears(context).some((gear) => isTurning(context, gear)),
        note: 'Así una máquina sigue funcionando mientras construyes otra al lado.',
      },
    ],
    next: 'Cambia el engranaje por una rueda, o pon una velocidad negativa para que gire al revés.',
  },
  {
    id: 'engranajes',
    category: 'mechanics',
    title: 'Velocidad por fuerza',
    summary: 'Dos engranajes de distinto tamaño, y qué se gana con ellos.',
    setup: staged((stage) => {
      const motor = stage.put(MOTOR, { x: 1.8, z: 2 }, { params: { speed: 40 } });
      stage.put(GEAR, { on: motor, y: 0.4 });
      // A la distancia justa para uno de 16 dientes y otro de 32.
      stage.put(AXLE, { x: 2.76, z: 2 });
    }),
    steps: [
      {
        kind: 'task',
        text: 'Pon un Engranaje en el eje, a la misma altura que el del motor.',
        hint: 'Está en Mecánica. Señala el eje a media altura. Para subirlo o bajarlo después, arrástralo.',
        category: 'mechanics',
        done: (context) => mounted(context, GEAR, AXLE).length > 0,
        note: 'Cada uno tiene 16 dientes, y todavía no llegan a tocarse.',
      },
      {
        kind: 'task',
        text: 'Selecciona el del eje y ponle 32 dientes, para que llegue hasta el otro.',
        hint: 'El número de dientes se cambia en el inspector. Si aun así no se tocan, no están a la misma altura.',
        done: (context) => gearPair(context) !== null,
        note: 'Ya se tocan. Con el doble de dientes, también mide el doble.',
      },
      {
        kind: 'question',
        text: 'El motor gira a 40 rpm. ¿Cómo girará el engranaje grande?',
        options: ['Más deprisa', 'Igual', 'Más despacio'],
        note: 'Apuntado. Vamos a verlo.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y compara los dos.',
        hint: 'Si seleccionas uno, el inspector enseña sus rpm.',
        done: (context) => (ratioOf(context, gearPair(context)) ?? 1) < 0.8,
        note: 'El grande va a la mitad, 20 rpm, y en sentido contrario. Por cada diente que avanza uno avanza el otro, y el grande tiene el doble.',
      },
      {
        kind: 'question',
        text: 'El grande ha perdido velocidad. ¿Qué ha ganado a cambio?',
        options: ['Nada, se pierde', 'Fuerza de giro', 'Energía'],
        answer: 1,
        note: 'Fuerza de giro, que se llama par: el doble. La energía es la misma, porque nada sale gratis. Por eso con una marcha corta la bici sube las cuestas.',
      },
      {
        kind: 'task',
        text: 'Ahora al revés: consigue que el del eje gire más deprisa que el motor.',
        hint: 'Detén la simulación e intercambia los tamaños: 32 dientes en el del motor y 16 en el del eje. Después, inicia.',
        done: (context) => (ratioOf(context, gearPair(context)) ?? 1) > 1.2,
        note: 'El del eje va al doble que el motor, pero con la mitad de fuerza.',
      },
    ],
    next: 'Pon otro engranaje más pequeño en el mismo eje, y que mueva a un tercero en otro eje. Las reducciones se multiplican.',
  },
  {
    id: 'correas',
    category: 'mechanics',
    title: 'Girar a distancia',
    summary: 'Poleas y correas: llevar el giro lejos, sin dientes.',
    setup: staged((stage) => {
      const motor = stage.put(MOTOR, { x: 1.6, z: 2 });
      const driver = stage.put(PULLEY, { on: motor, y: 0.4 }, { params: { radius: 0.2 } });
      const axle = stage.put(AXLE, { x: 3.2, z: 2 });
      const level = driver.transform.position[1];
      stage.put(PULLEY, { on: axle, y: level }, { params: { radius: 0.4 } });
    }),
    steps: [
      {
        kind: 'task',
        text: 'Une las dos poleas con una Correa: selecciona una, pulsa C y haz clic en la otra.',
        hint: 'También está en Mecánica, más abajo, en Uniones: eliges «Correa» y haces clic en las dos poleas.',
        category: 'mechanics',
        done: (context) => pulleyPair(context) !== null,
        note: 'La correa abraza las dos. Así se lleva el giro a un eje que está lejos.',
      },
      {
        kind: 'question',
        text: 'Dos engranajes que se tocan giran en sentidos contrarios. ¿Y dos poleas con una correa?',
        options: ['También al contrario', 'En el mismo sentido'],
        note: 'Apuntado. Vamos a verlo.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y fíjate en hacia dónde gira cada una.',
        hint: 'Los tornillos de las poleas ayudan a verlo.',
        done: (context) => ratioOf(context, pulleyPair(context)) !== null,
        note: 'En el mismo sentido: la correa tira igual de las dos. La grande mide el doble y va a la mitad de velocidad.',
      },
      {
        kind: 'task',
        text: 'Haz que la del eje gire tres veces más despacio que la del motor.',
        hint: 'Cuenta la relación entre los radios. La del motor mide 0,2 m, así que la otra tiene que medir 0,6. Detén la simulación para cambiarla y vuelve a iniciar.',
        done: (context) => Math.abs((ratioOf(context, pulleyPair(context)) ?? 1) - 1 / 3) < 0.02,
        note: 'Exacto: n₁ · r₁ = n₂ · r₂. El triple de radio, un tercio de la velocidad.',
      },
      {
        kind: 'question',
        text: 'Una máquina se atasca de golpe. ¿Qué ventaja tiene una correa sobre unos engranajes?',
        options: ['Resbala y no se rompe nada', 'Empuja con más fuerza', 'Gira más deprisa'],
        answer: 0,
        note: 'Al resbalar protege la máquina; unos dientes se romperían. Por eso muchos taladros de columna llevan correa. Las de THE LAB, de momento, no resbalan.',
      },
    ],
    next: 'Pon una segunda polea en el mismo eje y lleva el giro a un tercero con otra correa.',
  },
];
