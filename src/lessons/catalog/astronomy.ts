import type { EntityRecord, PartParams } from '@/entities/types';
import { YEAR } from '@/systems/astronomy/Orbits';
import { all, named } from '../checks';
import { staged, type Stage } from '../stage';
import type { Lesson, LessonContext } from '../types';

const TABLE = 'astronomy.table';
const RADIUS = 1.3;
const HEIGHT = 0.75;
/** millones de km */
const EARTH = 149.6;

const RUN = 'Selecciona la mesa o un astro y pulsa «Poner en marcha». A pie, míralos y pulsa E.';
const STOP = 'Para cambiar algo hay que pulsar antes «Parar mecanismo».';

/** Mesa en medio de la nave. `span`: millones de km del centro al borde. */
const tableWith = (stage: Stage, params: PartParams) =>
  stage.put(TABLE, { x: 2.7, z: 0.5 }, { params: { radius: RADIUS, height: HEIGHT, ...params } });

/** Un astro a esos millones de km del centro. */
function put(
  stage: Stage,
  table: EntityRecord,
  type: string,
  name: string,
  reach: number,
  params: PartParams,
  /** Grados alrededor del centro. */
  angle = 0,
): void {
  const far = (reach / table.params.span!) * RADIUS;
  const [x, , z] = table.transform.position;
  const turn = (angle * Math.PI) / 180;
  stage.hang(
    `astronomy.${type}`,
    [x + far * Math.cos(turn), HEIGHT + params.radius!, z - far * Math.sin(turn)],
    { name, params },
  );
}

const readingOf = (context: LessonContext, name: string) => {
  const astro = named(context, name);
  return astro ? context.lab.astroOf(astro.id) : null;
};
const daysOf = (context: LessonContext) => {
  const [table] = all(context, TABLE);
  return (table && context.lab.tableOf(table.id)?.days) ?? 0;
};
const paramOf = (context: LessonContext, name: string, key: string) =>
  named(context, name)?.params[key] ?? NaN;

const orbiting: Lesson = {
  id: 'orbita',
  category: 'astronomy',
  title: 'Caer sin llegar nunca',
  summary: 'Por qué los planetas no se caen al Sol.',
  setup: staged((stage) => {
    const table = tableWith(stage, { span: 200, rate: 20 });
    put(stage, table, 'star', 'Sol', 0, { radius: 0.09 });
    put(stage, table, 'planet', 'Tierra', EARTH, { radius: 0.035, speed: 0 });
  }),
  steps: [
    {
      kind: 'question',
      text: 'Hay un Sol y una Tierra a su distancia de verdad, pero la Tierra está quieta. ¿Qué hará al poner la mesa en marcha?',
      options: ['Quedarse donde está', 'Caer al Sol', 'Dar vueltas'],
      note: 'Apuntado. Pruébalo.',
    },
    {
      kind: 'task',
      text: 'Pon la mesa en marcha.',
      hint: RUN,
      category: 'astronomy',
      done: (context) => readingOf(context, 'Tierra')?.state === 'absorbed',
      note: 'Cae en línea recta, cada vez más deprisa. El Sol tira de ella siempre; si nada la lleva de lado, en 65 días se estrella.',
    },
    {
      kind: 'task',
      text: 'Párala, dale a la Tierra una velocidad de 100 y deja que dé una vuelta entera.',
      hint: `${STOP} La velocidad está en «Funcionamiento», con la Tierra seleccionada. Una vuelta dura unos 18 segundos.`,
      done: (context) =>
        Math.abs(paramOf(context, 'Tierra', 'speed') - 100) < 3 &&
        readingOf(context, 'Tierra')?.state === 'orbit' &&
        daysOf(context) > 366,
      note: 'Sigue cayendo, pero va de lado a 30 km/s: cuando ha caído un poco, el Sol ya no está debajo. Una vuelta son 365 días: un año.',
    },
    {
      kind: 'question',
      text: 'Los astronautas de una estación espacial flotan. ¿Por qué?',
      options: [
        'Allí no llega la gravedad',
        'Están cayendo a la vez que la estación',
        'No hay aire',
      ],
      answer: 1,
      note: 'Caen con ella, y ella no llega nunca al suelo. A 400 km de altura la gravedad es casi la de aquí: un 89 %.',
    },
    {
      kind: 'task',
      text: 'Párala, baja la velocidad de la Tierra a 70 y mira qué forma tiene ahora su camino.',
      hint: `${STOP} Al seleccionarla en marcha se leen lo más cerca y lo más lejos que llega.`,
      done: (context) => {
        const reading = readingOf(context, 'Tierra');
        const shape = reading?.orbit?.eccentricity ?? 0;
        return reading?.state === 'orbit' && shape > 0.4 && shape < 0.9 && daysOf(context) > 190;
      },
      note: 'Una elipse: cae hacia el Sol, pasa rozándolo muy deprisa y sube otra vez. Las órbitas de los planetas son elipses, aunque casi redondas.',
    },
    {
      kind: 'question',
      text: 'En una elipse, ¿dónde va más deprisa?',
      options: ['Cerca del Sol', 'Lejos del Sol', 'Siempre igual'],
      answer: 0,
      note: 'Cerca: ha estado cayendo hacia él. La Tierra pasa por su punto más cercano en enero, y ese mes va 1 km/s más deprisa que en julio.',
    },
  ],
  next: 'Prueba con 110 y con 130, y busca con qué velocidad ya no vuelve.',
};

