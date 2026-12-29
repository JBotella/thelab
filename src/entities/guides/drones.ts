import type { Guides } from './types';

export const drones: Guides = {
  'motor.rotor': {
    what: 'Un motor eléctrico pequeño con su hélice, que empuja hacia arriba. Con cuatro o más se hace un dron.',
    steps: [
      'Colócalo en la punta de un brazo: se queda soldado. Pon los demás a la misma distancia del centro.',
      'En «Gira», pon la mitad a derechas y la otra mitad a izquierdas, alternados. Si todos giran igual, el dron da vueltas.',
      'No lleva cables: le da corriente la controladora de vuelo del dron, por dentro del armazón.',
      'Suelto, sin controladora, funciona al ponerlo en marcha, y su mando es la potencia.',
    ],
    idea: 'El empuje crece con el cuadrado de las vueltas, y con la cuarta potencia del tamaño de la hélice. Por eso una grande y lenta levanta lo mismo gastando menos.',
    experiment:
      'Pon en marcha uno suelto en el suelo: da unos 15 N y pesa poco más de 1 N, así que sale disparado. Con el mando al 5 % no puede ni con su peso.',
  },
  'automation.autopilot': {
    what: 'El cerebro de un dron. Mira cómo está inclinado y reparte la fuerza entre sus rotores para que no vuelque.',
    steps: [
      'Colócala en el centro del armazón, con la flecha hacia delante. Encuentra sola los rotores soldados a él.',
      'Une su + y su − a los de una batería de la misma tensión, que también vaya en el dron. Con mucha más tensión, se quema.',
      'A pie, míralo y pulsa E para pilotarlo.',
      'Pilotando puedes quitar la ayuda: en manual ya no guarda la altura ni frena solo.',
    ],
    idea: 'Un dron no se sostiene solo: se corrige muchas veces por segundo. Para avanzar da más fuerza atrás que delante, se inclina, y parte del empuje tira hacia delante.',
    experiment:
      'Vuela un dron de cuatro rotores y pon a 0 % la potencia de uno: cae. Repite con uno de seis: sigue en el aire.',
  },
  'automation.remote': {
    what: 'La emisora con la que se pilota un dron desde lejos, sin acercarse a él.',
    steps: [
      'Déjalo en una mesa. A pie, míralo y pulsa E: coge los mandos del dron más cercano. También puedes pulsar E mirando el propio dron.',
      'Las teclas de andar lo mueven y saltar lo sube. Las demás salen en su cuadro.',
      'Al soltar el mando, el dron baja despacio y se posa solo.',
    ],
    idea: 'Las órdenes van por radio. Si se pierde la señal, un dron de verdad también se posa solo, o vuelve a donde despegó.',
    experiment:
      'Despega, avanza y suelta todas las teclas: frena y se queda quieto. Pasa a vuelo manual y repite: ahora sigue por su inercia.',
  },
  'electric.lipo': {
    what: 'Una batería ligera, de litio, que da mucha corriente. Es la que llevan los drones y los aviones de radiocontrol.',
    steps: [
      'Colócala en el dron, cerca del centro: se queda soldada.',
      'Une su + y su − a los de la controladora de vuelo.',
      'Selecciónala para ver la carga que le queda. Por debajo del 10 % pierde tensión y el dron baja.',
    ],
    idea: 'Guarda unos 180 Wh por kilo. Más capacidad da más energía, pero pesa más, y sostener ese peso también gasta.',
    experiment:
      'Mira los minutos que aguanta un dron en el aire con 5 Ah. Ponle 20 Ah: dura más, pero no cuatro veces más.',
  },
};
