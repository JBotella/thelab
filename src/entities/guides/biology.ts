import type { Guides } from './types';

export const biology: Guides = {
  'biology.microscope': {
    what: 'Enseña lo que es demasiado pequeño para el ojo. Lo que se ve por él sale en su pantalla redonda.',
    steps: [
      'Elige la preparación en el inspector.',
      'Cambia de objetivo con la rueda: 40, 100, 400 y 1000 aumentos.',
      'Compara con la regla de abajo, que dice cuánto mide de verdad lo que ves.',
    ],
    idea: 'Todos los seres vivos están hechos de células. Las de una cebolla miden un cuarto de milímetro; las bacterias, cien veces menos.',
    experiment:
      'Pon agua de charca con 100 aumentos: los paramecios nadan con miles de pelitos. Con 1000 solo cabe un trozo de uno.',
  },
  'biology.dish': {
    what: 'Un plato con comida para bacterias dentro de una estufa. Empieza con cien, que no se ven.',
    steps: [
      'Ponla en marcha y acelera con la rueda.',
      'Su gráfica cuenta los ceros del número de bacterias: 6 es un millón.',
      'Cambia la temperatura, o ponle una pastilla de antibiótico.',
    ],
    idea: 'Cada bacteria se parte en dos cada 20 minutos. Dos, cuatro, ocho… En siete horas, de una salen más de un millón.',
    experiment:
      'Pon una a 37 °C y otra a 4 °C, como en una nevera: por eso la comida se guarda en frío. Con 60 mueren: por eso se cocina.',
  },
  'biology.plant': {
    what: 'Una semilla en su maceta. Tú decides cuánta luz y cuánta agua tiene.',
    steps: [
      'Elige la semilla, las horas de luz y el riego, y ponla en marcha.',
      'Tarda semanas: acelera con la rueda, hasta diez días por segundo.',
      'Haz que la luz venga de un lado y mira hacia dónde crece.',
    ],
    idea: 'Una planta no come tierra: fabrica su comida con luz, agua y el CO₂ del aire. Casi todo lo que pesa un árbol ha salido del aire.',
    experiment:
      'Deja una sin luz: los primeros días crece más que las otras, pálida y fina, buscando la salida. Luego se le acaba la semilla y muere.',
  },
  'biology.waterweed': {
    what: 'Una planta de acuario con una lámpara. Al hacer la fotosíntesis suelta oxígeno, y se ve: son las burbujas.',
    steps: [
      'Enciende la lámpara con la rueda y espera unos segundos.',
      'Su pantalla cuenta las burbujas por minuto.',
      'Apunta la luz y las burbujas en el cuaderno, con la tecla J, y mira qué curva sale.',
    ],
    idea: 'Con más luz va más deprisa, pero solo hasta cierto punto: luego lo que falta es CO₂ o calor. Siempre manda lo que más escasea.',
    experiment:
      'Quita el CO₂ del agua en el inspector: por mucha luz que le des, no salen burbujas.',
  },
};
