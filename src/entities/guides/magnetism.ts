import type { Guides } from './types';

export const magnetism: Guides = {
  'magnet.bar': {
    what: 'Atrae el hierro y el acero sin tocarlos. Está en altavoces, motores, discos duros y en la puerta de la nevera.',
    steps: [
      'El extremo rojo es el polo norte y el azul, el sur. Ponlo cerca de otro imán o de una pieza de acero y pulsa «Iniciar».',
      'En «Material» eliges lo fuerte que es: la ferrita es barata y el neodimio, el más potente.',
      'Déjalo «Fijo» si no quieres que se mueva él.',
    ],
    idea: 'Polos distintos se atraen e iguales se repelen. De lejos la fuerza cae muchísimo: al doble de distancia, dieciséis veces menos.',
    experiment:
      'Mete dos imanes en un tubo transparente de pie con los polos iguales enfrentados: el de arriba se queda flotando.',
  },
  'magnet.coil': {
    what: 'Un imán que se enciende y se apaga: hilo enrollado por el que pasa corriente. Con él, las grúas de chatarra cogen y sueltan coches.',
    steps: [
      'Une sus bornes a una fuente. Al invertir los cables se cambian los polos.',
      'Más vueltas o más corriente lo hacen más fuerte. Un hilo más grueso deja pasar más corriente.',
      'Con núcleo de hierro es mucho más fuerte que con aire, hasta que el hierro no da más de sí.',
    ],
    idea: 'Toda corriente hace un campo magnético a su alrededor. Enrollando el hilo, el de todas las vueltas se suma en el centro: B = μ₀ · N · I / L.',
    experiment:
      'Ponlo encima de un cilindro de acero y enciéndelo: lo levanta. Al apagarlo, el acero cae.',
  },
  'magnet.wire': {
    what: 'Una varilla de cobre para estudiar el campo de una corriente. En 1820, Oersted vio moverse una brújula junto a un hilo así, y cambió la física.',
    steps: [
      'Une sus extremos a una fuente de alimentación, con poca tensión: 2 V bastan.',
      'Acércale una brújula, por encima o por debajo.',
      'Cruza el hilo de norte a sur, como la aguja: es como más la desvía.',
    ],
    idea: 'El campo rodea al hilo en círculos: B = μ₀ · I / (2π · d). A 3 cm de un hilo con 10 A ya es más fuerte que el de la Tierra.',
    experiment:
      'Pon una brújula debajo del hilo y otra encima: se desvían hacia lados contrarios, porque el campo da la vuelta alrededor.',
  },
  'magnet.compass': {
    what: 'Una aguja imantada que gira libre. Señala el norte porque la propia Tierra es un imán. En el laboratorio, el norte está al fondo de la nave.',
    steps: [
      'Déjala lejos de imanes: la punta roja se queda mirando al norte.',
      'Acércale un imán o un hilo con corriente y mira hacia dónde se va.',
      'Al seleccionarla ves cuántos grados se ha apartado y cuánto campo hay.',
    ],
    idea: 'La aguja se pone en la dirección del campo que tiene. Si hay dos, el de la Tierra y otro, señala la suma de los dos.',
    experiment:
      'Rodea un imán con varias brújulas: cada una señala hacia un sitio, y entre todas dibujan la forma del campo.',
  },
  'magnet.filings': {
    what: 'Una bandeja con polvo de hierro. Cada grano se vuelve un imán pequeñísimo y se pone en la dirección del campo, así que lo dibujan.',
    steps: [
      'Ponla encima de un imán: cabe entre sus patas.',
      'Mueve el imán, o añade otro, y el dibujo cambia.',
      'Donde los granos se ven más gruesos y juntos, el campo es más fuerte.',
    ],
    idea: 'Las líneas del campo salen del polo norte y entran por el sur, y nunca se cruzan. Faraday las imaginó mirando limaduras como estas.',
    experiment:
      'Pon debajo dos imanes con polos iguales enfrentados: las líneas se apartan. Dale la vuelta a uno y pasan de un imán al otro.',
  },
  'magnet.teslameter': {
    what: 'Mide lo fuerte que es un campo magnético en la punta de su varilla, y hacia dónde va.',
    steps: [
      'Pon la punta donde quieras medir.',
      'La Tierra da unos 45 µT; un imán de nevera, unos milésimas de tesla; un neodimio, décimas junto a su cara.',
      'Apunta en el cuaderno la distancia al imán y el campo para ver con qué ley baja.',
    ],
    idea: 'El campo se mide en teslas. Un tesla es muchísimo: el imán de una máquina de resonancia de un hospital tiene de 1,5 a 3.',
    experiment:
      'Mide a 10 y a 20 cm del extremo de un imán pequeño: al doble de distancia queda casi ocho veces menos campo.',
  },
  'magnet.rotor': {
    what: 'Una bobina que gira entre dos escobillas. No lleva imanes: se los pones tú. Es un motor eléctrico por dentro, y también un generador.',
    steps: [
      'Pon un imán a cada lado, a la izquierda y a la derecha, los dos con el rojo hacia el mismo lado.',
      'Une sus bornes a una fuente y monta algo en su eje: una rueda o una polea.',
      'Si en vez de darle corriente lo haces girar, da tensión: es una dinamo.',
    ],
    idea: 'Un hilo con corriente en un campo recibe un empujón: F = B · I · L. A cada lado de la bobina va hacia un sitio, y por eso gira.',
    experiment:
      'Ponlo en marcha con dos imanes y aléjalos poco a poco: con menos campo tiene menos fuerza y, sin carga, gira más deprisa.',
  },
};
