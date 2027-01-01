import type { Guides } from './types';

export const ground: Guides = {
  'ground.press': {
    what: 'Estira o aplasta una barrita de 10 mm de grosor hasta que se rompe, y dibuja cuánto ha aguantado. Así se decide de qué hacer un puente.',
    steps: [
      'Elige la probeta y si la estira o la aplasta.',
      'Ponla en marcha con E. Con la rueda cambias lo deprisa que avanza.',
      'Cuando se rompa, párala y vuelve a ponerla: sale una probeta nueva.',
      'Lo duro apenas cede: el hormigón, una centésima de milímetro. Aquí se ve exagerado; el número es el de verdad.',
    ],
    idea: 'El acero avisa: se estira mucho antes de partirse. El vidrio salta de golpe. Por eso las casas llevan acero dentro del hormigón.',
    experiment:
      'Estira el hormigón: se parte con 3 MPa. Ahora aplástalo: aguanta 35, más de diez veces más.',
  },
  'ground.shaker': {
    what: 'Un suelo que tiembla. Lo que pongas encima nota lo mismo que en un terremoto de verdad.',
    steps: [
      'Construye algo encima, o monta un edificio de prueba.',
      'Ponla en marcha y busca con la rueda la frecuencia que más daño hace.',
      'En el inspector eliges cuánto se mueve, y si va de lado a lado o como un terremoto.',
    ],
    idea: 'Lo que tira los edificios no es lo que se mueve el suelo, sino lo deprisa que cambia de sentido: la aceleración, que se mide en g.',
    experiment:
      'Apila cinco cajas y sube la frecuencia despacio: caen a partir de cierta sacudida. Más anchas y bajas aguantan más.',
  },
  'ground.tower': {
    what: 'La maqueta de un edificio que se balancea como uno de verdad con esos pisos. Si se tuerce demasiado, se cae.',
    steps: [
      'Móntalo sobre la mesa vibratoria y ponla en marcha.',
      'Cambia sus pisos, de qué está hecho y si lleva un contrapeso arriba.',
      'Su pantalla dice cuánto se aparta la punta y cuál es su frecuencia.',
    ],
    idea: 'Cada edificio tiene su ritmo, como un columpio: uno de 10 pisos va a 1 Hz. Si el suelo tiembla justo a ese ritmo, cada empujón se suma.',
    experiment:
      'Con la mesa a 1 Hz cae el de 10 pisos y el de 3 ni se entera. A 3,3 Hz ocurre al revés.',
  },
  'ground.seismograph': {
    what: 'Dibuja los temblores. Dentro hay una masa colgada: cuando el suelo se mueve, ella se queda casi quieta, y la diferencia se escribe en el papel.',
    steps: [
      'Ponlo sobre la mesa vibratoria.',
      'El papel guarda los últimos 12 segundos.',
      'Su pantalla da la mayor sacudida y cuántas hay por segundo.',
    ],
    idea: 'Con tres sismógrafos en sitios distintos se sabe dónde ha sido un terremoto: las ondas llegan antes al que está más cerca.',
    experiment:
      'Pon uno en la mesa vibratoria y otro en la mesa de al lado: solo el primero dibuja olas.',
  },
};
