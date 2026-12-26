import type { Guides } from './types';

const TURN =
  'Con la herramienta de rotar, tecla R, le das el ángulo. El ajuste va de 15 en 15 grados.';
const AIM = 'El rayo se ve también con la simulación parada: así puedes apuntarlo.';

export const optics: Guides = {
  'optics.laser': {
    what: 'Da un rayo de un solo color que apenas se abre. Los hay en lectores de códigos, en impresoras y en la fibra óptica.',
    steps: [
      'Ponlo en el suelo o en una mesa: el rayo sale por delante, a la altura que elijas.',
      AIM,
      'Con «Longitud de onda» cambias el color: 650 es rojo, 530 verde y 450 azul. Con «Rayos» salen varios en paralelo, para probar lentes.',
      'Con «Potencia» quema: 5 mW es un puntero; con 20 W arden la madera, el cartón, el papel y la espuma. Al construir con todo parado, no.',
      'La distancia cuenta: el haz se abre y calienta menos. Al seleccionarlo se ve el ancho de la mancha y los grados que alcanza lo que toca.',
    ],
    idea: 'La luz va en línea recta hasta que encuentra algo. Lo opaco la para, un espejo la devuelve y un vidrio la dobla.',
    experiment:
      'Apúntalo a un sensor de luz que encienda una bombilla. Pasa por medio: tu cuerpo corta el rayo y se apaga. Así funcionan las alarmas.',
  },
  'optics.thermometer': {
    what: 'Mide la temperatura de lejos, sin tocar. Se usa en cocinas, hornos y fábricas. El punto rojo solo señala: mide los infrarrojos que irradia el objeto.',
    steps: [
      'Apúntalo a lo que quieras medir. A pie, cógelo con E en la mesa de química y mira al objeto.',
      'Marca la media de un círculo, 1 cm por cada 30 cm de distancia. Para medir la mancha de un láser, acércate.',
      'El metal pulido irradia poco y marca de menos: baja «Emisividad» a la suya, 30 el acero y 10 el cobre.',
      'Seleccionado, dibuja la gráfica de todo el experimento, con su máxima y su mínima.',
    ],
    idea: 'Todo lo caliente irradia, y mucho más cuanto más caliente: E = ε · σ · T⁴, con T en kelvin. Midiendo esa radiación se sabe su temperatura.',
    experiment:
      'Pon un vidrio entre él y una placa encendida: el punto rojo lo cruza, pero marca la temperatura del vidrio. Los infrarrojos no lo atraviesan.',
  },
  'optics.lamp': {
    what: 'Un rayo de luz blanca, como la del sol: lleva todos los colores a la vez.',
    steps: [
      AIM,
      'Mientras los colores van juntos, el rayo se ve blanco.',
      'Hazlo pasar por un prisma para separarlos.',
    ],
    idea: 'El blanco no es un color: es la mezcla de todos. Lo demostró Newton con un prisma y un agujero en la persiana.',
    experiment:
      'Pon un prisma delante: el rayo sale doblado unos 60 grados. Pon una tabla blanca en su camino, a tres metros, y verás el arcoíris.',
  },
  'optics.mirror': {
    what: 'Devuelve la luz. Está en los retrovisores, los periscopios y los telescopios.',
    steps: [
      'Ponlo en el camino de un rayo.',
      TURN,
      'Cualquier pieza puede ser un espejo: elige ese material en el inspector.',
    ],
    idea: 'El rayo sale con el mismo ángulo con el que llega. Por eso, al girar el espejo un poco, el rayo gira el doble.',
    experiment:
      'Con el espejo a 45 grados el rayo dobla una esquina. Pon otro igual y tendrás un periscopio.',
  },
  'optics.converging': {
    what: 'Junta los rayos en un punto, el foco. Es una lupa, y también la lente de tu ojo.',
    steps: [
      'Ponla de cara a un láser con varios rayos en paralelo.',
      'La distancia focal es lo que hay de la lente al punto en el que se cruzan.',
      'El material cuenta: el vidrio óptico dobla más la luz, y el foco queda más cerca.',
    ],
    idea: 'La luz va más despacio en el vidrio y se dobla al entrar y al salir. Más gruesa en el centro, dobla cada rayo hacia el eje.',
    experiment:
      'Pon un láser de 1,5 W a 3 m de una lente de 0,8 m de focal, y una tabla 0,8 m detrás: arde. Quita la lente y ya no: la mancha es cuatro veces más ancha.',
  },
  'optics.diverging': {
    what: 'Abre los rayos. Es la de las gafas para la miopía.',
    steps: [
      'Ponla de cara a un láser con varios rayos en paralelo.',
      'Los rayos parecen salir de un punto que está delante de la lente, a su distancia focal.',
    ],
    idea: 'Es más fina en el centro que en el borde, así que dobla cada rayo hacia fuera.',
    experiment:
      'Pon detrás una convergente con la misma distancia focal, pegada: una deshace lo que hace la otra y los rayos siguen casi en paralelo.',
  },
  'optics.prism': {
    what: 'Una barra de vidrio triangular que separa los colores de la luz.',
    steps: [
      'Ponlo en el camino de un foco de luz blanca, tal como sale de la biblioteca.',
      TURN,
      'Con vidrio corriente también funciona, pero los colores salen mucho más juntos.',
    ],
    idea: 'El vidrio dobla un poco más el violeta que el rojo. Las gotas de lluvia hacen lo mismo con el sol: así sale el arcoíris.',
    experiment:
      'Gíralo 60 grados: la luz ya no puede salir por la segunda cara y rebota dentro, como en un espejo. Es la reflexión total.',
  },
};
