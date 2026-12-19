import type { Guides } from './types';

export const automation: Guides = {
  'automation.button': {
    what: 'Un contacto que solo se cierra mientras lo aprietas, como un timbre.',
    steps: [
      'Ponlo en medio de un cable, como un interruptor.',
      'Mantenlo pulsado con E a pie, o en el inspector.',
      'Para que algo se quede encendido, llévalo a una entrada de un microcontrolador y elige «Cambia cada vez que…».',
    ],
    idea: 'Un interruptor recuerda su posición; un pulsador, no. Para que una máquina recuerde una pulsación hace falta algo con memoria.',
    experiment:
      'Haz una memoria: el pulsador da corriente a la bobina de un relé, con el común al + y el contacto abierto en reposo unido al borne del pulsador que va a la bobina. Al soltar, sigue activado.',
  },
  'automation.presence': {
    what: 'Un rayo que nota si algo lo corta. Es el de las puertas de los ascensores y el de las alarmas.',
    steps: [
      'Ponlo en una pared o en un poste: el rayo sale de su cara.',
      'Elige el alcance en el inspector. En marcha, el rayo se ve rojo y pasa a verde al cortarse.',
      'Sus bornes son un contacto: conduce mientras detecta una pieza, o a ti.',
    ],
    idea: 'Un sensor convierte algo del mundo en una señal eléctrica. Con uno y algo que actúe, una máquina reacciona sola.',
    experiment:
      'Une en un solo circuito una batería, el sensor y el mando de la persiana. Ya tienes una puerta automática: se abre cuando pasas por delante.',
  },
  'automation.light': {
    what: 'Un contacto que se cierra cuando le llega luz. Las farolas usan uno para saber si es de noche.',
    steps: [
      'Apúntalo hacia una bombilla o un LED.',
      'Ajusta la luz mínima: cuanto más baja, más sensible.',
      'No nota la luz del techo ni la del sol, solo la de tus lámparas.',
    ],
    idea: 'La luz se reparte al alejarse: al doble de distancia llega la cuarta parte, E = P / (4 · π · d²).',
    experiment:
      'Ponlo frente a una bombilla encendida y aléjalo hasta que deje de conducir. Con una bombilla de cuatro veces más potencia llegará el doble de lejos.',
  },
  'automation.controller': {
    what: 'Un pequeño ordenador que mira sus entradas y decide sus salidas según tu programa, como el de una lavadora o un robot.',
    steps: [
      'Aliméntalo con 5 a 30 V entre sus bornes + y −.',
      'Entradas (E1 a E4): únelas al + a través de un pulsador o un sensor.',
      'Salidas (S1 a S4): conecta ahí lo que quieras mandar, y que vuelva al −.',
      'Con la pieza seleccionada, elige en el inspector qué hace cada salida. Se puede cambiar en marcha.',
    ],
    idea: 'Todo programa de control hace lo mismo: leer, decidir y actuar, muchas veces por segundo. Las condiciones se combinan con «todas» (Y) o «alguna» (O).',
    experiment:
      'Conecta tres LED, cada uno con su resistencia, a tres salidas: que uno parpadee siempre, otro siga a un pulsador y el tercero se apague con retraso al soltarlo.',
  },
  'automation.receiver': {
    what: 'Manda sobre la persiana del laboratorio desde tus circuitos.',
    steps: [
      'Dale 12 V y la persiana se abre. Al quitárselos, se cierra.',
      'Ponlo detrás de un interruptor, un sensor o una salida del microcontrolador.',
      'Mientras la señal no cambie, la persiana se puede seguir usando a mano.',
    ],
    idea: 'En automatización, quien actúa va separado de quien decide. Por eso puedes cambiar la forma de abrirla sin tocar la puerta.',
    experiment:
      'Mándalo con un sensor de presencia y un microcontrolador en «Se apaga con retraso si…». La persiana esperará unos segundos antes de bajar.',
  },
};
