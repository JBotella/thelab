import type { Guides } from './types';

const PIPE =
  'Con la pieza seleccionada, pulsa C y une su boca azul con la de otra: es una tubería.';

export const fluids: Guides = {
  'fluid.tank': {
    what: 'Guarda agua. Puesto en alto también le da presión, como la torre de agua de un pueblo.',
    steps: [
      PIPE,
      'Está abierto por arriba: también se llena con lo que caiga dentro.',
      'En el patio, al iniciar, recoge la lluvia. Para no esperar, aquí en un minuto cae dentro lo de una hora: con un temporal, unos 4 cm.',
      'Elige cuánta agua tiene al empezar. Cada litro pesa un kilo.',
      'Sus dos bornes son un flotador: conducen cuando el agua llega a la altura elegida.',
    ],
    idea: 'La presión depende de la altura del agua y no de la anchura del depósito: P = ρ · g · h. Cada 10 m son casi 1 bar.',
    experiment:
      'Une por abajo dos depósitos de distinta anchura, uno lleno y otro vacío. El agua pasa de uno a otro hasta quedar a la misma altura en los dos.',
  },
  'fluid.pool': {
    what: 'Una piscina transparente en la que las cosas flotan o se hunden.',
    steps: [
      'Pon cosas encima o dentro y pulsa P. Lo que flota, flota solo.',
      'Selecciona una pieza que toque el agua: el inspector dice con cuánta fuerza la empuja hacia arriba.',
      'Si metes mucho, el agua sube, y la que no cabe se derrama.',
      PIPE,
    ],
    idea: 'Principio de Arquímedes: el agua empuja hacia arriba con el peso del agua que se aparta. Flota lo que pesa menos que el agua que ocuparía entero.',
    experiment:
      'Mete tres cubos iguales de espuma, madera y acero. La espuma casi no se hunde, la madera se hunde dos tercios y el acero se va al fondo.',
  },
  'fluid.hull': {
    what: 'Una caja de chapa abierta por arriba, como una barcaza. Flota aunque sea de acero.',
    steps: [
      'Déjala con cuidado sobre el agua de una piscina.',
      'Cárgala poniendo cosas dentro, o suéldalas para que no resbalen.',
      'Si el borde queda bajo el agua, se inunda y se hunde.',
      'Cambia sus medidas y el grosor de la chapa para que aguante más.',
    ],
    idea: 'El acero solo se hunde, pero un casco aparta también el agua que cabría en su hueco. Flota si todo él, con el aire de dentro, pesa menos que esa agua.',
    experiment:
      'Pon dentro un cubo de acero de 20 cm, que pesa 63 kg: baja unos 10 cm y sigue a flote. Con uno de 33 cm se hunde.',
  },
  'fluid.main': {
    what: 'La acometida de agua de la calle. Da toda la que se le pida, a la presión elegida.',
    steps: [
      PIPE,
      'Pon una válvula detrás para poder cortarla.',
      'Cambia la presión en el inspector. En una casa hay unos 3 bar.',
    ],
    idea: 'El agua va de donde hay más presión a donde hay menos. 1 bar la empuja hasta unos 10 m de altura.',
    experiment:
      'Conéctala a un caño y prueba tuberías de 20, 40 y 60 mm. Cuanto más estrecha, menos agua llega: casi toda la presión se pierde por el camino.',
  },
  'fluid.pump': {
    what: 'Empuja el agua. Sirve para subirla, para darle presión o para hacerla circular.',
    steps: [
      'Conecta la entrada a un depósito y la salida a donde quieras llevarla.',
      'Sin cables funciona sola. Con cables es de 230 V: se puede enchufar directamente.',
      'Elige la presión y el caudal máximos en el inspector. Parada, no deja volver el agua.',
    ],
    idea: 'No da a la vez toda su presión y todo su caudal: cuanto más alto tiene que subir el agua, menos mueve.',
    experiment:
      'Sube agua a un depósito puesto a 1 m de altura y después a 3 m, y compara el caudal. Baja la presión máxima a 0,2 bar: a 3 m ya no llega nada.',
  },
  'fluid.valve': {
    what: 'Una llave de paso: regula cuánta agua pasa, como un grifo.',
    steps: [
      'Ponla en medio, con una tubería a cada lado.',
      'Gírala en el inspector o, a pie, con la rueda.',
      'Con la palanca a lo largo está abierta; atravesada, cerrada.',
    ],
    idea: 'Al cerrarla, el agua tiene que pasar deprisa por un hueco estrecho y ahí pierde presión. El caudal es área por velocidad: Q = A · v.',
    experiment:
      'Con el agua en marcha, selecciona la válvula y apunta el caudal al 100, al 50 y al 10 %. No baja en proporción: casi todo el cambio está al final.',
  },
  'fluid.solenoid': {
    what: 'Una válvula que se abre con electricidad. La llevan las lavadoras y el riego automático.',
    steps: [
      'Ponla en medio, con una tubería a cada lado.',
      'Dale 12 V para abrirla. Sin corriente se cierra sola.',
      'Mándala con un interruptor, un sensor o un microcontrolador.',
    ],
    idea: 'Un electroimán levanta el cierre. Que sin corriente quede cerrada es a propósito: si hay un apagón, no hay inundación.',
    experiment:
      'Haz un depósito que se llene solo: el flotador activa un relé, y la electroválvula se alimenta por su contacto cerrado en reposo. Al llenarse, se corta el agua.',
  },
  'fluid.check': {
    what: 'Deja pasar el agua en un solo sentido. El corazón tiene cuatro válvulas que hacen lo mismo.',
    steps: [
      'Ponla en medio, con una tubería a cada lado.',
      'El cono apunta hacia donde deja ir el agua.',
    ],
    idea: 'El agua que va en el sentido bueno la abre, y la que intenta volver la cierra. Es para el agua lo que un diodo para la corriente.',
    experiment:
      'Une por abajo un depósito lleno y otro vacío con esta válvula en medio. En un sentido se igualan; si le das la vuelta, no pasa ni una gota.',
  },
  'fluid.spout': {
    what: 'Una salida por la que cae el agua al aire: un grifo o una fuente.',
    steps: [
      'Une una tubería a su boca, abajo.',
      'Pon un depósito o un vaso debajo de la punta para recogerla.',
      'Añade una válvula en la tubería para regularlo.',
    ],
    idea: 'La velocidad con la que sale depende de la altura del agua que la empuja: v = √(2 · g · h), la ley de Torricelli.',
    experiment:
      'Aliméntalo desde un depósito elevado y mira cómo adelgaza el chorro al vaciarse. Con cuatro veces menos altura sale la mitad de agua.',
  },
  'fluid.turbine': {
    what: 'Convierte el agua que pasa en giro. Es el corazón de una central hidroeléctrica.',
    steps: [
      'Une la entrada a un depósito en alto o a una toma de agua, y la salida a un caño o a otro depósito.',
      'Monta en su eje una polea, un engranaje o una rueda. Sin nada en el eje, el agua apenas pasa.',
      'Elige en el inspector el agua por vuelta: con más, gira más despacio y con más fuerza.',
    ],
    idea: 'La potencia es presión por caudal: P = p · Q. Cada litro que baja 100 m puede dar casi 1000 J, y un poco siempre se pierde.',
    experiment:
      'Pon una polea en su eje y otra en un motor, únelas con una correa y conecta una bombilla al motor. Con 1 bar en la toma de agua, luce; con 3 gira demasiado deprisa y la quema.',
  },
  'fluid.cylinder': {
    what: 'Convierte la presión del agua en fuerza. Es lo que mueve una excavadora, un gato de taller o los frenos de un coche.',
    steps: [
      'Pon encima lo que quieras levantar: queda montado en el vástago.',
      'Sube al entrar agua por la boca de abajo, y baja al entrar por la de arriba o por su propio peso.',
      'Con una válvula entre la toma de agua y el cilindro controlas el movimiento.',
    ],
    idea: 'La fuerza es presión por área: F = P · A. Con el doble de radio levanta cuatro veces más, pero necesita cuatro veces más agua.',
    experiment:
      'Con 3 bar levanta unos 600 kg. Sube una carga y cierra la válvula a mitad de camino: se queda quieta, porque el agua no se puede comprimir.',
  },
};
