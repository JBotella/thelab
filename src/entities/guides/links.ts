import type { Guides } from './types';

/** Fichas de las uniones entre piezas. */
export const links: Guides = {
  'link.weld': {
    what: 'Une dos piezas para siempre, como si fueran una sola. Es lo que hace un soldador con el acero.',
    steps: [
      'Elígela y pulsa primero una pieza y después la otra.',
      'Si la segunda es el suelo o una pared, la pieza queda fija en su sitio.',
      'Para deshacerla, selecciona una de las dos y quítala en el inspector.',
    ],
    idea: 'Dos piezas soldadas comparten centro de gravedad: se caen o aguantan juntas.',
    experiment:
      'Pon una barra tumbada sobre un poste, con casi todo el peso a un lado: se cae. Suéldala a un poste fijo y aguantará.',
  },
  'link.hinge': {
    what: 'Deja girar una pieza alrededor de un eje, como una puerta en su marco.',
    steps: [
      'Elígela y pulsa la pieza que va a girar: el eje sale de la cara que pulses.',
      'Pulsa después la pieza, la pared o el suelo que la sujeta.',
      'Las ruedas, los ejes y los engranajes la llevan ya puesta al colocarlos.',
    ],
    idea: 'Una bisagra quita todos los movimientos menos uno: el giro. Cuanto más lejos de ella empujas, menos fuerza hace falta.',
    experiment:
      'Cuelga una barra por un extremo y ponla en marcha desde un lado: oscila como un péndulo. Una más larga va más despacio.',
  },
  'link.slider': {
    what: 'Deja que una pieza se deslice en línea recta, como un cajón o un ascensor.',
    steps: [
      'Elígela y pulsa la cara de la pieza hacia la que se moverá.',
      'Pulsa después la pieza, la pared o el suelo que la sujeta.',
      'Cambia el recorrido en el inspector.',
    ],
    idea: 'Quita el giro y deja solo un movimiento recto. Al llegar al final de su recorrido, se para.',
    experiment:
      'Une un cubo a una pared con una corredera hacia arriba y suéltalo en alto: baja recto y se detiene al acabar el recorrido.',
  },
  'link.ball': {
    what: 'Deja girar una pieza en cualquier dirección alrededor de un punto, como el hombro o la cadera.',
    steps: [
      'Elígela y pulsa el punto de la pieza que va a girar.',
      'Pulsa después la pieza, la pared o el suelo que la sujeta.',
    ],
    idea: 'Sujeta un punto y deja libres los tres giros. Una bisagra solo deja uno.',
    experiment:
      'Cuelga tres barras, una de otra, con rótulas. Al ponerlas en marcha desde un lado, se mueven como una cadena.',
  },
  'link.spring': {
    what: 'Tira de dos piezas, o las empuja, para volver a su largo. Está en los coches, los bolígrafos y las balanzas.',
    steps: [
      'Elígelo y pulsa los dos puntos que une.',
      'Cambia la rigidez y la amortiguación en el inspector.',
    ],
    idea: 'La fuerza es proporcional a lo que se estira: F = k · x, la ley de Hooke. La amortiguación es lo que hace que deje de oscilar.',
    experiment:
      'Cuelga un peso de un muelle y míralo oscilar. Con el doble de rigidez se estira la mitad y oscila más deprisa.',
  },
  'link.belt': {
    what: 'Una goma cerrada que lleva el giro de una polea a otra que está lejos. La hay en lavadoras, coches y cintas de correr.',
    steps: [
      'Coloca dos poleas, cada una en un eje, un motor o el suelo.',
      'Elige la correa y pulsa las dos. O selecciona una, pulsa C y pulsa la otra.',
      'Si no están a la misma altura, una se desliza por su eje hasta quedar a nivel.',
    ],
    idea: 'La correa corre igual en las dos: n₁ · r₁ = n₂ · r₂. Las dos giran en el mismo sentido, y la pequeña va más deprisa.',
    experiment:
      'Une una polea de 0,4 m de radio en un motor con otra de 0,2 m. La pequeña da dos vueltas por cada una de la grande.',
  },
  'link.rope': {
    what: 'Una cuerda o un cable de acero para colgar y levantar cargas. Es lo que usan las grúas, los ascensores y los pozos.',
    steps: [
      'Elígela y pulsa donde se ata, o un tambor para que se enrolle en él.',
      'Pulsa las poleas por las que pasa, una tras otra.',
      'Acaba en la carga, en un gancho o en el techo. Esc cancela.',
    ],
    idea: 'La tensión es la misma en toda la cuerda. Si la carga cuelga de n tramos, cada uno aguanta 1/n de su peso: así funciona un polipasto.',
    experiment:
      'Cuelga una polea con un peso de 100 kg de dos tramos de cuerda. Cada uno tira con unos 490 N, la mitad de su peso.',
  },
  'link.wire': {
    what: 'Un hilo de cobre que lleva la corriente de un borne a otro.',
    steps: [
      'Elígelo y pulsa un borne de cada pieza. O selecciona una y pulsa C.',
      'Para que pase corriente hay que cerrar el camino: de + a − volviendo a la fuente.',
      'Cambia su sección en el inspector si va a llevar mucha corriente.',
    ],
    idea: 'Un cable también tiene resistencia: R = ρ · L / S. Cuanto más largo y más fino, más se calienta.',
    experiment:
      'Une con un cable muy fino los dos bornes de una batería: pasa tanta corriente que se funde. Eso es un cortocircuito.',
  },
  'link.cord': {
    what: 'Un cable con los dos hilos juntos, como el de una lámpara: se conecta de una vez.',
    steps: [
      'Elígelo y pulsa el enchufe de la pared y después el aparato.',
      'Comprueba antes que el aparato es de 230 V, o usa un transformador.',
    ],
    idea: 'Por un hilo va la corriente y por el otro vuelve. Un aparato solo funciona si los dos están conectados.',
    experiment:
      'Enchufa una placa calefactora y mira su potencia en el inspector. Haz lo mismo a través de un transformador a 12 V: apenas calienta.',
  },
  'link.hose': {
    what: 'Lleva gasolina de un bidón al depósito de un motor.',
    steps: [
      'Selecciona el bidón o el motor y pulsa C.',
      'Pulsa primero el depósito de uno y después el del otro.',
    ],
    idea: 'Una bomba pequeña mantiene lleno el depósito del motor mientras quede gasolina en el bidón. Entre dos bidones, solo se iguala el nivel.',
    experiment:
      'Une dos bidones, uno lleno y otro vacío, y pulsa «Iniciar»: al rato los dos marcan la mitad.',
  },
  'link.pipe': {
    what: 'Lleva agua de una boca a otra.',
    steps: [
      'Elígela y pulsa una boca azul de cada pieza. O selecciona una y pulsa C.',
      'Cambia el diámetro en el inspector.',
    ],
    idea: 'El agua pierde presión por el camino, y mucha más si la tubería es estrecha.',
    experiment:
      'Lleva agua de la toma a un caño con una tubería de 60 mm y cámbiala después por otra de 20 mm: sale mucha menos.',
  },
};
