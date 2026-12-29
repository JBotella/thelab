import { bringMagnet, oersted, rotorSet } from '@/experiments/magnetic';
import { all, gauge, named } from '../checks';
import { onTable } from '../stage';
import type { Lesson, LessonContext } from '../types';

const away = (context: LessonContext) => gauge(context, 'Brújula', 'heading') ?? 0;
const amps = (context: LessonContext) => {
  const wire = named(context, 'Hilo');
  return Math.abs((wire && context.lab.readingOf(wire.id)?.current) ?? 0);
};
const rotorSpin = (context: LessonContext) => {
  const rotor = named(context, 'Rotor');
  return rotor ? Math.abs(context.lab.outputSpin(rotor.id)) : 0;
};
const volts = (context: LessonContext) => {
  const [supply] = all(context, 'electric.supply');
  return Math.abs((supply && context.lab.readingOf(supply.id)?.voltage) ?? 0);
};
/** rad/s a los que ya se ve que gira, y lo que tiene que quedar con el doble de tensión. */
const TURNS = 20;

export const magnetism: readonly Lesson[] = [
  {
    id: 'corriente-iman',
    category: 'magnetism',
    title: 'La corriente es un imán',
    summary: 'El experimento de Oersted: una corriente mueve una brújula.',
    setup: onTable(2, (b) => oersted(b, 0)),
    steps: [
      {
        kind: 'question',
        text: 'La brújula está debajo de un hilo de cobre, que no es magnético. Señala al norte. ¿Qué hará cuando pase corriente por el hilo?',
        options: ['Nada: el cobre no atrae', 'Se pegará al hilo', 'Girará hacia un lado'],
        note: 'Apuntado. En 1820, hasta los científicos habrían dicho que nada.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y sube la fuente poco a poco, hasta 1 V. Mira la aguja.',
        hint: 'Selecciona la fuente: su tensión está en el inspector. A pie, mírala y gira la rueda.',
        done: (context) => amps(context) > 2 && away(context) > 20,
        note: 'La aguja se aparta del norte. La corriente hace su propio campo magnético, en círculos alrededor del hilo, y se suma al de la Tierra.',
      },
      {
        kind: 'task',
        text: 'Ahora consigue que la aguja se quede casi atravesada: a más de 70° del norte.',
        hint: 'Con más corriente, el campo del hilo es más fuerte. Prueba con 4 o 5 V.',
        done: (context) => away(context) > 70,
        note: 'Con 25 A el campo del hilo ya es varias veces el de la Tierra. No llega a 90°, porque el de la Tierra sigue tirando un poco hacia el norte.',
      },
      {
        kind: 'question',
        text: 'Si cambias entre sí los dos cables de la fuente, la corriente va al revés. ¿Hacia dónde irá la aguja?',
        options: ['Hacia el mismo lado', 'Hacia el otro lado', 'Se quedará en el norte'],
        answer: 1,
        note: 'Hacia el otro: el campo también da la vuelta. Regla de la mano derecha: con el pulgar en la corriente, los dedos marcan el campo.',
      },
    ],
    next: 'Pon una segunda brújula encima del hilo: se desvía al revés que la de abajo.',
  },
  {
    id: 'motor-casero',
    category: 'magnetism',
    title: 'Un motor hecho por ti',
    summary: 'Qué hace girar un motor eléctrico: corriente y un imán.',
    setup: onTable(2.2, (b) => {
      const supply = b.rest('electric.supply', [-0.7, 0, 0], {
        anchored: true,
        params: { width: 0.28, height: 0.17, depth: 0.22 },
      });
      const rotor = rotorSet(b, 0, 0, false);
      b.mount('mechanics.pulley', rotor, { params: { radius: 0.035, height: 0.02 } });
      b.join('wire', supply, '+', rotor, '+');
      b.join('wire', rotor, '-', supply, '-');
      b.control(supply, 6);
      bringMagnet(b, [0.6, 0], 'Imán suelto');
    }),
    steps: [
      {
        kind: 'task',
        text: 'Pulsa «Iniciar». La bobina tiene corriente: selecciona el rotor y comprueba que pasan amperios.',
        hint: 'El rotor es la pieza de los dos postes, con una polea arriba.',
        done: (context) => {
          const rotor = named(context, 'Rotor');
          return Math.abs((rotor && context.lab.readingOf(rotor.id)?.current) ?? 0) > 0.5;
        },
        note: 'Hay corriente, pero no gira. Le falta algo contra lo que empujar.',
      },
      {
        kind: 'question',
        text: '¿Qué le falta para ser un motor?',
        options: ['Más corriente', 'Un campo magnético', 'Un empujón con la mano'],
        answer: 1,
        note: 'Un hilo con corriente solo recibe fuerza si está dentro de un campo magnético: F = B · I · L.',
      },
      {
        kind: 'task',
        text: 'Detén la simulación, acerca el imán suelto al rotor, hasta casi tocarlo por la derecha, y pulsa «Iniciar».',
        hint: 'Arrástralo con «Mover» (G) en su eje rojo. Solo cuenta el campo que cruza la bobina de lado a lado.',
        category: 'magnetism',
        done: (context) => rotorSpin(context) > TURNS,
        note: '¡Gira! El campo empuja un lado de la bobina hacia delante y el otro hacia atrás. Las escobillas cambian el sentido cada media vuelta para que siga.',
      },
      {
        kind: 'question',
        text: 'Mira la corriente ahora que gira. ¿Por qué es menor que cuando estaba parado?',
        options: [
          'Porque al girar en el campo hace de generador, en contra',
          'Porque el imán gasta la corriente',
          'Porque el hilo se ha enfriado',
        ],
        answer: 0,
        note: 'Todo motor es a la vez un generador. Al coger velocidad da una tensión contraria a la de la fuente, y pasa menos corriente.',
      },
      {
        kind: 'task',
        text: 'Sube la fuente al doble, a 12 V.',
        hint: 'No hace falta parar: selecciona la fuente y cambia su tensión.',
        done: (context) => volts(context) > 11 && rotorSpin(context) > TURNS * 1.5,
        note: 'El doble de tensión, el doble de velocidad: gira hasta que su tensión contraria casi iguala a la de la fuente.',
      },
    ],
    next: 'Pon otro imán al otro lado, con el rojo hacia el mismo lado. Tendrá más fuerza, pero sin carga irá más despacio: ¿sabes por qué?',
  },
];
