import { chronograph, furnace, gun, target } from '@/experiments/ballistics';
import { gauge, named } from '../checks';
import { onTable } from '../stage';
import type { Lesson, LessonContext } from '../types';

const setting = (context: LessonContext, name: string, key: string) =>
  named(context, name)?.params[key] ?? 0;
const got = (context: LessonContext, name: string, key: string) => gauge(context, name, key);

export const testing: readonly Lesson[] = [
  {
    id: 'parar-una-bala',
    category: 'ballistics',
    title: 'Qué para una bala',
    summary: 'Energía, velocidad y materiales, en el túnel de tiro.',
    setup: onTable(4.6, (b) => {
      gun(b, 1.6, 2);
      chronograph(b, 0.4, 'Cronógrafo');
      target(b, -1, 'Placa', { plate: 2, millimetres: 5 });
    }),
    steps: [
      {
        kind: 'question',
        text: 'Una bala pesa 8 g y va a 360 m/s. Otra pesa la mitad y va a 940. ¿Cuál lleva más energía?',
        options: ['La que pesa más', 'La que va más deprisa', 'Las dos igual'],
        note: 'Apuntado. Vamos a dispararlas a la misma placa de acero, de 5 mm.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y dispara la lenta y pesada: a pie, mira el cañón y pulsa E.',
        hint: 'También puedes seleccionar el cañón y pulsar «Disparar».',
        done: (context) => (got(context, 'Placa', 'enters') ?? 0) > 100,
        note: 'La ha parado: 518 J, y solo ha hecho un hoyo.',
      },
      {
        kind: 'task',
        text: 'Cambia la munición a «Rápida y ligera» y dispara otra vez.',
        hint: 'A pie, mira el cañón y pulsa R hasta que salga.',
        done: (context) =>
          setting(context, 'Cañón', 'ammo') === 3 && (got(context, 'Placa', 'leaves') ?? 0) > 0,
        note: 'La ha atravesado: llevaba 1767 J. Pesa la mitad, pero la velocidad cuenta al cuadrado.',
      },
      {
        kind: 'task',
        text: 'Busca un grosor de acero que la pare, y dispara para comprobarlo.',
        hint: 'El grosor está en el inspector de la placa. Prueba con 8 mm, y luego con 10.',
        done: (context) =>
          setting(context, 'Cañón', 'ammo') === 3 &&
          (got(context, 'Placa', 'enters') ?? 0) > 700 &&
          got(context, 'Placa', 'leaves') === 0,
        note: 'Con unos 8 mm basta. Cada metro cuadrado pesa más de 60 kg: por eso nadie lleva un chaleco de acero así.',
      },
      {
        kind: 'question',
        text: 'Los chalecos son de kevlar, que es un tejido. ¿Cómo para una bala una tela?',
        options: [
          'Es más dura que el acero',
          'Muchos hilos la agarran a la vez',
          'La hace rebotar',
        ],
        answer: 1,
        note: 'Cada hilo tira de sus vecinos y reparte la energía. Contra una punta dura, que los aparta, hace falta añadir una placa.',
      },
    ],
    next: 'En el sótano, en la mesa del túnel, pon «El chaleco» y prueba las cinco municiones.',
  },
  {
    id: 'pendulo-bala',
    category: 'ballistics',
    title: 'La velocidad de una bala, con una regla',
    summary: 'Cómo se midió por primera vez, en 1742, sin ningún cronómetro.',
    setup: onTable(4.6, (b) => {
      gun(b, 1.6, 2);
      b.rest('ballistics.pendulum', [-0.8, 0, 0], { name: 'Péndulo', anchored: true });
    }),
    steps: [
      {
        kind: 'task',
        text: 'Pulsa «Iniciar» y dispara al bloque colgado. Mira en su base cuánto sube.',
        hint: 'A pie, mira el cañón y pulsa E. También puedes seleccionarlo y pulsar «Disparar».',
        done: (context) => (got(context, 'Péndulo', 'rise') ?? 0) > 80,
        note: 'La bala, de 8 g, se queda dentro del bloque, de 2 kg, y los dos suben juntos unos 10 cm.',
      },
      {
        kind: 'question',
        text: 'Para subir 10 cm hay que salir a √(2 · 9,81 · 0,1). ¿A qué velocidad salió el bloque?',
        options: ['A 0,14 m/s', 'A 1,4 m/s', 'A 14 m/s'],
        answer: 1,
        note: 'Es la misma velocidad con la que llegaría abajo algo que cae desde 10 cm.',
      },
      {
        kind: 'question',
        text: 'Masa por velocidad es igual antes y después: 0,008 · v = 2,008 · 1,4. ¿A cuánto iba la bala?',
        options: ['A unos 35 m/s', 'A unos 350 m/s', 'A unos 3500 m/s'],
        answer: 1,
        note: 'Una regla y una cuenta. Eso es la cantidad de movimiento, y en un choque nunca se pierde.',
      },
      {
        kind: 'task',
        text: 'Compruébalo: pon un «Cronógrafo de balas» entre el cañón y el péndulo, y dispara otra vez.',
        hint: 'Está en Balística. Tiene que quedar en línea, para que la bala pase por el medio.',
        category: 'ballistics',
        done: (context) =>
          Object.values(context.world.entities).some(
            (piece) =>
              piece.type === 'ballistics.chronograph' &&
              (gauge(context, piece.name, 'speed') ?? 0) > 300,
          ),
        note: 'Casi lo mismo que en tu cuenta. Benjamin Robins lo hizo así, y descubrió lo mucho que frena el aire a una bala.',
      },
      {
        kind: 'question',
        text: 'Si el bloque pesara el doble, ¿cuánto subiría?',
        options: ['La mitad', 'La cuarta parte', 'Lo mismo'],
        note: 'Apuntado. Cambia el peso y dispara.',
      },
      {
        kind: 'task',
        text: 'Pon un bloque de 4 kg y dispara.',
        hint: '«El bloque pesa» está en el inspector del péndulo.',
        done: (context) => {
          const rise = got(context, 'Péndulo', 'rise') ?? 0;
          return setting(context, 'Péndulo', 'kilograms') === 4 && rise > 15 && rise < 40;
        },
        note: 'La cuarta parte: sale a la mitad de velocidad, y la altura va con el cuadrado.',
      },
    ],
    next: 'Repite con la «Rápida y ligera» y calcula su velocidad. ¿Coincide con el cronógrafo?',
  },
  {
    id: 'cortafuegos',
    category: 'ballistics',
    title: 'Por qué aguanta una puerta cortafuegos',
    summary: 'No basta con no arder: hay que no dejar pasar el calor.',
    setup: onTable(2.4, (b) => {
      b.control(furnace(b, 0, 'Horno', 0, 5), 60);
    }),
    steps: [
      {
        kind: 'question',
        text: 'En el horno hay una plancha de acero de 5 mm. El acero no arde. ¿Serviría como puerta contra incendios?',
        options: ['Sí, porque no arde', 'No, porque deja pasar el calor'],
        note: 'Apuntado. Al otro lado no puede subir más de 140 °C.',
      },
      {
        kind: 'task',
        text: 'Pon en marcha el horno y espera a ver cuánto aguanta el acero.',
        hint: 'Con «Acelerar» a 60, cada segundo es un minuto.',
        done: (context) =>
          setting(context, 'Horno', 'lining') === 0 && got(context, 'Horno', 'failed') !== null,
        note: 'Unos pocos minutos. Por detrás quema igual que por delante, y lo que haya cerca empieza a arder.',
      },
      {
        kind: 'task',
        text: 'Prueba ahora con yeso de 30 mm y espera a que pase media hora de incendio.',
        hint: 'La placa se cambia mirándola, con R; el grosor, en el inspector.',
        done: (context) =>
          setting(context, 'Horno', 'lining') === 3 &&
          (got(context, 'Horno', 'minutes') ?? 0) >= 30 &&
          got(context, 'Horno', 'failed') === null,
        note: 'Se queda un buen rato en unos 100 °C: el yeso lleva agua dentro, y se gasta el calor en evaporarla.',
      },
      {
        kind: 'question',
        text: 'Una puerta cortafuegos es de chapa de acero por fuera. ¿Qué lleva por dentro?',
        options: ['Aire', 'Más acero', 'Lana de roca o yeso'],
        answer: 2,
        note: 'El acero le da fuerza, y lo de dentro frena el calor. Una «EI 60» aguanta una hora: tiempo para salir.',
      },
    ],
    next: 'Prueba con madera de 40 mm: arde, pero se come menos de un milímetro por minuto. Por eso las vigas gruesas aguantan más de lo que parece.',
  },
];
