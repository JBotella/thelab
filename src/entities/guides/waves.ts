import type { Guides } from './types';

export const waves: Guides = {
  'wave.fork': {
    what: 'Una horquilla de acero sobre una caja de madera. Al golpearla da siempre la misma nota, y por eso sirve para afinar.',
    steps: [
      'Golpéalo con E, o con el botón del inspector.',
      'Cambia su nota en el inspector: 440 Hz es el la con el que se afinan las orquestas.',
      'Pon otro igual cerca y golpea uno: el otro se pone a sonar sin que lo toques.',
    ],
    idea: 'Cada objeto tiene notas suyas. Si le llega justo esa, coge un poco de energía en cada vaivén y acaba vibrando: es la resonancia.',
    experiment:
      'Haz sonar a la vez uno de 440 y otro de 443 Hz: el sonido sube y baja tres veces por segundo. Son los batidos.',
  },
  'wave.speaker': {
    what: 'Da la nota que le pidas, de 5 a 2000 vibraciones por segundo. Empieza callado, para no molestar.',
    steps: [
      'Elige la nota con la rueda, o en el inspector. En 0 se calla.',
      'Su pantalla dice los hercios, y el inspector, lo que mide cada onda en el aire.',
      'Móntalo en un coche o en algo que gire, y escucha cómo cambia el tono al pasar.',
    ],
    idea: 'El sonido son empujones de aire que viajan a 343 m/s. Un la de 440 Hz mide 78 cm de cresta a cresta.',
    experiment:
      'Mételo en una campana de vacío y enciende la bomba: el cono se sigue moviendo, pero cada vez se oye menos.',
  },
  'wave.microphone': {
    what: 'Dibuja el sonido que le llega: lo fuerte que es, en decibelios, y su nota. Oye lo que hay a su lado, no lo que oyes tú.',
    steps: [
      'Ponlo cerca de lo que suena.',
      'La gráfica enseña 10 ms de sonido: más alta es más fuerte, y más apretada, más aguda.',
      'Apunta sus medidas en el cuaderno, tecla J, para ver cómo se apaga con la distancia.',
    ],
    idea: 'Cada 6 decibelios más es el doble de presión. Al doblar la distancia a un sonido pierdes justo esos 6.',
    experiment:
      'Pon dos altavoces con la misma nota y pasea el micrófono entre los dos: hay sitios donde casi se anulan.',
  },
  'wave.string': {
    what: 'Una cuerda tensa con un vibrador en un extremo. Con ciertas frecuencias, la onda que va y la que vuelve se juntan y se queda quieta en el sitio.',
    steps: [
      'Sube la frecuencia despacio con la rueda, y para donde la cuerda se aparte mucho.',
      'Cuenta los vientres, que son las partes que se mueven. Entre ellos hay nodos, que no se mueven.',
      'Cambia la tensión o el peso en el inspector: las frecuencias buenas cambian.',
    ],
    idea: 'Solo resuena si caben justas una media onda, dos, tres… Esas notas son los armónicos, y son las que da una guitarra.',
    experiment:
      'Busca la de un vientre, cerca de 18,5 Hz. Con cuatro veces más tensión hace falta el doble.',
  },
  'wave.tube': {
    what: 'Un tubo abierto por un lado y con un émbolo en el otro. Cuando la nota que le llega cabe justa dentro, suena mucho más fuerte.',
    steps: [
      'Pon un altavoz sonando junto a su boca, que está a la izquierda.',
      'Mueve el émbolo con la rueda y busca dónde suena más: la pantalla lo mide.',
      'El dibujo de dentro enseña dónde se mueve más el aire.',
    ],
    idea: 'En un tubo tapado cabe un cuarto de onda, o tres cuartos, o cinco. Así suenan una flauta, un órgano o una botella al soplarla.',
    experiment:
      'Con 440 Hz resuena con unos 18 cm de aire y otra vez con 57. La diferencia es media onda: así se mide la velocidad del sonido.',
  },
  'wave.tank': {
    what: 'Olas de verdad en un dedo de agua, vistas desde arriba. Todo lo que hacen ellas lo hacen también el sonido y la luz.',
    steps: [
      'Elige en el inspector qué hay en el agua: una fuente, dos, rendijas, un escalón o un espejo.',
      'Cambia la frecuencia con la rueda: más deprisa, olas más juntas.',
      'Donde dos olas llegan a la vez se refuerzan; donde llegan a contrapié, el agua está quieta.',
    ],
    idea: 'La velocidad la pone el agua, no quien hace las olas: por eso, a más frecuencia, la onda es más corta. v = f · λ.',
    experiment:
      'Pon dos rendijas: detrás salen calles de agua en calma. Con la luz ocurre lo mismo, y así se supo que es una onda.',
  },
};
