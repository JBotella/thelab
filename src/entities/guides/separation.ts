import type { Guides } from './types';

export const separation: Guides = {
  'separation.electrolysis': {
    what: 'La corriente rompe el agua en los dos gases de los que está hecha. Cada uno sube por su tubo.',
    steps: [
      'Une sus bornes a una fuente o a una batería: el rojo al positivo.',
      'Sube la tensión por encima de 1,8 V: antes no pasa nada.',
      'Con la rueda lo aceleras hasta 20 veces. La pantalla siempre dice a qué ritmo va.',
    ],
    idea: 'El agua es H₂O: por eso sale el doble de hidrógeno que de oxígeno. Y la cantidad depende solo de la carga que pasa: es la ley de Faraday.',
    experiment:
      'Elige sulfato de cobre: el cobre pasa de una placa a la otra. Así se bañan de metal las joyas y se purifica el cobre de los cables.',
  },
  'separation.cell': {
    what: 'Dos metales distintos metidos en algo que conduce. Eso es una pila, y así era la primera, la de Volta, en 1800.',
    steps: [
      'Elige las dos placas y lo que hay entre ellas en el inspector.',
      'Une sus bornes a un multímetro para ver los voltios, o a un LED.',
      'Pon varias en fila, el más de una con el menos de la siguiente, y se suman.',
    ],
    idea: 'Cada metal suelta electrones con distintas ganas. El que más, se gasta y es el polo negativo. La diferencia entre los dos son los voltios.',
    experiment:
      'Pon magnesio y plata: 3,17 V, la pareja que más da. Luego pon dos placas iguales: nada.',
  },
  'separation.still': {
    what: 'Separa dos líquidos porque hierven a distinta temperatura. El vapor sube, se enfría en el tubo y cae en el otro vaso.',
    steps: [
      'Ponlo en marcha y espera a que hierva. Con la rueda lo aceleras.',
      'Mira la gráfica: la temperatura sube mientras el alcohol se va acabando.',
      'Cambia en el inspector cuánta mezcla hay y cuánto alcohol lleva.',
    ],
    idea: 'El alcohol hierve a 78 °C y el agua a 100. La mezcla hierve entre medias, y su vapor lleva mucho más alcohol que el líquido.',
    experiment:
      'Destila vino del 12 %: lo primero que cae pasa del 50 %. Pon eso en otro destilador y sube más, pero nunca por encima del 96 %.',
  },
  'separation.crystals': {
    what: 'Agua muy caliente con todo lo que admite disuelto. Al enfriarse no puede con tanto, y lo que sobra se ordena en cristales.',
    steps: [
      'Elige qué hay disuelto y cómo se enfría, y ponlo en marcha.',
      'De verdad tarda horas o días: acelera con la rueda.',
      'Compara enfriarlo despacio con enfriarlo deprisa, en dos vasos iguales.',
    ],
    idea: 'Las partículas se colocan siempre en el mismo orden, y por eso cada sustancia tiene su forma: la sal, cubos, y el alumbre, dos pirámides unidas.',
    experiment:
      'Enfría sal común: apenas salen cristales, porque en agua fría se disuelve casi igual. Elige que se evapore y ya verás, como en una salina.',
  },
  'separation.paper': {
    what: 'Una tira de papel con una raya de rotulador y el pie en agua. Al subir, el agua arrastra cada color a su paso y los separa.',
    steps: [
      'Elige la tinta y ponlo en marcha.',
      'Tarda un cuarto de hora: acelera con la rueda.',
      'Compara el negro con el verde: comparten colores, y llegan a la misma altura.',
    ],
    idea: 'Cada colorante se agarra al papel más o menos. El que menos se agarra llega más arriba, siempre a la misma parte del camino.',
    experiment:
      'Prueba el rotulador permanente: no se mueve. Su tinta no se disuelve en agua, y por eso no se borra al mojarla.',
  },
};
