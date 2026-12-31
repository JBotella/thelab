import type { Guides } from './types';

export const ballistics: Guides = {
  'ballistics.gun': {
    what: 'Un cañón fijo a su banco. Dispara siempre igual, y así lo único que cambia es lo que tú cambies.',
    steps: [
      'Ponle delante un cronógrafo y una placa, a la misma altura que su tubo.',
      'A pie, míralo y pulsa E: la bala se ve a cámara lenta. Con R cambia la munición: hay 22, de un balín a la .50.',
      'En su inspector parte de una y cambia lo que quieras: peso, calibre, pólvora, material, punta y largo del cañón. La velocidad sale de ahí.',
      'Dispara también a cualquier otra pieza: la agujerea, la empuja o la rompe, según su material y su grosor.',
    ],
    idea: 'La energía de una bala es ½ · m · v². Con el doble de peso lleva el doble; con el doble de velocidad, cuatro veces más.',
    experiment:
      'Dispara a 10 mm de acero la lenta y pesada y la rápida y ligera. Pesa la mitad, y entra mucho más.',
  },
  'ballistics.target': {
    what: 'Una placa del material y del grosor que quieras, para ver qué la atraviesa. Recuerda los agujeros.',
    steps: [
      'A pie, mírala y pulsa R para cambiar de material. El grosor está en el inspector.',
      'Dispara y lee cuánto ha entrado y cuánta energía se ha quedado.',
      'Al cambiar el grosor o el material se pone una placa nueva.',
    ],
    idea: 'Parar una bala es quedarse con toda su energía. Lo duro la aplasta, los tejidos la agarran con muchos hilos, y lo blando la frena poco a poco.',
    experiment:
      'Busca cuántos milímetros de acero y de madera paran la misma bala. Compara lo que pesan por metro cuadrado.',
  },
  'ballistics.chronograph': {
    what: 'Dos barreras de luz. Mide el tiempo que tarda una bala entre las dos, y de ahí saca su velocidad.',
    steps: [
      'Ponlo delante del cañón, para que la bala pase por el medio.',
      'Pon otro detrás de una placa.',
      'Resta las dos velocidades: es lo que ha perdido al atravesarla.',
    ],
    idea: 'Una bala recorre los 29 cm que hay entre las barreras en menos de una milésima de segundo. Ningún reloj de mano llega a tanto.',
    experiment:
      'Mide la rápida y ligera antes y después de 5 mm de aluminio. Lo que falta de ½ · m · v² está en la placa.',
  },
  'ballistics.pendulum': {
    what: 'Un bloque colgado. La bala se queda dentro y los dos suben juntos. Así se midió la primera velocidad de una bala, en 1742.',
    steps: [
      'Ponlo delante del cañón y dispara.',
      'Lee cuánto ha subido el bloque.',
      'Calcula: la velocidad de los dos juntos es la raíz de 2 · g · altura, y la de la bala, esa por el peso total entre el suyo.',
    ],
    idea: 'En el choque se pierde casi toda la energía, en calor y en romper el bloque. Lo que no cambia es la masa por la velocidad.',
    experiment:
      'Con la lenta y pesada y un bloque de 2 kg sube unos 10 cm. Calcula con eso su velocidad: salen 360 m/s, sin ningún cronómetro.',
  },
  'ballistics.fireTest': {
    what: 'Un horno que calienta una placa por un lado, con la misma curva con la que se ensayan las puertas cortafuegos.',
    steps: [
      'A pie, míralo: con R eliges la placa, y con E lo enciendes y lo apagas.',
      'Acelera con la rueda: un ensayo de verdad dura una hora o más.',
      'Su gráfica es la temperatura de la cara de atrás. Con 140 °C más que al empezar, ha fallado.',
    ],
    idea: 'Aguantar el fuego no es solo no arder. El acero no arde, pero deja pasar el calor, y lo que hay detrás acaba ardiendo.',
    experiment:
      'Compara 5 mm de acero con 12,5 de yeso. El yeso tiene agua dentro, y mientras se evapora no pasa de 100 °C.',
  },
  'ballistics.charge': {
    what: 'Una carga de la que solo se elige la energía, contada en gramos de TNT. Va dentro de la cámara ignífuga.',
    steps: [
      'Pon sensores a distintas distancias.',
      'A pie, mírala y pulsa E: empuja lo que haya alrededor, y rompe los cristales. Los suelos y las paredes paran la onda.',
      'Compara lo que marca cada sensor.',
    ],
    idea: 'Una explosión es mucha energía en muy poco tiempo: el aire no puede apartarse y se forma una onda de presión.',
    experiment:
      'Con 5 g, el sensor a 40 cm marca muchísimo más que el de 1,6 m. Alejarse es la mejor protección.',
  },
  'ballistics.dummy': {
    what: 'Un cuerpo de gel balístico a tamaño real, de 1,75 m y 66 kg. Frena, se rompe y pesa como el de una persona.',
    steps: [
      'Dispárale: el gel deja ver el canal de cada bala, y la que no sale se queda dentro.',
      'Prueba con una carga, un soplete o un bidón: pierde trozos, se funde, gotea y arde. Con un extintor se apaga.',
      'Para un choque, ponlo sentado, con R o en el inspector, y colócalo sobre un coche, un avión o la vagoneta: va soldado.',
      'Aguanta tieso hasta que algo lo golpea o pierde el equilibrio: entonces dobla cuello, cintura, brazos y piernas. Anclado, no se dobla.',
      'Sentado, elige en el inspector su cinturón, y ponle casco o airbag. Con el de tres puntos, también se sujeta el pecho.',
      'También vuela: la catapulta, al final del camino de las vías, lo lanza y mide lo lejos y lo alto que llega.',
      'En su inspector tienes los g que nota, el peor golpe y lo que queda de él. También puedes cambiarle el material.',
    ],
    idea: 'Lo que hace daño no es ir deprisa, sino cambiar de velocidad en muy poco tiempo. Eso son los g.',
    experiment:
      'Dispara al pecho la 9 mm y la de punta hueca. La primera lo atraviesa; la otra se abre, se queda dentro y suelta ahí toda su energía.',
  },
  'ballistics.pressureGauge': {
    what: 'Mide el pico de presión de una explosión: lo que el aire aprieta de más, durante unas milésimas.',
    steps: [
      'Colócalo a una distancia que sepas de la carga.',
      'Detona y lee el pico.',
      'Su pantalla también dice qué haría esa presión.',
    ],
    idea: 'Con 2 kPa se rompen ventanas grandes; con 7, un cristal pequeño, y con 35 revientan los oídos. La presión normal del aire son 101 kPa.',
    experiment:
      'Multiplica por ocho la carga y pon el sensor al doble de distancia: marca lo mismo. Es la ley de la raíz cúbica.',
  },
};
