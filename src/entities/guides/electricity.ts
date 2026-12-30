import type { Guides } from './types';

const WIRE =
  'Pulsa C para tender cables: un clic en un borne y otro en el siguiente. El circuito tiene que cerrarse, de + a −.';

export const electricity: Guides = {
  'electric.battery': {
    what: 'Guarda energía y la da como corriente. La llevan los coches, los móviles y las linternas.',
    steps: [
      WIRE,
      'El borne rojo es el + y el negro, el −.',
      'Selecciónala en marcha para ver su tensión, la corriente que entrega y la carga que le queda.',
      'Para cargarla, conecta su + al + de algo que dé más tensión, como una placa solar. Una vez llena, lo que sobra se pierde.',
    ],
    idea: 'La tensión empuja y la resistencia frena. La corriente que sale es I = V / R, la ley de Ohm. Con 50 Ah da 50 amperios durante una hora.',
    experiment:
      'Conecta una bombilla de 12 V y 20 W: pasan unos 1,7 A. Añade otra igual en paralelo y la corriente de la batería se dobla.',
  },
  'electric.pack': {
    what: 'Una batería de 96 V para mover un coche eléctrico. Son muchas pilas pequeñas en serie.',
    steps: [
      'Colócala en un coche, junto al motor eléctrico: se queda sujeta.',
      'Une su + con el + del motor y su − con el −.',
      'Selecciónala para ver la carga que le queda. Al frenar, el motor le devuelve una parte.',
    ],
    idea: 'Guarda unos 2 kWh. En un litro de gasolina hay casi 9, pero el motor eléctrico aprovecha mucho más de lo que recibe.',
    experiment:
      'Haz el mismo recorrido con cada motor y compara: el de gasolina gasta unas cuantas veces más energía, contando 8,9 kWh por litro.',
  },
  'electric.solar': {
    what: 'Convierte la luz en electricidad. Es lo que se pone en los tejados y en los satélites.',
    steps: [
      'Ponla donde dé el sol: en el patio o en las manchas de luz que entran por el techo. Le da por la cara de arriba.',
      WIRE,
      'Selecciónala en marcha para ver la luz que recibe y la potencia que da.',
      'En «Clima y luces» (tecla N) cambias la hora, las nubes y la lluvia: verás bajar lo que da.',
    ],
    idea: 'A mediodía llegan unos 1000 W de sol a cada metro cuadrado, y la placa aprovecha un 20 %. La luz decide la corriente: con la mitad de luz, la mitad de amperios.',
    experiment:
      'Conéctale una bombilla de 12 V y 50 W en una mancha de sol: luce bien. Tapa la placa con una tabla y se apaga; con un vidrio, sigue encendida.',
  },
  'electric.turbine': {
    what: 'Convierte el viento en electricidad. Es un molino completo: poste, palas y generador, con su veleta.',
    steps: [
      'Ponlo en el patio. Da igual hacia dónde mire: la veleta lo vuelve solo hacia el viento.',
      'Une su + y su −, en la caja del pie, con una bombilla, una batería o lo que quieras alimentar, como con una placa solar.',
      WIRE,
      'Sube el viento en «Clima y luces» (tecla N) y pulsa «Poner en marcha». Arranca con 2 m/s, y con más de 20 se frena para no romperse.',
      'Selecciónalo en marcha para ver el viento, el giro y la potencia que da. Si algo falla, ahí dice qué.',
    ],
    idea: 'Con el doble de viento da ocho veces más, y con palas el doble de largas, cuatro: P = ½ · ρ · A · v³. Aprovecha un 40 %; más de un 59 % no se puede.',
    experiment: 'Conéctale una bombilla de 12 V y 200 W. Con 3 m/s apenas luce; con 6 luce bien.',
  },
  'electric.hydro': {
    what: 'Una turbina con su generador: convierte la presión del agua en electricidad. Es lo que hay al pie de una presa.',
    steps: [
      'Une con una tubería su entrada, en la caja redonda, a una toma de agua o a un depósito en alto. La salida, a un caño o a otro depósito.',
      'Une su + y su − con lo que quieras alimentar, o con la entrada «Agua» de un cuadro eléctrico.',
      WIRE,
      'Con «Paso del agua» la abres o la cierras: tarda un instante en dar o quitar potencia.',
      'Selecciónala en marcha para ver el caudal, la presión y la potencia que puede dar.',
    ],
    idea: 'La potencia es presión por caudal, y cada 10 m de salto son 1 bar. Aprovecha un 80 %: ninguna otra central llega a tanto.',
    experiment:
      'Únela a una toma de 3 bar y a una bombilla de 12 V y 200 W: luce de sobra. Baja la toma a 0,5 bar y luce mucho menos.',
  },
  'electric.steam': {
    what: 'El fuego hierve agua, el vapor mueve una turbina y la turbina, un generador. Así funcionan las centrales de gas, las de carbón y las nucleares.',
    steps: [
      'Une su + y su − con lo que quieras alimentar, o con la entrada «Vapor» de un cuadro eléctrico.',
      WIRE,
      'Ponla en marcha y espera medio minuto: hasta que no sube la presión no da toda su potencia.',
      'Con «Quemador» regulas el fuego. Al llegar a su presión de trabajo baja solo, y quema lo justo para lo que se le pide.',
      'Su pantalla dice lo que aprovecha, el gas que ha quemado y el CO₂ que ha soltado.',
    ],
    idea: 'Solo una parte del calor puede hacerse electricidad: 1 − T fría / T caliente, en kelvin. El resto se va al condensador. Las grandes, con vapor a 600 °C, llegan al 45 %.',
    experiment:
      'Conéctale una bombilla de 200 W y mira «Aprovecha»: ronda el 16 %. Apaga el quemador y verás que sigue dando luz un buen rato.',
  },
  'electric.switchboard': {
    what: 'Une placas, aerogeneradores, centrales, una batería y lo que gasta, como el de una casa con energía propia. Su pantalla lleva las cuentas.',
    steps: [
      'Arriba están las entradas: une las placas a «Sol», los aerogeneradores a «Viento» y las centrales a «Agua» o a «Vapor», cada + con su + y cada − con su −.',
      'Abajo, une una batería a «Batería», y lo que quieras alimentar, a las tres salidas. Puedes poner varias cosas en la misma.',
      WIRE,
      'Ponlo en marcha. La pantalla dice lo que se produce, lo que se gasta, lo que tardará la batería en llenarse o vaciarse, y la gráfica de los últimos 5 minutos.',
      'Con menos de un 20 % de batería corta las salidas 2 y 3; la 1 aguanta hasta el 5 %. Pon en ella lo importante.',
      'En el inspector, la salida 3 puede ponerse en «Solo con lo que sobra»: espera a que la batería esté casi llena y haya sol o viento de más.',
      'Si una salida pide demasiada corriente, salta todo. Quita lo que sobre y rearma con E.',
      'Todo funciona a la tensión de la batería. Con una de 12 V, usa bombillas de 12 V, y placas, aerogeneradores y centrales de 15 V o más.',
    ],
    idea: 'La batería no crea energía: guarda lo que sobra y lo da cuando falta. Para no quedarse a oscuras, lo producido en un día tiene que llegar a lo gastado.',
    experiment:
      'Une una batería de 12 V, un aerogenerador y una bombilla de 200 W. Con el viento a 8 m/s la batería se llena; a 3 m/s, se vacía.',
  },
  'electric.outlet': {
    what: 'Una toma de la red de 230 V, como las de casa. En un laboratorio nuevo ya hay varias en las paredes.',
    steps: [
      'Conéctalo con un «Cable de enchufe», que une los dos bornes de una vez.',
      'Para lo que funcione a 12 V, pon un transformador en medio.',
      'Al mirarlo de cerca a pie se lee su tensión, lo que admite y lo que está dando.',
      'Si salta, rearma el enchufe con E a pie o desde el inspector.',
      'No mojes lo que esté enchufado: el agua conduce entre sus bornes, y salta hasta que se seca.',
      'Fuera, ponle un tejado a lo que enchufes: si llueve, se moja. Las placas solares, los generadores y los coches ya están preparados.',
    ],
    idea: 'Admite 16 A, así que da como mucho P = V · I = 230 · 16 = 3680 W. Si se le pide más, salta para que los cables no ardan.',
    experiment:
      'Enchufa una bombilla de 12 V directamente: se funde. Repárala, pon un transformador en medio y lucirá bien.',
  },
  'electric.transformer': {
    what: 'Cambia una tensión por otra. El cargador del móvil lleva uno para bajar los 230 V de la pared.',
    steps: [
      'Conecta la entrada, a la izquierda, a un enchufe.',
      'Conecta la salida, a la derecha, a lo que quieras alimentar.',
      'Regula la tensión de salida en el inspector o, a pie, con la rueda del ratón.',
    ],
    idea: 'No crea energía: da la potencia que toma. Si baja la tensión, puede dar más corriente: V₁ · I₁ = V₂ · I₂. Los de verdad solo funcionan con alterna; este también acepta continua.',
    experiment:
      'Alimenta un motor de 12 V y mueve el regulador. La velocidad sigue a la tensión: a 6 V gira a la mitad.',
  },
  'electric.supply': {
    what: 'La fuente regulable de los laboratorios. Da la tensión que elijas y limita la corriente para no estropear nada.',
    steps: [
      'Lleva su propia toma de red: basta con conectar sus dos bornes al circuito.',
      'Gira el regulador en el inspector o, a pie, con la rueda (con Mayús, de 10 en 10).',
      'Baja la «Corriente máxima» para proteger lo que estés probando.',
    ],
    idea: 'Mientras no se llega al límite, da la tensión elegida. Al llegar, la baja para no dar más corriente de la permitida.',
    experiment:
      'Conecta una resistencia de 10 Ω y apunta la corriente a 5, 10 y 20 V. Saldrán 0,5, 1 y 2 A: acabas de comprobar la ley de Ohm.',
  },
  'electric.alternator': {
    what: 'Da corriente alterna: empuja hacia un lado, después hacia el otro, y vuelta a empezar. Así es la de los enchufes de casa.',
    steps: [
      'Conecta sus dos bornes al circuito. No tiene + ni −: se van turnando.',
      'Cambia la frecuencia en el inspector o, a pie, con la rueda: son las veces que va y vuelve en un segundo.',
      'Conéctale un osciloscopio para ver la onda.',
    ],
    idea: 'La de casa cambia 50 veces por segundo (50 Hz), demasiado rápido para verlo. Este generador va a cámara lenta. Los enchufes del laboratorio dan directamente el valor eficaz, 230 V.',
    experiment:
      'Conecta una bombilla de 12 V a 1 Hz: se enciende y se apaga dos veces por segundo, una en cada sentido. Con un motor de 12 V, el eje va y viene.',
  },
  'electric.switch': {
    what: 'Abre y cierra el circuito. Es el de la luz de casa: se queda como lo dejes.',
    steps: [
      'Ponlo en medio de uno de los cables, no entre el + y el −: eso sería un cortocircuito.',
      'Acciónalo en el inspector o con E a pie, también con todo en marcha.',
    ],
    idea: 'Sin un camino cerrado no hay corriente. Abierto no deja pasar nada; cerrado, casi no estorba.',
    experiment:
      'Manda una bombilla con dos interruptores, primero en serie y luego en paralelo. En serie hacen falta los dos (Y); en paralelo basta con uno (O). Con eso se construye un ordenador.',
  },
  'electric.fuse': {
    what: 'Un hilo fino que se funde si pasa demasiada corriente. Se sacrifica él para salvar lo demás.',
    steps: [
      'Ponlo justo a la salida de la batería o del transformador.',
      'Elige una corriente algo mayor que la normal del circuito.',
      'Si se funde, busca primero la causa. Después cámbialo con E a pie o en el inspector.',
    ],
    idea: 'El calor crece con el cuadrado de la corriente: P = I² · R. Con el doble de corriente se calienta cuatro veces más.',
    experiment:
      'Une con un cable los dos bornes de una bombilla conectada a la batería. Con un fusible en el circuito salta él; sin fusible, se funde el cable.',
  },
  'electric.resistor': {
    what: 'Frena el paso de la corriente y la convierte en calor. Protege componentes delicados, y es lo que calienta una tostadora.',
    steps: [
      'Ponla en serie, en medio de un cable. Da igual en qué sentido.',
      'Elige su valor en ohmios: más ohmios, menos corriente.',
      'Vigila su potencia máxima: si recibe más del doble, se quema.',
    ],
    idea: 'Ley de Ohm: V = I · R. El calor que desprende es P = I² · R. En serie, las resistencias se suman.',
    experiment:
      'Pon una de 10 Ω en serie con una bombilla de 12 V y 20 W. Entre las dos se reparten la tensión, y la bombilla luce mucho menos.',
  },
  'electric.bulb': {
    what: 'Da luz al calentar un hilo hasta ponerlo blanco. También sirve para ver si pasa corriente.',
    steps: [
      WIRE,
      'Da igual cuál de sus bornes va al +.',
      'Dale su tensión nominal: con menos luce poco, y con bastante más se funde.',
    ],
    idea: 'La potencia es P = V² / R. Con la mitad de tensión no da la mitad de luz, sino la cuarta parte.',
    experiment:
      'Conecta dos iguales en serie y después en paralelo a la misma batería. En serie se reparten la tensión y lucen poco; en paralelo, cada una luce como si estuviera sola.',
  },
};
