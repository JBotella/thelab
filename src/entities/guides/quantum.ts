import type { Guides } from './types';

export const quantum: Guides = {
  'quantum.source': {
    what: 'Una cápsula con átomos que se rompen solos. Al hacerlo sueltan rayos: alfa, beta o gamma. En la vida real solo la tocan especialistas.',
    steps: [
      'Elige el isótopo en el inspector y ponle cerca un contador Geiger.',
      'Los dos últimos se gastan en minutos: pulsa «Preparar una nueva» para volver a empezar.',
      'Aleja el contador: al doble de distancia cuenta la cuarta parte.',
    ],
    idea: 'Nadie sabe cuándo se romperá un átomo, pero de un montón se sabe cuántos lo harán. En cada vida media se rompe la mitad de los que quedan.',
    experiment:
      'Pon protactinio y cronometra: en 70 segundos marca la mitad, y en 140, la cuarta parte. Con el carbono-14 tarda 5730 años, y así se fechan las momias.',
  },
  'quantum.geiger': {
    what: 'Cuenta los rayos que entran por la punta de su tubo, uno a uno. Cada uno suena como un clic.',
    steps: [
      'Pon la punta del tubo cerca de una fuente.',
      'Su pantalla dice cuántos cuenta por segundo, y no para quieta: es azar de verdad.',
      'Mete algo en medio y mira cuántos pasan.',
    ],
    idea: 'Sin ninguna fuente también cuenta alguno: hay radiactividad en las piedras, en el aire y hasta en los plátanos. Es muy poca y no hace daño.',
    experiment:
      'Mide con la fuente a 5, 10 y 20 cm y apúntalo en el cuaderno: sale la ley del cuadrado de la distancia, igual que con la luz.',
  },
  'quantum.shield': {
    what: 'Una lámina para poner entre la fuente y el contador. Elige de qué es y cuánto mide de gruesa.',
    steps: [
      'Colócala de pie entre los dos.',
      'Cambia el material y el grosor en el inspector.',
      'También frenan los rayos las demás piezas: una caja de plomo, un vaso de agua o una pared de madera.',
    ],
    idea: 'Lo que frena es la cantidad de materia que hay que cruzar. Por eso el plomo, que pesa mucho, abulta poco.',
    experiment:
      'Prueba con las tres fuentes: el papel para los alfa, unos milímetros de aluminio los beta, y los gamma pasan hasta con un dedo de plomo.',
  },
  'quantum.cloud': {
    what: 'Dentro hay un vapor de alcohol a punto de hacerse niebla. Al pasar una partícula, deja una fila de gotitas, como la estela de un avión.',
    steps: [
      'Mírala desde arriba: siempre pasa algo, aunque no haya ninguna fuente.',
      'Pon una fuente radiactiva encima o al lado.',
      'Los rastros gordos y cortos son alfa; los finos y torcidos, beta; los que cruzan de lado a lado, muones.',
    ],
    idea: 'Los muones vienen del espacio: nacen cuando un rayo cósmico choca con el aire, a 15 km de altura. Cada segundo te cruzan unos cien.',
    experiment:
      'Pon una fuente de americio en el centro: salen rastros alfa en todas direcciones, todos igual de largos.',
  },
  'quantum.slits': {
    what: 'Una luz tan débil que llega grano a grano pasa por dos rendijas. Cada grano deja un solo punto en la pantalla.',
    steps: [
      'Sube los fotones con la rueda y espera: al principio parecen caer al azar.',
      'Con unos miles aparecen las franjas.',
      'Pon «Mirar por cuál pasa» en Sí, y empieza otra vez.',
    ],
    idea: 'Cada fotón llega solo, y aun así se forman franjas, como con las olas. Es como si pasara por las dos rendijas a la vez.',
    experiment:
      'Al mirar por cuál pasa, las franjas desaparecen. No es un fallo del aparato: la naturaleza es así, y nadie lo ha podido explicar con sentido común.',
  },
  'quantum.photocell': {
    what: 'Luz que da en un metal y le arranca electrones. Si salen, pasa corriente. Así funcionan las placas solares y la cámara del móvil.',
    steps: [
      'Cambia el color de la luz con la rueda: de rojo, 700 nm, a ultravioleta, 200.',
      'Cambia el metal y el brillo en el inspector.',
      'Mira a partir de qué color empieza a salir corriente.',
    ],
    idea: 'La luz va en granos, los fotones, y cada uno arranca un electrón o ninguno. Uno rojo no tiene bastante, por muchos que mandes. Einstein ganó el Nobel por esto.',
    experiment:
      'Con cesio y luz roja, sube el brillo al 100 %: nada. Baja a 580 nm con poca luz: sale corriente al momento.',
  },
};
