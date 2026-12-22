import type { Guides } from './types';

const PLACE = 'Arrástralo desde la biblioteca hasta donde lo quieras. R lo gira antes de soltarlo.';
const WELD =
  'Para que no se separe de otra pieza, únelas con la herramienta Unir (tecla U) y «Soldadura».';

export const construction: Guides = {
  'primitive.box': {
    what: 'Un bloque macizo. Sirve de ladrillo, de mesa, de contrapeso o de carga para poner a prueba una máquina.',
    steps: [
      PLACE,
      'Cambia sus medidas en el inspector o con Escalar (tecla T), y elige el material: de él dependen el peso y el agarre.',
      'Pulsa P para iniciar la simulación y ver cómo cae y se apoya.',
    ],
    idea: 'La masa es densidad por volumen: m = ρ · V. Si doblas todas las medidas, el volumen se multiplica por 8.',
    experiment:
      'Haz dos cubos iguales, uno de madera y otro de acero. Mira su masa en el inspector y suéltalos a la vez desde la misma altura: llegan juntos, porque la gravedad acelera igual a todo.',
  },
  'primitive.sphere': {
    what: 'Una bola. Solo toca el suelo en un punto, así que rueda con muy poco esfuerzo.',
    steps: [
      PLACE,
      'Déjala en lo alto de una rampa o en el aire y pulsa P.',
      'Cambia el material para que bote más o menos.',
    ],
    idea: 'Al rodar, la energía de la altura se reparte entre avanzar y girar. Al botar, cada material devuelve solo una parte de la velocidad.',
    experiment:
      'Deja caer desde la misma altura una esfera de caucho y otra de hormigón. El caucho rebota mucho más.',
  },
  'primitive.cylinder': {
    what: 'Un disco o una columna, según sus medidas. De pie sostiene peso; tumbado, rueda.',
    steps: [
      PLACE,
      'Para tumbarlo, usa Rotar (R con la pieza ya puesta).',
      'Con una bisagra en el centro se convierte en un rodillo.',
    ],
    idea: 'Para deslizar algo hay que vencer todo su rozamiento; para que ruede, casi nada. Por eso se inventó la rueda.',
    experiment:
      'Deja sobre una rampa fija un cilindro tumbado de lado y un cubo del mismo material. El cilindro baja rodando y el cubo se queda donde está.',
  },
  'primitive.cone': {
    what: 'Una punta con la base ancha. Sirve de remate, de tope o para estudiar el equilibrio.',
    steps: [PLACE, 'Gíralo con Rotar para apoyarlo de lado o sobre la punta.'],
    idea: 'Algo se mantiene en pie mientras la vertical de su centro de gravedad cae dentro de su base. El del cono está muy abajo, a un cuarto de su altura.',
    experiment:
      'Pon un cono de pie y otro sobre su punta, algo inclinado, y pulsa P. El primero no se mueve; el segundo se tumba enseguida.',
  },
  'primitive.plate': {
    what: 'Una tabla fina y ancha: suelo, pared, estante o plataforma.',
    steps: [
      PLACE,
      'Ajusta el grosor en el inspector.',
      'Con una bisagra en el centro sirve de balancín; con una en un borde, de puerta.',
    ],
    idea: 'En una palanca cuenta tanto el peso como la distancia al apoyo. Hay equilibrio cuando F₁ · d₁ = F₂ · d₂.',
    experiment:
      'Haz un balancín: une el centro de la plancha a un soporte fijo con una bisagra. Pon un peso en un lado y la mitad de ese peso, al doble de distancia, en el otro.',
  },
  'primitive.ramp': {
    what: 'Un plano inclinado. Permite subir cargas con menos fuerza, a cambio de recorrer más camino.',
    steps: [
      PLACE,
      'Marca «Fija» en el inspector para que no resbale ella.',
      'Cambia el alto o el fondo para variar la pendiente.',
    ],
    idea: 'Algo resbala cuando la pendiente supera su rozamiento: tan(ángulo) > μ. Da igual lo que pese.',
    experiment:
      'Pon en la rampa un cubo de caucho y otro de plástico, y ve aumentando el alto. El plástico resbala primero, porque se agarra menos.',
  },
  'primitive.bar': {
    what: 'Una varilla larga: poste, palanca, pata o brazo de una máquina.',
    steps: [
      PLACE,
      WELD,
      'Si buscas algo que gire llevando ruedas o engranajes, usa mejor un «Eje», en Mecánica.',
    ],
    idea: 'Con una barra larga se mueve más carga con la misma fuerza, porque el par es fuerza por distancia: M = F · d.',
    experiment:
      'Cuelga una barra de un punto fijo con una bisagra en un extremo, inclínala y pulsa P: es un péndulo. Uno más largo oscila más despacio.',
  },
  'primitive.tube': {
    what: 'Un cilindro hueco. Pesa poco para lo que resiste, y por dentro pueden pasar otras piezas. No conduce agua: para eso están las tuberías de Fluidos.',
    steps: [PLACE, 'El grosor de la pared se cambia en el inspector.', WELD],
    idea: 'Al doblar una pieza, casi todo el esfuerzo lo hace el material de fuera. Quitar el del centro ahorra mucho peso y resta poca resistencia.',
    experiment:
      'Compara en el inspector la masa de un tubo y la de un cilindro macizo con el mismo radio, alto y material: el tubo pesa menos de la cuarta parte.',
  },
  'custom.profile': {
    what: 'Una pieza con la forma que tú dibujes: trazas su contorno, le haces agujeros y le das un grosor.',
    steps: [
      'Elígela y pulsa en la hoja para poner cada esquina. Pulsa la primera para cerrar el contorno. Con «Curvar» se arquean los lados.',
      'Taládrala con «Agujero». Si marcas uno «Es para un eje», la pieza se monta por ahí en ejes y motores, como una rueda: así se hacen levas, manivelas y bielas.',
      'Sale tumbada: gírala 90° para ponerla de pie. «Cambiar el dibujo», en el inspector, la abre otra vez.',
    ],
    idea: 'Algo de pie aguanta mientras su centro de gravedad quede encima de su base. Si se sale por un lado, vuelca hacia ese lado.',
    experiment:
      'Dibuja una L al revés, con el brazo largo arriba y un pie corto, y ponla de pie: vuelca. Alarga el pie hasta que asome tanto como el brazo y ya no se cae.',
  },
  'custom.turned': {
    what: 'Una pieza redonda hecha en el torno: dibujas media silueta y da una vuelta entera alrededor de su eje.',
    steps: [
      'Elígela y dibuja a la derecha del eje, o empieza con una rueda, una polea, una copa o una peonza.',
      'Si la silueta toca el eje, sale maciza; si no, queda un hueco en el centro.',
      'En el inspector, «Montaje» decide si se queda suelta o se monta en ejes y motores.',
    ],
    idea: 'Cuesta más hacer girar lo que tiene el peso lejos del eje. A eso se le llama momento de inercia, y crece con el cuadrado de la distancia.',
    experiment:
      'Tornea un disco macizo y un aro del mismo radio, y suéltalos de canto a la vez en lo alto de una rampa: llega antes el disco.',
  },
  'structure.beam': {
    what: 'Un perfil de acero en forma de H, como los de los edificios y los puentes.',
    steps: [PLACE, 'Apóyala en dos soportes y marca «Fija» si va a sostener lo demás.', WELD],
    idea: 'Cuando una viga se dobla, trabajan sobre todo sus caras de arriba y de abajo. Por eso la H pone ahí el material.',
    experiment:
      'Compara su masa con la de un bloque de acero de 3 × 0,3 × 0,3 m: pesa menos de un tercio y ocupa el mismo hueco.',
  },
  'structure.bracket': {
    what: 'Una pieza en L para unir en ángulo recto: un estante a la pared, o una viga a un poste.',
    steps: [
      PLACE,
      'Suelda una cara a la pared o al poste y la otra a lo que tenga que sostener.',
      'Cambia el alto y el fondo para ajustar cada lado.',
    ],
    idea: 'Lo que cuelga lejos de la pared hace palanca sobre la unión. La escuadra reparte ese par en una superficie mayor.',
    experiment:
      'Suelda una escuadra a un poste fijo, pon un peso encima y pulsa P: aguanta. Quita después la soldadura en el inspector y repítelo: se cae.',
  },
  'structure.frame': {
    what: 'Un marco cerrado: puerta, ventana, portería o el bastidor de una máquina.',
    steps: [PLACE, 'Cambia el ancho, el alto y el grosor en el inspector.', WELD],
    idea: 'Un marco es ligero porque solo tiene material en los bordes, que es por donde viajan los esfuerzos hasta el suelo.',
    experiment:
      'Cuelga una plancha del lado de arriba con una bisagra, déjala inclinada y pulsa P: se balancea como una puerta de vaivén, cada vez menos.',
  },
};
