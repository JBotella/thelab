import type { Guides } from './types';

const MOUNT =
  'Acércalo a un eje o a un motor: cuando se pone azul va a quedar montado. En otra superficie gira sobre ella.';

export const mechanics: Guides = {
  'mechanics.gear': {
    what: 'Una rueda con dientes. Pasa el giro a otra sin resbalar, y sirve para ganar fuerza a cambio de velocidad, o al revés. Los hay en relojes, coches y taladros.',
    steps: [
      MOUNT,
      'Pon otro al lado, de modo que los dientes se toquen. Con el imán activado (tecla M) se coloca solo y adapta sus dientes a los del vecino.',
      'Para hacerlo más grande o más pequeño cambia el número de dientes. El módulo es el tamaño del diente.',
      'Si los dientes se tocan, se mueven, aunque no estén justo a la misma altura. Si el encaje no es bueno, selecciona uno y pulsa «Encajar».',
    ],
    idea: 'Los dos avanzan los mismos dientes: n₁ · z₁ = n₂ · z₂. El grande gira más despacio y con más par. Dos engranajes en contacto giran en sentidos contrarios.',
    experiment:
      'Pon uno de 16 dientes en un motor y otro de 32 al lado. El grande da media vuelta por cada vuelta del pequeño, y con el doble de fuerza.',
  },
  'mechanics.axle': {
    what: 'Una varilla que gira y lleva consigo lo que tiene montado. Une ruedas, poleas y engranajes para que giren juntos.',
    steps: [
      'Ponlo sobre un motor para que lo mueva, o sobre otra superficie para que gire libre.',
      'Acerca ruedas o engranajes a cualquier altura del eje: se ensartan solos.',
      'Otro eje en la punta lo prolonga.',
    ],
    idea: 'Todo lo que va en el mismo eje da las mismas vueltas, pero lo que está más lejos del centro corre más: v = ω · r.',
    experiment:
      'Monta en un mismo eje un engranaje grande, movido por otro pequeño, y uno pequeño que mueva a otro grande. Las dos reducciones se multiplican: así funciona una caja de cambios.',
  },
  'mechanics.wheel': {
    what: 'Una rueda de caucho que se agarra al suelo. Convierte el giro en avance.',
    steps: [
      MOUNT,
      'Para un coche, pon motores tumbados en los lados de una plancha y una rueda en cada uno.',
      'Si un lado va al revés, cambia el signo de la velocidad de su motor.',
    ],
    idea: 'En cada vuelta avanza lo que mide su contorno: 2 · π · r. Empuja al suelo hacia atrás, y el rozamiento la empuja hacia delante.',
    experiment:
      'Haz un coche y pruébalo en la pista medida del patio. Dobla después el radio de las ruedas sin tocar los motores: va el doble de rápido.',
  },
  'mechanics.pulley': {
    what: 'Una rueda con un canal para una correa. Lleva el giro a un eje que está lejos, sin dientes.',
    steps: [
      MOUNT,
      'Pon otra polea en un eje paralelo, a la misma altura.',
      'Selecciónala, pulsa C y después pulsa la otra polea: la correa aparece entre las dos.',
    ],
    idea: 'La correa corre igual en las dos: n₁ · r₁ = n₂ · r₂. Al contrario que los engranajes, las dos giran en el mismo sentido.',
    experiment:
      'Une una polea puesta en un motor con otra del doble de radio. La grande gira a la mitad de velocidad y en el mismo sentido.',
  },
  'motor.electric': {
    what: 'Convierte electricidad en giro. Mueve ventiladores, coches, ascensores y casi cualquier máquina.',
    steps: [
      'Colócalo y monta en su punta un eje, una rueda o un engranaje.',
      'Elige en el inspector la velocidad y el par, que es la fuerza con la que gira. Con velocidad negativa va al revés.',
      'Sin cables funciona solo. Si lo conectas, pasa a depender del circuito: de serie es de 12 V.',
      'Pulsa «Poner en marcha», o E a pie.',
    ],
    idea: 'Más tensión da más velocidad, y más carga pide más corriente. La potencia es par por velocidad: P = M · ω. Si algo lo hace girar, funciona al revés y genera corriente.',
    experiment:
      'Une dos motores con poleas y una correa. Deja el primero sin cables y conecta una bombilla al segundo: se enciende. Es lo que hace una central eléctrica.',
  },
};
