import type { Guides } from './types';

const NOTE =
  'Abre el cuaderno con la tecla K, elige este instrumento en una columna y apunta cada medida con J.';

export const measure: Guides = {
  'measure.scale': {
    what: 'Pesa lo que le pones encima. Las hay de cocina, de farmacia y para camiones: todas miden cuánto las aprietan.',
    steps: [
      'Déjala en una mesa o en el suelo y pon cosas en su plato.',
      'Mantén pulsada la tara para que lo que hay encima cuente como cero, por ejemplo un vaso vacío.',
      'Con «Alcance» y «Precisión» eliges si es para gramos o para toneladas.',
      NOTE,
    ],
    idea: 'No mide masa, sino fuerza: el peso, P = m · g. Divide entre 9,81 y dice los kilos que lo harían en la Tierra.',
    experiment:
      'Pon una caja, pulsa «Iniciar» y elige la gravedad de la Luna: la balanza marca seis veces menos, aunque la caja es la misma.',
  },
  'measure.dynamometer': {
    what: 'Mide con cuánta fuerza tira una cuerda. Dentro lleva un muelle que se estira más cuanto más se tira.',
    steps: [
      'Fíjalo en alto y átale una cuerda por debajo, con el peso en el otro extremo.',
      'Marca los newtons de la cuerda que más tira de él. También vale entre un motor y su carga.',
      NOTE,
    ],
    idea: 'La fuerza se mide en newtons. Un kilo, en la Tierra, tira con 9,81 N: casi lo mismo que una botella de un litro de agua.',
    experiment:
      'Cuelga una pieza de aluminio y métela en un vaso con agua: marca menos. Lo que falta es lo que pesa el agua que aparta.',
  },
  'measure.photogate': {
    what: 'Un rayo entre dos brazos y un cronómetro que se dispara cuando algo lo corta. Se usa en las carreras y en los laboratorios de física.',
    steps: [
      'Ponla de forma que lo que quieras medir pase entre los brazos.',
      'En «Ancho de lo que pasa» escribe lo que mide el objeto en el sentido en que se mueve: con eso calcula la velocidad.',
      'Con «En grande» eliges qué se ve primero: el tiempo de paso, la velocidad, el periodo o el tiempo desde la otra barrera.',
      NOTE,
    ],
    idea: 'La velocidad es lo que se recorre partido por lo que se tarda: v = d / t. Midiendo el tiempo con luz no se frena lo que pasa.',
    experiment:
      'Pon dos barreras tumbadas, una encima de otra, y deja caer una caja por las dos. Lo que gana de velocidad, partido por el tiempo entre ellas, da 9,8 m/s².',
  },
  'measure.multimeter': {
    what: 'Mide la tensión, la corriente o la resistencia. Es la herramienta que nunca falta a un electricista.',
    steps: [
      'Para la tensión, une cada borne a un lado de la pieza que mides, sin cortar el circuito.',
      'Para la corriente, corta el circuito y ponlo en medio: tiene que pasar por él. Aguanta 10 A; para más, usa el vatímetro de pinza.',
      'Para la resistencia, une sus bornes a la pieza suelta, sin ninguna pila en el circuito.',
      NOTE,
    ],
    idea: 'Medir no debe cambiar lo que se mide. Midiendo tensión casi no deja pasar corriente; midiendo corriente casi no la frena.',
    experiment:
      'Ponlo a medir corriente y une sus bornes a los de una batería: sin nada que la frene, pasan más de 10 A y se quema.',
  },
  'measure.clamp': {
    what: 'Mide la potencia que pasa por un cable, sin cortarlo: solo lo abraza. No se quema por mucha corriente que lleve.',
    steps: [
      'Ponlo a menos de 1,5 m de donde sale un cable. La pinza se engancha sola al borne con cable más cercano.',
      'Junto a un aerogenerador o una placa, dice lo que entregan; junto a una bombilla, lo que gasta.',
      'Da los vatios, los amperios, los voltios y la energía que ha pasado, en Wh. El botón pone ese contador a cero.',
      NOTE,
    ],
    idea: 'La corriente crea un campo magnético alrededor del cable. La pinza mide ese campo, así que nada pasa por ella. La energía es la potencia por el tiempo: 100 W en una hora son 100 Wh.',
    experiment:
      'Une una batería de 12 V a una bombilla de 200 W y ponlo al lado: marca unos 16 A. A un multímetro lo quemaría.',
  },
  'measure.anemometer': {
    what: 'Mide el viento: sus cazoletas giran más deprisa cuanto más sopla, y su veleta señala de dónde viene.',
    steps: [
      'Ponlo en el patio. Dentro solo hay viento delante de la persiana abierta.',
      'En «Clima y luces», sube el «Viento» y luego «Cambios del viento» para que venga a rachas y gire.',
      'La pantalla da lo que sopla ahora, la media y la mayor racha del último minuto. «Viene de» son grados: 0 es el norte, y 180, el sur.',
      NOTE,
    ],
    idea: 'La potencia del viento va con el cubo de su velocidad: con el doble sopla ocho veces más fuerte. Por eso una racha corta cuenta tanto, y la media sola no basta para saber lo que dará un aerogenerador.',
    experiment:
      'Ponlo junto a un aerogenerador con una bombilla de 200 W, con el viento a 4 m/s y los cambios al 100 %. En las rachas luce bien, y en los ratos flojos se apaga.',
  },
  'measure.manometer': {
    what: 'Mide la presión en la punta de su varilla. Con uno así se sabe a qué profundidad está un buzo o cuánta agua hay en un depósito.',
    steps: [
      'Ponlo junto a un recipiente con agua, con la punta dentro.',
      'La «Presión» es lo que aprieta el agua. «Con el aire» suma el peso de toda la atmósfera.',
      'Súbelo o bájalo para medir a otra profundidad.',
      NOTE,
    ],
    idea: 'El agua de arriba pesa sobre la de abajo: P = ρ · g · h. Solo cuenta la profundidad, no lo ancho que sea el recipiente.',
    experiment:
      'Mide a la misma profundidad en un vaso ancho y en otro estrecho: marca lo mismo. Con 10 cm de agua, casi 1 kPa.',
  },
  'measure.rangefinder': {
    what: 'Mide con un láser lo lejos que está lo que tiene delante. Lo usan albañiles y topógrafos, y los coches que aparcan solos llevan algo parecido.',
    steps: [
      'Apúntalo: el punto rojo dice lo que está midiendo.',
      'También dice a qué velocidad se aleja. En negativo, se acerca.',
      NOTE,
    ],
    idea: 'La luz va y vuelve a 300 000 km/s: a 3 m tarda 20 milmillonésimas de segundo. Con ese tiempo se calcula la distancia.',
    experiment:
      'Ponlo en alto mirando hacia abajo, deja caer una caja desde él y apunta sola la distancia cada 0,1 s: sale una curva con el tiempo al cuadrado.',
  },
};