const kepler: Lesson = {
  id: 'kepler',
  category: 'astronomy',
  title: 'Cuánto dura un año',
  summary: 'La tercera ley de Kepler: más lejos, mucho más despacio.',
  setup: staged((stage) => {
    const table = tableWith(stage, { span: 660, rate: 60 });
    put(stage, table, 'star', 'Sol', 0, { radius: 0.08 });
    put(stage, table, 'planet', 'Cerca', EARTH, { radius: 0.03, look: 0 });
    put(stage, table, 'planet', 'Lejos', EARTH * 1.8, { radius: 0.035, look: 3 }, 120);
  }),
  steps: [
    {
      kind: 'task',
      text: 'Pon la mesa en marcha y espera a que «Cerca» dé dos vueltas.',
      hint: RUN,
      category: 'astronomy',
      done: (context) => daysOf(context) > 731,
      note: '«Lejos» no ha dado ni una. Tiene que recorrer un camino más largo, y además va más despacio: el Sol tira menos de él.',
    },
    {
      kind: 'question',
      text: '«Cerca» tarda un año. Si pones «Lejos» cuatro veces más lejos que él, ¿cuántos años tardará?',
      options: ['4 años', '8 años', '16 años'],
      note: 'Apuntado. Vamos a verlo.',
    },
    {
      kind: 'task',
      text: 'Párala, pon «Lejos» a 598,4 millones de km y vuelve a poner la mesa en marcha.',
      hint: `${STOP} Con «Lejos» seleccionado, escribe la distancia en el apartado «Órbita».`,
      done: (context) => {
        const [near, far] = ['Cerca', 'Lejos'].map((name) => readingOf(context, name)?.orbit);
        if (!near?.semiMajor || !far?.semiMajor) return false;
        return Math.abs(far.semiMajor / near.semiMajor - 4) < 0.12;
      },
      note: 'Ocho años. El periodo al cuadrado va como la distancia al cubo: 4³ = 64, y 8² = 64. Kepler lo encontró en 1619 mirando tablas de números.',
    },
    {
      kind: 'question',
      text: 'Júpiter está 5,2 veces más lejos del Sol que la Tierra. ¿Cuánto dura su año?',
      options: ['Unos 5 años', 'Unos 12 años', 'Unos 27 años'],
      answer: 1,
      note: 'Casi 12: 5,2³ es 141, y su raíz, 11,9. Con esta regla basta ver lo que tarda un planeta para saber a qué distancia está.',
    },
    {
      kind: 'task',
      text: 'Párala y consigue que el año de «Cerca» dure la mitad, sin moverlo de sitio.',
      hint: `${STOP} Si no se mueve el planeta, solo queda el Sol: hazlo más pesado. ¿Cuántas veces?`,
      done: (context) => {
        const orbit = readingOf(context, 'Cerca')?.orbit;
        if (!orbit?.period || !orbit.semiMajor) return false;
        const isThere = Math.abs(orbit.semiMajor / (EARTH * 1e9) - 1) < 0.05;
        return isThere && Math.abs(orbit.period / (YEAR / 2) - 1) < 0.05;
      },
      note: 'Con cuatro soles, la mitad. Así se pesan las estrellas: midiendo lo que tarda en dar la vuelta algo que gire a su alrededor.',
    },
  ],
  next: 'En la sala de astronomía, pon Júpiter y sus lunas y comprueba la ley con Ío y Europa.',
};

