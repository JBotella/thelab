import { quatFromEuler, type Vec3 } from '@/core/math';
import { CABIN_HEIGHT, createPlane } from '@/experiments/aircraft';
import { models } from '@/experiments/drones';
import { all, mounted, riseOf } from '../checks';
import type { Lesson, LessonContext } from '../types';

const BRAIN = 'automation.autopilot';
const CABIN = 'vehicle.cabin';
/** En la carretera, un poco más allá de la puerta. Hacia el sur hay 2 km de recta. */
export const RUNWAY: Vec3 = [-20.6, CABIN_HEIGHT, 60];

const height = (context: LessonContext) => {
  const [brain] = all(context, BRAIN);
  return brain ? riseOf(context, brain) : 0;
};
/** m que se ha ido el dron de su sitio, a lo largo del suelo. */
const travelled = (context: LessonContext) => {
  const [brain] = all(context, BRAIN);
  const [x, , z] = (brain && context.lab.poseOf(brain.id)?.position) ?? [0, 0, 0];
  const [x0, , z0] = brain?.transform.position ?? [0, 0, 0];
  return brain ? Math.hypot(x - x0, z - z0) : 0;
};
const planeOf = (context: LessonContext) => {
  const [cabin] = all(context, CABIN);
  return {
    speed: (cabin && context.lab.vehicleOf(cabin.id)?.speed) ?? 0,
    rise: cabin ? riseOf(context, cabin) : 0,
    hasTail: mounted(context, 'mechanics.tail', CABIN).length > 0,
  };
};

export const flying: readonly Lesson[] = [
  {
    id: 'sostener-un-dron',
    category: 'automation',
    title: 'Cómo se sostiene un dron',
    summary: 'Cuatro hélices que solo empujan hacia arriba, y aun así va adonde quieras.',
    openDoor: true,
    setup: () => {
      const drone = models[0]!.create();
      const at: Vec3 = [3, 0.002, 3];
      return {
        entities: drone.entities.map((piece) => ({
          ...piece,
          transform: {
            ...piece.transform,
            position: piece.transform.position.map((n, i) => n + at[i]!) as unknown as Vec3,
          },
        })),
        connections: drone.connections,
      };
    },
    steps: [
      {
        kind: 'question',
        text: 'Dos de sus hélices giran a derechas y las otras dos, a izquierdas. ¿Para qué?',
        options: [
          'Para ir más rápido',
          'Para no dar vueltas sobre sí mismo',
          'Para hacer menos ruido',
        ],
        answer: 1,
        note: 'Cada motor empuja su hélice hacia un lado, y ella a él hacia el otro. Con dos y dos, se anulan.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Iniciar», mira el dron a pie, coge el mando con E y súbelo a más de metro y medio.',
        hint: 'Las teclas salen abajo, en el mando del dron. Al soltarlas, se queda quieto en el aire.',
        done: (context) => height(context) > 1.5,
        note: 'Quieto, sus cuatro hélices empujan justo lo que pesa. Para subir, un poco más; para bajar, un poco menos.',
      },
      {
        kind: 'question',
        text: 'Sus hélices solo empujan hacia arriba. ¿Cómo hará para ir hacia delante?',
        options: ['Se inclina', 'Gira las hélices', 'No puede'],
        note: 'Apuntado. Míralo de lado cuando arranque.',
      },
      {
        kind: 'task',
        text: 'Llévalo hacia delante, a más de 4 m de donde estaba.',
        hint: 'Hacia delante es hacia donde mira la flecha de su controladora.',
        done: (context) => travelled(context) > 4 && height(context) > 0.3,
        note: 'Las de detrás han girado más deprisa y lo han inclinado: ahora parte de su empuje va hacia delante.',
      },
      {
        kind: 'task',
        text: 'Pósalo en el suelo, despacio.',
        hint: 'Mantén pulsada la tecla de bajar hasta que toque.',
        done: (context) => travelled(context) > 1 && height(context) < 0.05,
        note: 'Todo esto lo hace su controladora: mira cómo está y corrige cada hélice cientos de veces por segundo.',
      },
      {
        kind: 'question',
        text: 'Si se para una de las cuatro hélices, ¿qué le pasa?',
        options: ['Nada, le quedan tres', 'Vuelve solo', 'Vuelca y cae'],
        answer: 2,
        note: 'Se queda sin quien aguante esa esquina. Por eso los que llevan carga valiosa tienen seis u ocho.',
      },
    ],
    next: 'Sal al campo con él: al otro lado de la puerta de la valla hay un circuito de aros con cronómetro.',
  },
  {
    id: 'cola-de-avion',
    category: 'motors',
    title: 'Por qué un avión necesita cola',
    summary: 'Una avioneta sin ella, y luego con ella.',
    openDoor: true,
    setup: () => {
      const { entities, connections } = createPlane(
        { position: RUNWAY, rotation: quatFromEuler(0, Math.PI, 0) },
        ['mechanics.tail'],
      );
      return { entities, connections };
    },
    steps: [
      {
        kind: 'question',
        text: 'En la carretera hay una avioneta con motor, alas y alerones, pero sin cola. ¿Qué pasará al coger velocidad?',
        options: ['Volará igual', 'Nadie sujetará el morro', 'No se moverá'],
        note: 'Apuntado. Está al salir por la persiana, pasada la puerta de la valla.',
      },
      {
        kind: 'task',
        text: 'Súbete con E y acelera a más de 60 km/h, a ver qué hace.',
        hint: 'La tecla de avanzar sube el gas, que se queda puesto. La puerta de la valla se abre con E, desde su poste.',
        done: (context) => planeOf(context).speed * 3.6 > 60,
        note: 'El motor empuja por encima de su centro y le baja el morro, y no hay nada detrás que lo levante.',
      },
      {
        kind: 'task',
        text: 'Pulsa «Reiniciar», y ponle una «Cola de avión»: está en Mecánica. Señala la cabina y va sola a su sitio.',
        hint: 'Para montarla hay que pasar a construir, con Tab.',
        category: 'mechanics',
        done: (context) => planeOf(context).hasTail,
        note: 'Es un ala pequeña y una aleta, lejos del centro. Con un brazo tan largo, poca fuerza basta para mover el morro.',
      },
      {
        kind: 'task',
        text: 'Despega y sube a más de 15 m.',
        hint: 'Avanza hasta unos 90 km/h: casi despega sola. Mira hacia arriba con el ratón y subirá.',
        done: (context) => planeOf(context).hasTail && planeOf(context).rise > 15,
        note: 'Si el morro se desvía, el aire le da de lado a la cola y lo devuelve a su sitio.',
      },
      {
        kind: 'question',
        text: '¿Qué otra cosa vuela derecha gracias a lo mismo?',
        options: ['Un globo', 'Una flecha, con sus plumas', 'Una piedra'],
        answer: 1,
        note: 'También un dardo, una cometa y un cohete con aletas: lo que frena detrás mantiene la punta delante.',
      },
    ],
    next: 'Quítale los alerones a las alas e intenta girar. Después, prueba el circuito de aros.',
  },
];
