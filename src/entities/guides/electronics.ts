import type { Guides } from './types';

export const electronics: Guides = {
  'electronic.diode': {
    what: 'Una válvula para la corriente: solo la deja pasar en un sentido. Protege aparatos y convierte la corriente alterna en continua.',
    steps: [
      'Ponlo en serie, con el + hacia el lado por el que llega la corriente. La banda marca el −.',
      'No lo conectes solo entre los bornes de una batería: hace falta algo que limite la corriente.',
    ],
    idea: 'Necesita unos 0,7 V para empezar a conducir, y los pierde por el camino. En sentido contrario no pasa nada.',
    experiment:
      'Ponlo en serie con una bombilla y después dale la vuelta: se apaga. Con cuatro diodos en puente, la bombilla luce conectes como conectes la batería.',
  },
  'electronic.led': {
    what: 'Un diodo que da luz. Gasta muy poco: es el piloto de los aparatos y la luz de casi todas las lámparas de hoy.',
    steps: [
      'Pon siempre una resistencia en serie. Con 12 V sirve una de 10 Ω, el valor con el que viene.',
      'Su + tiene que mirar hacia el + de la batería; al revés no luce.',
      'Elige el color en el inspector.',
    ],
    idea: 'La resistencia se queda con la tensión que sobra: I = (V − 3) / R. Con 12 V y 10 Ω pasan unos 0,9 A, y el LED aguanta 1.',
    experiment:
      'Cambia la resistencia por una de 20 Ω: luce más o menos la mitad. Quítala después y verás por qué hace falta: el LED se quema.',
  },
  'electronic.capacitor': {
    what: 'Guarda carga un momento y la devuelve cuando hace falta. Suaviza tirones y sirve para medir tiempos. Es lo que dispara el flash de una cámara.',
    steps: [
      'Conecta su + y su − a los del circuito.',
      'En paralelo con una bombilla, la mantiene encendida un momento al cortar la corriente.',
      'No pases de su tensión máxima.',
    ],
    idea: 'Guarda una carga Q = C · V. A través de una resistencia tarda τ = R · C segundos en llegar al 63 %.',
    experiment:
      'Manda una bombilla con un interruptor y pon el condensador en paralelo con ella. Al cortar la corriente se apaga poco a poco; con diez veces más capacidad, tarda diez veces más.',
  },
  'electronic.inductor': {
    what: 'Un hilo enrollado. Al pasar corriente se vuelve un imán, y se resiste a que esa corriente cambie. Está en motores, altavoces y cargadores.',
    steps: [
      'Ponla en serie, en medio de un cable. Da igual en qué sentido.',
      'Con corriente continua apenas estorba. Con alterna frena más cuanto mayor es la frecuencia.',
      'Cambia su inductancia en el inspector: más henrios, más se resiste a los cambios.',
    ],
    idea: 'Es lo contrario de un condensador. Frena la alterna con X = 2 · π · f · L ohmios; el condensador, con 1 / (2 · π · f · C).',
    experiment:
      'Ponla en serie con una bombilla y un generador de alterna. A 0,25 Hz la bombilla luce bien; a 5 Hz, casi nada. Con una batería luce siempre.',
  },
  'electronic.oscilloscope': {
    what: 'Dibuja cómo cambia una tensión con el tiempo. Es el instrumento con el que se busca qué falla en un aparato electrónico.',
    steps: [
      'Une los dos bornes de un canal a los dos puntos entre los que quieras medir.',
      'Tiene dos canales, amarillo y azul, para comparar dos partes del circuito.',
      'Selecciónalo en marcha para ver la pantalla en grande, con sus medidas.',
      'El mando elige cuántos segundos caben en la pantalla.',
    ],
    idea: 'El valor eficaz es la tensión continua que calentaría lo mismo. En una onda como la de casa es el pico entre √2: de 325 V de pico salen 230 V.',
    experiment:
      'Conecta el canal 1 a un generador de alterna de 12 V: verás una onda de 12 V de pico y unos 8,5 V eficaces.',
  },
  'electronic.transistor': {
    what: 'Un interruptor sin partes móviles que se acciona con tensión. Un procesador tiene miles de millones.',
    steps: [
      'De izquierda a derecha, sus patas son puerta, drenador y surtidor.',
      'Conecta la bombilla entre el + y el drenador, y el surtidor al −.',
      'Da tensión a la puerta: con 4 V o más conduce del todo; con menos de 2 V, nada.',
    ],
    idea: 'Por la puerta casi no pasa corriente, así que una señal muy débil manda sobre otra muy grande. Eso es amplificar.',
    experiment:
      'Pon un potenciómetro entre el + y el −, con su borne central a la puerta. A 12 V, entre el 16 % y el 34 % del mando la bombilla pasa de apagada a encendida del todo.',
  },
  'electronic.relay': {
    what: 'Un interruptor que mueve un electroimán. Con un circuito pequeño y seguro manda sobre otro grande, sin que se toquen.',
    steps: [
      'Los dos bornes de detrás son la bobina: dales 12 V para activarla.',
      'Delante, de izquierda a derecha: común, abierto en reposo y cerrado en reposo.',
      'Conecta lo que quieras mandar entre el común y uno de los otros dos.',
    ],
    idea: 'La corriente de la bobina crea un campo magnético que mueve el contacto. Entre los dos circuitos no hay ninguna conexión eléctrica.',
    experiment:
      'Alimenta una bombilla de 230 V desde un enchufe a través del relé, y su bobina desde una batería de 12 V con un pulsador. Mandas 230 V sin acercarte a ellos.',
  },
  'electronic.potentiometer': {
    what: 'Una resistencia con un mando que la reparte en dos. Es el botón del volumen.',
    steps: [
      'Conecta los bornes de los lados al circuito: el de la derecha al + y el de la izquierda al −.',
      'Toma del borne central la tensión que sale.',
      'Gira el mando en el inspector o, a pie, con la rueda.',
    ],
    idea: 'Es un divisor de tensión: por el borne central sale la parte que marca el mando. Si se le pide mucha corriente, esa tensión cae.',
    experiment:
      'Conecta una bombilla de 12 V a su borne central: hasta casi el final del recorrido apenas luce, porque no puede dar corriente. Úsalo para mandar sobre un transistor y sí funcionará.',
  },
};
