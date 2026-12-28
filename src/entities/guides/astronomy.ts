import type { Guides } from './types';

const PLACE = 'Ponlo sobre una mesa de órbitas. Suelto, es solo una bola.';
const SPEED =
  'Con «Velocidad» a 100 da vueltas en círculo. Con menos cae y vuelve, en una elipse; a partir de 142, se escapa.';

export const astronomy: Guides = {
  'astronomy.table': {
    what: 'Un trozo de espacio en maqueta. Los astros que pongas encima se atraen de verdad y se mueven solos, como los del cielo.',
    steps: [
      'Pon una estrella en el centro y un planeta más afuera. Después, «Poner en marcha», o E a pie.',
      'La escala es «Del centro al borde»: 300 millones de km son dos veces la distancia de la Tierra al Sol.',
      'Los días que corren son «En un segundo pasan». En marcha, «Ritmo del tiempo» los acelera, o los detiene a 0.',
      'Con «Poner un sistema» aparecen los planetas de verdad. Los astros se dibujan ampliados: a escala real apenas se verían.',
    ],
    idea: 'Dos masas se atraen con F = G · M · m / d². Al doble de distancia, la cuarta parte. Con eso y nada más salen todas las órbitas.',
    experiment:
      'Pon la Tierra a 149,6 millones de km de una estrella de 1 sol: tarda 365 días en dar una vuelta. Es la duración del año.',
  },
  'astronomy.star': {
    what: 'Una bola de gas que brilla con luz propia, como el Sol. Tiene casi toda la masa de su sistema, así que los demás giran a su alrededor.',
    steps: [
      'Ponla en el centro de una mesa de órbitas.',
      'Con «Masa» cambia también su color: las pequeñas son rojas; como el Sol, amarillas; las grandes, azules.',
      'Con dos estrellas juntas, las dos giran alrededor del punto que queda entre ellas.',
    ],
    idea: 'Cuanta más masa, más deprisa hay que ir para no caer: v = √(G · M / d). Por eso el año es más corto alrededor de una estrella grande.',
    experiment:
      'Con un planeta en órbita, cambia la masa de 1 a 4 soles: el año pasa a durar la mitad.',
  },
  'astronomy.planet': {
    what: 'Un mundo que gira alrededor de una estrella y no brilla: solo se ve la mitad a la que le da su luz.',
    steps: [
      PLACE,
      SPEED,
      'Al seleccionarlo se ven su distancia, su velocidad y lo que dura su año. En marcha, «Ver desde aquí» enseña su cielo en el planetario.',
      'Con «Inclinación de la órbita» sale del plano de los demás. A 180 gira al revés.',
    ],
    idea: 'No cae porque va de lado muy deprisa: cae siempre, pero la estrella ya no está debajo. Cuanto más lejos, más despacio va.',
    experiment:
      'Pon su velocidad a 0: cae en línea recta y se estrella. Si está donde la Tierra, tarda 65 días en llegar al Sol.',
  },
  'astronomy.comet': {
    what: 'Una bola de hielo y polvo de unos km. Al acercarse a la estrella se calienta, suelta gas y se le ve una cola que mide millones de km.',
    steps: [
      PLACE,
      'Déjalo lejos de la estrella y con poca velocidad: cae hacia ella, la rodea y vuelve a alejarse.',
      'La cola apunta siempre al lado contrario de la estrella, también cuando se aleja: la empuja su luz y su viento.',
    ],
    idea: 'Una línea del astro a la estrella barre siempre la misma área en el mismo tiempo: segunda ley de Kepler. Por eso corre tanto cerca y tan poco lejos.',
    experiment:
      'Con la velocidad a 35, pasa por el punto más cercano unas 15 veces más deprisa que por el más lejano.',
  },
  'astronomy.globe': {
    what: 'El cielo visto desde fuera, como si las estrellas estuvieran pegadas a una bola con nosotros en el centro. Así se ha enseñado desde hace dos mil años.',
    steps: [
      'El aro ancho es el horizonte: lo que queda por encima se ve; lo de debajo, no. La marca naranja es el norte.',
      'Gira la «Hora solar» con la rueda, a pie, o en el inspector: el cielo da una vuelta al día alrededor de su eje.',
      'La línea roja es el ecuador. La amarilla, la eclíptica: por ella va el Sol, un poco cada día. Cambia «Día del año» y míralo.',
      'Con «Latitud» se inclina el eje. A 90, el polo norte, las estrellas ni salen ni se ponen.',
    ],
    idea: 'Las dos líneas se cruzan a 23,4 grados, lo que está inclinado el eje de la Tierra. Por eso el Sol sube más en verano: de ahí salen las estaciones.',
    experiment:
      'Con la latitud a 40 y la hora a las 12, compara el día 172 con el 355: el Sol pasa de 73 grados de altura a solo 27.',
  },
  'astronomy.moon': {
    what: 'Un astro pequeño que gira alrededor de un planeta, y con él alrededor de la estrella.',
    steps: [
      'Pon una mesa a escala más pequeña: con «Del centro al borde» a 0,6 millones de km caben la Tierra y la Luna.',
      'Deja un planeta en el centro y la luna cerca: gira alrededor de lo que más manda donde está.',
      'En una mesa grande quedaría dentro de su planeta. Ponla a su lado y escribe «A su planeta»: se dibuja apartada, pero gira como a esa distancia.',
      'Sin estrella en la mesa, la luz viene de la derecha: al seleccionar la luna se leen su fase y los eclipses que lleva.',
    ],
    idea: 'Cerca de un planeta puede más su gravedad que la de la estrella. Ese alcance es su esfera de Hill: el de la Tierra, 1,5 millones de km.',
    experiment:
      'Pon la Luna a 0,384 millones de km de un planeta como la Tierra: da una vuelta en 27 días, casi un mes.',
  },
};
