import { quatFromEuler } from '@/core/math';
import { strokeAt } from '@/systems/engines/strokes';
import { CAR_HEIGHT, createPetrolCar } from '../car';
import { all, isTurning, rpm } from '../checks';
import { staged } from '../stage';
import type { Lesson, LessonContext } from '../types';

const CUTAWAY = 'motor.cutaway';
const KART = 'vehicle.kart';

const engineOf = (context: LessonContext) => {
  const [engine] = all(context, CUTAWAY);
  return engine ? context.lab.engineOf(engine.id) : null;
};

const carOf = (context: LessonContext) => {
  const [car] = all(context, KART);
  return car ? context.lab.vehicleOf(car.id) : null;
};

/** Lleva montado en el eje algo que gira. */
const turnsSomething = (context: LessonContext) => {
  const { world } = context;
  return Object.values(world.connections).some(({ kind, a, b }) => {
    const isOnShaft = kind === 'hinge' && b !== null && world.entities[b]?.type === CUTAWAY;
    return isOnShaft && isTurning(context, world.entities[a]);
  });
};

export const strokes: Lesson = {
  id: 'cuatro-tiempos',
  category: 'motors',
  title: 'Los cuatro tiempos',
  summary: 'Cómo una explosión se convierte en giro.',
  setup: staged((stage) => {
    const table = stage.put(
      'primitive.box',
      { x: 3.4, z: 2.6 },
      {
        name: 'Mesa',
        materialId: 'wood',
        anchored: true,
        params: { width: 1.4, height: 0.7, depth: 0.8 },
      },
    );
    stage.put(CUTAWAY, { on: table, y: 0.7 }, { anchored: true });
  }),
  steps: [
    {
      kind: 'task',
      text: 'Pulsa «Iniciar», acércate y mira el motor por arriba.',
      hint: 'El botón está arriba, en el centro. También con la tecla P.',
      done: (context) => context.lab.elapsed > 1 && engineOf(context)?.running === true,
      note: 'El pistón va y viene, y la biela lo convierte en giro. Azul, entra aire con gasolina; naranja, arde; gris, sale el humo.',
    },
    {
      kind: 'question',
      text: 'De los cuatro tiempos, ¿en cuántos empuja la gasolina?',
      options: ['En uno', 'En dos', 'En los cuatro'],
      answer: 0,
      note: 'Solo en la explosión. En los otros tres el pistón se mueve porque el cigüeñal sigue girando por su inercia.',
    },
    {
      kind: 'task',
      text: 'Baja el acelerador al 10 % y espera a pillarlo en la explosión.',
      hint: 'Selecciona el motor: el inspector tiene el acelerador y dice en qué tiempo está.',
      done: (context) => {
        const engine = engineOf(context);
        return engine?.running === true && engine.speed < rpm(5) && strokeAt(engine.angle) === 2;
      },
      note: 'Las dos válvulas están cerradas. Si se abriera una, la fuerza se escaparía por ella en vez de empujar el pistón.',
    },
    {
      kind: 'question',
      text: 'Un coche va a 3000 vueltas por minuto. ¿Cuántas explosiones da cada cilindro en ese minuto?',
      options: ['750', '1500', '3000'],
      answer: 1,
      note: 'Una cada dos vueltas: 1500. Con cuatro cilindros que se turnan, siempre hay uno empujando.',
    },
    {
      kind: 'task',
      text: 'Detén, coloca una rueda en el eje del motor e inicia otra vez.',
      hint: 'Está en Mecánica. Acércala a la punta naranja del eje: se queda montada.',
      category: 'mechanics',
      done: turnsSomething,
      note: 'Una rueda pesada en el eje guarda giro entre una explosión y otra. Los motores de verdad la llevan: es el volante de inercia.',
    },
  ],
  next: 'Dibuja tu propio cigüeñal con «Pieza a medida»: una leva con el agujero para un eje, y móntala en el motor.',
};

export const driving: Lesson = {
  id: 'consumo',
  category: 'motors',
  title: 'Lo que gasta un coche',
  summary: 'En qué se va la gasolina: acelerar, rodar y frenar.',
  openDoor: true,
  setup: staged((stage) => {
    // Mirando hacia la persiana, que está abierta.
    const { entities, connections } = createPetrolCar(
      { position: [4, CAR_HEIGHT, 2.5], rotation: quatFromEuler(0, Math.PI, 0) },
      { params: { fuel: 0.04 } },
    );
    stage.entities.push(...entities);
    stage.connections.push(...connections);
    stage.put('fuel.can', { x: 5.8, z: 2.5 });
  }),
  steps: [
    {
      kind: 'task',
      text: 'El coche está casi seco. Pasa a explorar, acércate por detrás, mira el motor y pulsa E para repostar.',
      hint: 'Tab cambia entre construir y explorar. El bidón tiene que estar a menos de 3 m del motor.',
      done: (context) => {
        const [engine] = all(context, 'motor.combustion');
        return engine !== undefined && (context.lab.fuelOf(engine)?.litres ?? 0) > 0.5;
      },
      note: 'Un litro de gasolina guarda unos 32 millones de julios: lo que gasta una bombilla de 10 W en más de un mes.',
    },
    {
      kind: 'task',
      text: 'Mira ahora el asiento, pulsa E para subir y sal al patio, a 15 km/h por lo menos.',
      hint: 'Se acelera con la tecla de andar hacia delante. La persiana está abierta, justo enfrente.',
      done: (context) => (carOf(context)?.speed ?? 0) * 3.6 >= 15,
      note: 'Mira «Ahora gasta»: arrancando es altísimo, y baja al coger velocidad. Poner el coche en marcha es lo que más cuesta.',
    },
    {
      kind: 'question',
      text: 'Al frenar, el coche pierde la energía que llevaba. ¿Dónde va a parar?',
      options: ['Vuelve al depósito', 'Se convierte en calor', 'Desaparece'],
      answer: 1,
      note: 'Calienta los frenos y las ruedas. Un coche eléctrico puede recuperar una parte: su motor frena haciendo de generador.',
    },
    {
      kind: 'task',
      text: 'Recorre 20 m por lo menos y para del todo.',
      hint: 'Se frena con la tecla de saltar, o con la de andar hacia atrás. Cuidado con los obstáculos del fondo.',
      done: (context) => {
        const car = carOf(context);
        return car !== null && car.distance > 20 && Math.abs(car.speed) < 0.1;
      },
      progress: (context) => [Math.min(20, Math.floor(carOf(context)?.distance ?? 0)), 20],
      note: 'Mira la media. En una ciudad pasa esto en cada semáforo: por eso los coches gastan más allí que en carretera.',
    },
    {
      kind: 'question',
      text: '¿Quién gasta menos en el mismo camino?',
      options: ['Quien acelera y frena a menudo', 'Quien mantiene un ritmo suave'],
      answer: 1,
      note: 'Cada frenazo tira lo que costó acelerar. Mantener la velocidad solo cuesta vencer el aire y el roce.',
    },
  ],
  next: 'Cámbiale el motor: quita el de gasolina y pon uno eléctrico de coche con su batería. ¿Qué dice el cuadro al frenar?',
};