const escaping: Lesson = {
  id: 'escape',
  category: 'astronomy',
  title: 'Irse para no volver',
  summary: 'La velocidad de escape.',
  setup: staged((stage) => {
    const table = tableWith(stage, { span: 400, rate: 25 });
    put(stage, table, 'star', 'Sol', 0, { radius: 0.08 });
    put(stage, table, 'planet', 'Viajero', EARTH, { radius: 0.03, look: 7, speed: 120 });
  }),
  steps: [
    {
      kind: 'task',
      text: 'Pon la mesa en marcha y espera a que «Viajero» llegue a lo más lejos y empiece a volver.',
      hint: RUN,
      category: 'astronomy',
      done: (context) => {
        const orbit = readingOf(context, 'Viajero')?.orbit;
        return Boolean(orbit?.period && daysOf(context) * 86_400 > orbit.period * 0.55);
      },
      note: 'Con 120, un 20 % más de lo que pide un círculo, se aleja casi tres veces más, pero acaba volviendo. La gravedad lo ha ido frenando.',
    },
    {
      kind: 'question',
      text: '¿A qué velocidad crees que se irá para siempre?',
      options: ['A 142', 'A 200', 'A ninguna: siempre vuelve'],
      note: 'Apuntado. Búscala.',
    },
    {
      kind: 'task',
      text: 'Encuentra la velocidad más pequeña con la que se escapa, y espera a que salga de la mesa.',
      hint: `${STOP} Prueba por mitades: si con 120 vuelve y con 160 no, prueba con 140. Al seleccionarlo, dice si «no vuelve».`,
      done: (context) => {
        const speed = paramOf(context, 'Viajero', 'speed');
        return readingOf(context, 'Viajero')?.state === 'lost' && speed > 141.4 && speed < 144;
      },
      note: '142: la raíz de 2, 1,414, por la velocidad del círculo. Da igual la estrella, la distancia o lo que pese el que se va: siempre es esa proporción.',
    },
    {
      kind: 'question',
      text: 'Dar vueltas a la Tierra, muy cerca, pide 7,9 km/s. ¿Y salir de ella hacia la Luna o Marte?',
      options: ['Unos 9 km/s', 'Unos 11 km/s', 'Unos 16 km/s'],
      answer: 1,
      note: 'Unos 11,2: 7,9 por 1,414. Es la velocidad de escape de la Tierra. La de la Luna es 2,4 km/s: por eso no puede retener aire.',
    },
    {
      kind: 'question',
      text: '¿Y si un astro es tan pesado y pequeño que para escapar de él hay que ir más deprisa que la luz?',
      options: ['Es un agujero negro', 'Es una estrella azul', 'No puede existir'],
      answer: 0,
      note: 'Un agujero negro: ni la luz sale. Para que lo fuera el Sol, tendría que caber en una bola de 3 km de radio.',
    },
  ],
  next: 'Cambia la masa del Sol y comprueba que la velocidad de escape sigue siendo 142.',
};

const FULL = 0.97;
const phases: Lesson = {
  id: 'fases',
  category: 'astronomy',
  title: 'Las caras de la Luna',
  summary: 'Fases y eclipses: de dónde viene la luz.',
  setup: staged((stage) => {
    const table = tableWith(stage, { span: 0.5, rate: 2 });
    put(stage, table, 'planet', 'Tierra', 0, { radius: 0.12, look: 0 });
    // A un cuarto de vuelta del Sol: ahí cruza el plano, y no hay eclipses.
    put(stage, table, 'moon', 'Luna', 0.3844, { radius: 0.05, tilt: 5.1 }, 90);
  }),
  steps: [
    {
      kind: 'question',
      text: 'La Luna no brilla: la ilumina el Sol, que está lejos, a la derecha de la mesa. ¿Por qué cambia de forma cada noche?',
      options: [
        'Le da la sombra de la Tierra',
        'Vemos más o menos de su mitad iluminada',
        'La tapan las nubes',
      ],
      answer: 1,
      note: 'Siempre tiene media cara al sol. Según dónde esté, desde la Tierra vemos esa mitad entera, un trozo o nada.',
    },
    {
      kind: 'task',
      text: 'Pon la mesa en marcha y espera a que haya luna llena.',
      hint: `${RUN} Con la Luna seleccionada se lee su fase.`,
      category: 'astronomy',
      done: (context) => (readingOf(context, 'Luna')?.phase?.lit ?? 0) > FULL,
      note: 'Llena: está al otro lado de la Tierra que el Sol, y vemos toda su mitad iluminada. Por eso sale por el este justo cuando el Sol se pone.',
    },
    {
      kind: 'task',
      text: 'Espera ahora a la luna nueva.',
      hint: 'Media vuelta después: unos 14 días. Es cuando pasa entre la Tierra y el Sol.',
      done: (context) => (readingOf(context, 'Luna')?.phase?.lit ?? 1) < 1 - FULL,
      note: 'Nueva: la mitad iluminada mira al Sol, y a nosotros nos da la oscura. Está en el cielo de día, y no se ve.',
    },
    {
      kind: 'question',
      text: 'Con luna llena, la Tierra está entre el Sol y la Luna. ¿Por qué no hay un eclipse cada mes?',
      options: [
        'La sombra de la Tierra no llega tan lejos',
        'La Luna suele pasar por encima o por debajo de la sombra',
        'Los hay, pero no se ven',
      ],
      answer: 1,
      note: 'Su órbita está inclinada 5 grados. Parece poco, pero a esa distancia son 34 000 km, y la sombra mide la cuarta parte.',
    },
    {
      kind: 'task',
      text: 'Haz que haya eclipses: párala, quita la inclinación de la Luna y ponla en marcha.',
      hint: `${STOP} Con la Luna seleccionada, pon a 0 «Inclinación de la órbita».`,
      done: (context) => {
        const { lunar = 0, solar = 0 } = readingOf(context, 'Luna')?.eclipses ?? {};
        return lunar > 0 && solar > 0;
      },
      note: 'Ahora hay dos en cada vuelta: de Luna, al cruzar la sombra de la Tierra, y de Sol, al taparlo ella. Los de verdad son pocos: hacen falta dos cosas a la vez.',
    },
  ],
  next: 'Baja el ritmo del tiempo a 0,1 y mira cómo se oscurece la Luna al entrar en la sombra.',
};

export const astronomy = [orbiting, kepler, escaping, phases];
