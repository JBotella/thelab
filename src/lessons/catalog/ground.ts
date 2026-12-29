import { building, press, shakingTable } from '@/experiments/ground';
import { named } from '../checks';
import { onTable } from '../stage';
import type { Lesson, LessonContext } from '../types';

const isBroken = (context: LessonContext, material: number, way: number) => {
  const machine = named(context, 'Prensa');
  if (machine?.params.material !== material || machine.params.way !== way) return false;
  return context.lab.gaugeOf(machine.id)?.status?.startsWith('Rota') === true;
};
const fell = (context: LessonContext, name: string) => {
  const tower = named(context, name);
  return !!tower && context.lab.gaugeOf(tower.id)?.status === 'Se ha caído';
};

export const solid: readonly Lesson[] = [
  {
    id: 'aguantar',
    category: 'ground',
    title: 'Por qué el hormigón lleva hierro',
    summary: 'Qué materiales aguantan que los estiren, y cuáles que los aplasten.',
    setup: onTable(1.8, (b) => press(b, 0, 'Prensa', { material: 0 })),
    steps: [
      {
        kind: 'question',
        text: 'Vas a estirar una barrita de hormigón y otra de acero, igual de gruesas. ¿Cuánto más aguantará el acero?',
        options: ['El doble', 'Unas diez veces más', 'Más de cien veces más'],
        note: 'Apuntado. Vamos a romperlas.',
      },
      {
        kind: 'task',
        text: 'Selecciona la prensa, ponla en marcha y espera a que el acero se rompa. Puedes acelerar con «Avance».',
        hint: 'Con el botón de poner en marcha del inspector. A pie, mírala y pulsa E.',
        done: (context) => isBroken(context, 0, 0),
        note: 'Aguantó 410 MPa. Mira la curva: primero sube recta, luego se estira mucho y avisa antes de partirse.',
      },
      {
        kind: 'task',
        text: 'Pon una probeta de hormigón y estírala.',
        hint: 'Cambia «Probeta» en el inspector. La prensa puede seguir en marcha.',
        done: (context) => isBroken(context, 6, 0),
        note: 'Con 3 MPa ya está rota, y sin avisar: más de cien veces menos que el acero.',
      },
      {
        kind: 'task',
        text: 'Ahora aplástala en vez de estirarla.',
        hint: 'En «Qué hace», elige Aplastar.',
        done: (context) => isBroken(context, 6, 1),
        note: '35 MPa: diez veces más que estirándola. Al hormigón le gusta que lo aprieten.',
      },
      {
        kind: 'question',
        text: 'Una viga se dobla con el peso: por arriba se aplasta y por abajo se estira. ¿Dónde hay que ponerle las barras de acero?',
        options: ['Arriba', 'Abajo', 'Da igual'],
        answer: 1,
        note: 'Abajo, donde se estira. Cada uno hace lo que mejor sabe: eso es el hormigón armado, y con él está hecha casi cualquier casa.',
      },
    ],
    next: 'Prueba el vidrio de las dos formas: aplastado aguanta más que el acero. Estirado, menos que la madera.',
  },
  {
    id: 'ritmo-edificio',
    category: 'ground',
    title: 'El ritmo de un edificio',
    summary: 'Por qué un terremoto tira unos edificios y deja otros en pie.',
    setup: onTable(1.8, (b) => {
      const { table, top } = shakingTable(b, 0, { width: 1.2, amplitude: 45 });
      building(b, [-0.3, top], table, 'Diez pisos', { floors: 10, height: 0.8 });
      building(b, [0.3, top], table, 'Tres pisos', { floors: 3, height: 0.36 });
      b.control(table, 0.3);
    }),
    steps: [
      {
        kind: 'question',
        text: 'El suelo va a temblar unos 4 cm a cada lado. ¿Qué edificio caerá antes, el de diez pisos o el de tres?',
        options: ['El alto', 'El bajo', 'Depende de lo deprisa que tiemble'],
        note: 'Apuntado.',
      },
      {
        kind: 'task',
        text: 'Pon en marcha la mesa vibratoria y sube la frecuencia despacio hasta que caiga el edificio alto.',
        hint: 'Su frecuencia es 1 Hz: una vez por segundo.',
        done: (context) => fell(context, 'Diez pisos') && !fell(context, 'Tres pisos'),
        note: 'A 1 Hz cada empujón llega cuando el edificio vuelve, y se suman, como al empujar un columpio. Se llama resonancia.',
      },
      {
        kind: 'question',
        text: 'El de tres pisos sigue en pie. ¿Cómo habrá que temblar para tirarlo?',
        options: ['Más deprisa', 'Más despacio', 'No se puede'],
        answer: 0,
        note: 'Más deprisa: los edificios bajos son más rígidos, y su ritmo es más rápido. El suyo, unas tres veces por segundo.',
      },
      {
        kind: 'task',
        text: 'Compruébalo.',
        hint: 'Con 3,3 Hz.',
        done: (context) => fell(context, 'Tres pisos'),
        note: 'En México, en 1985, el suelo tembló a medio hercio: cayeron muchos edificios de entre 6 y 15 pisos, y las casas bajas aguantaron.',
      },
    ],
    next: 'Vuelve a empezar y ponle un contrapeso arriba al de diez pisos. El rascacielos Taipei 101 lleva uno de 660 toneladas.',
  },
];
