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
  'mechanics.bevel': {
    what: 'Un engranaje con los dientes inclinados, en forma de cono. Dos de ellos pasan el giro de un eje a otro que forma con él un ángulo recto: así gira la broca de un taladro de mano, o las ruedas de un coche con el motor delante.',
    steps: [
      MOUNT,
      'Pon un eje tumbado que apunte hacia el primero, a la altura de sus dientes, y ensarta otro cónico en él: se desliza por el eje hasta que los dientes se tocan.',
      'Las dos caras estrechas tienen que mirarse. Si los dientes no se tocan, no se mueven.',
    ],
    idea: 'Como en los engranajes rectos, los dos avanzan los mismos dientes: n₁ · z₁ = n₂ · z₂. Lo que cambia es la dirección del eje.',
    experiment:
      'Pon un cónico de 16 dientes en un motor de pie, a 60 rpm, y otro de 16 en un eje tumbado. Gira también a 60 rpm, pero alrededor de un eje horizontal. Con uno de 24, más despacio.',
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
  'mechanics.drum': {
    what: 'Un cilindro en el que se enrolla una cuerda al girar. Con un motor es un cabrestante, como el de las grúas.',
    steps: [
      MOUNT,
      'Elige la cuerda y empiézala pulsando el tambor.',
      'Al girar, recoge cuerda en un sentido y la suelta en el otro.',
    ],
    idea: 'Cada vuelta recoge 2π · r de cuerda. El motor tiene que dar un par de T · r: con un tambor más fino, levanta más con el mismo motor.',
    experiment:
      'Pon un tambor de 0,1 m de radio en un motor a 60 rpm y cuelga una carga: sube unos 0,63 m cada segundo.',
  },
  'mechanics.hook': {
    what: 'Una pieza curva de acero para colgar cargas de una cuerda y soltarlas sin desatar nada.',
    steps: [
      'Átalo con una cuerda por el ojo de arriba.',
      'Mientras funciona, con el pestillo cerrado se agarra a lo que toca.',
      'Ábrelo con E, o con doble clic al construir, para soltar la carga.',
    ],
    idea: 'El gancho sujeta la carga en un solo punto, así que la carga gira hasta que su centro de gravedad queda justo debajo.',
    experiment:
      'Baja el gancho sobre una barra, cerca de un extremo. Al subirla queda inclinada, con su centro debajo del gancho.',
  },
  'mechanics.trolley': {
    what: 'Un carro con ruedas que corre por una viga y lleva una carga colgada. Es la base de los puentes grúa de las naves y de los polipastos que se mueven por el techo.',
    steps: [
      'Colócalo debajo de una viga, como las vigas naranjas que cruzan la nave o las del altillo. Con R, gíralo hasta que su largo siga a la viga.',
      'Ata una cuerda a su ojo, con un gancho al otro extremo. Para subir y bajar la carga, suelda en él un motor con un tambor.',
      'Con E cambia el sentido de la marcha; en el inspector, también se para. Se detiene solo al final de la viga.',
    ],
    idea: 'El carro mueve la carga en horizontal y la cuerda la sostiene. Como solo empuja a lo largo de la viga, mover una carga pesada cuesta poco: el peso lo aguanta la viga.',
    experiment:
      'Cuelga un carro de una viga naranja de la nave y ponlo en marcha a 0,5 m/s con una caja colgada. En 3 s recorre 1,5 m con la caja debajo, y al llegar a la pared se para.',
  },
  'motor.servo': {
    what: 'Un motor que no da vueltas: gira hasta un ángulo y se queda ahí aunque lo empujen. Mueve los brazos de los robots, los alerones de los aviones y el volante de los coches teledirigidos.',
    steps: [
      'Colócalo y monta en su eje un brazo, una barra o un engranaje.',
      'Elige el ángulo con su mando: la rueda a pie, o el inspector. Va de −90° a 90°.',
      'El par es la fuerza con la que sostiene el ángulo: si lo que mueve pesa más, cede.',
    ],
    idea: 'Mide su propio ángulo y corrige la diferencia con el que se le pide: un bucle de control. Cuanto más lejos está, más fuerte empuja, y frena al acercarse para no pasarse.',
    experiment:
      'Monta una barra en su eje, ponla horizontal y cuelga de la punta un peso cada vez mayor: verás hasta dónde aguanta el par antes de ceder.',
  },
  'mechanics.blades': {
    what: 'Las aspas sueltas de un molino, para montar tu propio aerogenerador. Giran con el viento.',
    steps: [
      'Para tener corriente sin montar nada, usa la pieza Aerogenerador, en Electricidad: se orienta sola. Esto es para hacer uno tú.',
      'Fija un pilar en el patio y pega un motor en su lado que mira al viento, arriba, con el eje hacia fuera.',
      'Monta las aspas en la punta de ese eje. Tienen que girar con él: si las unes a algo fijo, se quedan clavadas.',
      'Une el motor a una bombilla con dos cables. Sin cables haría de ventilador; con ellos, de generador.',
      'Sube el viento en «Clima y luces» y ponlo en marcha. Sopla del patio hacia la nave, y la manga lo señala; dentro, solo ante la persiana abierta.',
      'Si algo falla, selecciona las aspas: el inspector dice qué les pasa.',
    ],
    idea: 'Con el doble de viento llega ocho veces más energía: P = ½ · ρ · A · v³. Como mucho se puede aprovechar un 59 %, el límite de Betz.',
    experiment:
      'Con un motor y una bombilla de los que vienen por defecto, a 2,5 m/s apenas luce, a 5 luce del todo y a 8 se quema.',
  },
  'motor.combustion': {
    what: 'Quema gasolina y convierte el calor en giro. Mueve coches, motos, cortacéspedes y generadores.',
    steps: [
      'Colócalo y monta en su eje, el cilindro naranja de arriba, una polea, un engranaje u otro eje. Al llevar la pieza en la mano, un anillo azul señala dónde.',
      'El acelerador se mueve en el inspector o, a pie, con la rueda del ratón. A cero, se apaga.',
      'La mirilla ámbar enseña la gasolina que le queda. Vacío, se para: acerca un bidón y míralo con E, o únelo con una manguera.',
      'En el inspector se ve lo que consume, para cuánto le queda y el CO₂ que echa.',
      'Apártalo del fuego: si prende, revienta su depósito y se queda averiado. Se repara con E, y hay que volver a echarle gasolina.',
    ],
    idea: 'De cada litro solo aprovecha un 30 %; el resto se va en calor. Y cada litro quemado deja unos 2,3 kg de CO₂, porque la gasolina se une al oxígeno del aire.',
    experiment:
      'Ponle una rueda, enciéndelo y elige la Luna en la configuración. Se para, porque sin aire no arde nada. Un motor eléctrico sigue girando.',
  },
  'motor.cutaway': {
    what: 'Un motor de gasolina transparente, y lento, para ver cómo funciona. También mueve lo que le montes en el eje.',
    steps: [
      'Ponlo en marcha y míralo desde arriba, o gíralo 90° para verlo de frente.',
      'El inspector, o mirarlo a pie, dice en qué tiempo está: admisión, compresión, explosión o escape. A más de 60 rpm no daría tiempo a leerlo.',
      'Baja el acelerador para verlo más despacio. Gasta gasolina y se reposta como el otro.',
    ],
    idea: 'La biela convierte el vaivén del pistón en el giro del cigüeñal. En cada ciclo da dos vueltas, y la gasolina solo empuja en media: el resto lo mueve la inercia.',
    experiment:
      'Ponlo al 25 %, a 10 rpm, y cuenta las explosiones durante un minuto: salen 5, una cada dos vueltas.',
  },
  'vehicle.kart': {
    what: 'Un coche en el que te subes y conduces. Viene sin motor: se lo pones tú, de gasolina o eléctrico. Por la puerta del patio se sale a una recta de 2 km.',
    steps: [
      'Elige un motor y señala el coche: va solo a la plataforma de detrás y se queda sujeto. Si es eléctrico, pon también una batería y únelos con dos cables.',
      'A pie, pulsa E para subir y bajar. Se conduce con las teclas de andar y se frena con la de saltar. Los faros se encienden solos de noche; con L, a mano.',
      'Si te quedas tirado, para el mecanismo: el coche se queda donde está y ahí puedes cambiarle los parámetros. O pulsa B para volver a pie al laboratorio.',
      'Para cambiar de motor, quita el que tiene. Con dos puestos empujan los dos, como en un híbrido.',
      'En un choque se abolla. En el inspector puedes ponerle un morro largo, que se come parte del golpe, o uno rígido.',
      'El motor corriente de 12 V también lo mueve, pero muy despacio: para un coche está el motor eléctrico de coche.',
    ],
    idea: 'No tiene velocidad máxima: corre hasta que el aire lo frena tanto como empuja su motor. Frenar tira la energía de la marcha; un motor eléctrico recupera una parte.',
    experiment:
      'Acelera desde parado hasta 25 km/h y mira lo gastado. Ponle detrás un cubo de acero de 30 cm, que pesa unos 200 kg, y repite: tarda más y gasta más en llegar a la misma velocidad.',
  },
  'vehicle.sled': {
    what: 'Una vagoneta para probar cohetes. Hay tres vías, de 2, 5 y 10 km, al otro lado de la puerta del patio, a la izquierda de la carretera.',
    steps: [
      'En el poste de la salida, el botón naranja pone una ya montada, con más cohete cuanto más larga es la vía. El mismo botón la trae de vuelta con los cohetes llenos.',
      'Mírala y pulsa E para montar. Con F se encienden los motores; los apagan el freno y la zona roja. R os devuelve a los dos a la salida.',
      'El botón rojo la lanza sin nadie, y la cámara la acompaña. Con V vuelves a tu sitio, y otra vez a ella.',
      'Los botones +1 y −1 ponen y quitan motores, y el último cambia los cohetes por reactores. Al construir puedes ponerlos tú y cambiar su empuje. Si la sueltas cerca de la vía, encaja sola.',
      'El panel mide los tiempos de 0 a 100, 200 y más, el paso por 100 m, 400 m, 1 km y más, las g y el empuje. Al parar, dibuja las gráficas.',
      'En la de 10 km rompe la barrera del sonido. Desde la salida, el estampido te llega unos segundos después del aviso.',
      'Montado no lo oyes, porque la onda de choque viaja contigo. Notas que tiembla al llegar a Mach 1 y que, al pasarlo, se calma y los cohetes casi se callan: su sonido ya no te alcanza.',
      'Al final, donde las traviesas son rojas, la vía la frena sola. Antes puedes frenar tú con la tecla de saltar.',
    ],
    idea: 'Las g dicen cuántas veces tu peso te aprieta contra el asiento. Con el mismo empuje, menos masa es más aceleración: a = F / m.',
    experiment:
      'Lánzala sola y mira la velocidad punta. Recógela, móntate y repite: con tus 80 kg de más, acelera menos y no llega a correr tanto.',
  },
  'motor.propeller': {
    what: 'Un motor de gasolina con su hélice. Empuja hacia donde mira la hélice, sin mover ninguna rueda: el de los aviones ligeros.',
    steps: [
      'Colócalo en la plataforma de un coche: mira hacia delante. Mientras conduces, se acelera con la tecla de avanzar.',
      'Con unas alas en el mismo coche, ya tienes un avión.',
      'Fuera de un coche funciona al ponerlo en marcha, y su mando es el acelerador.',
      'Gíralo 90° para que mire hacia arriba y suéldalo a algo: lo levanta. Tiene que empujar por encima de su centro de masas, o volcará.',
    ],
    idea: 'Echa mucho aire hacia atrás, y el aire la empuja hacia delante. Mueve más aire, y más despacio, que un cohete: gasta mucho menos. En la Luna, sin aire, no sirve.',
    experiment:
      'Pon dos en una tabla, mirando hacia arriba y con los pies uno contra otro. Si giran igual, la tabla da vueltas; con uno a izquierdas, sube sin girar.',
  },
  'mechanics.wing': {
    what: 'Un ala de lado a lado, con sus dos montantes. Moviéndose deprisa, el aire la sostiene, y a lo que lleve debajo.',
    steps: [
      'Llévala a un coche: se pone sola sobre el asiento. Para empujarlo, un motor de hélice o cohetes: en el aire, las ruedas no hacen nada.',
      'Corre por la carretera con la tecla de avanzar. Al coger velocidad despega solo.',
      'En una avioneta hacen falta alerones para girar: están en el inspector.',
      'Volando, Espacio sube el morro y Mayús lo baja. Con izquierda y derecha se inclina y gira. Si sueltas todo, mantiene la altura.',
      'En el túnel de viento, junto a las vías, mides lo que sostiene. Súbele el morro de 5° en 5° y verás en el humo cuándo se despega el aire.',
      'Para aterrizar, suelta el gas cerca del suelo y deja que baje. Ya en la pista, se frena con la tecla de atrás.',
    ],
    idea: 'La sustentación es L = ½ · ρ · v² · S · C: al doble de velocidad, cuatro veces más. Al levantar mucho el morro el aire se despega del ala y deja de sostenerla: entra en pérdida.',
    experiment:
      'Mira en el cuadro a qué velocidad despega con 8 m de envergadura. Ponle 6 m y repite: con menos ala necesita ir más deprisa.',
  },
  'vehicle.cabin': {
    what: 'El sitio del piloto de una avioneta, con sus tres ruedas. Al revés que el coche con alas, solo obedece si lleva cola y alerones.',
    steps: [
      'Llévale un motor de hélice, unas alas y una cola de avión: cada cosa va sola a su sitio.',
      'En el inspector de las alas, ponles alerones.',
      'Sube el gas con W: se queda donde lo dejes. Desde unos 90 km/h despega. El aro naranja marca hacia dónde va de verdad.',
      'El ratón es la palanca: hacia ti sube el morro, hacia delante lo baja, y a los lados inclina las alas. Q y E son el timón.',
      'Para aterrizar, baja el gas con S y lleva el aro un poco por debajo del horizonte. Ya en el suelo, S frena. Para bajarte, X.',
      'Ya montada, la tienes en «Mis construcciones»: «Avioneta».',
    ],
    idea: 'En el aire no hay donde apoyarse más que en el propio aire. Los mandos mueven unas chapas lejos del centro, y es el aire el que empuja: despacio, no responden.',
    experiment:
      'Despega con cola y sin ella. Sin cola, el motor le baja el morro y nada lo levanta: no hay forma de gobernarla.',
  },
  'mechanics.tail': {
    what: 'La cola de un avión: un estabilizador tumbado y una deriva de pie, al final de un brazo largo.',
    steps: [
      'Señala la cabina de una avioneta: se pone sola detrás.',
      'Alarga el brazo o ensancha la cola: los mandos tendrán más fuerza.',
    ],
    idea: 'Funciona como las plumas de una flecha: si el morro se desvía, el aire le da de lado a la cola y la devuelve a su sitio. Su fuerza es superficie por brazo.',
    experiment:
      'Ponle una de 1,5 m de largo y 1,5 de envergadura, e intenta levantar el morro. Con la de 3 m responde mucho antes.',
  },
  'mechanics.parachute': {
    what: 'Una mochila con una campana de tela enorme. Frena la caída hasta una velocidad que no hace daño.',
    steps: [
      'Pégalo a lo que quieras hacer bajar. Se abre solo cuando empieza a caer deprisa, o antes con su mando.',
      'En un coche no se abre solo: mientras conduces, pulsa Q. Con otra pulsación se recoge.',
      'Suéldalo a un cohete: sube, se le acaba el combustible y vuelve entero.',
    ],
    idea: 'Cae cada vez más deprisa hasta que el aire frena tanto como tira su peso; desde ahí, siempre igual. Esa velocidad es v = √(2 · m · g / (ρ · C · A)).',
    experiment:
      'Suelta un cubo de madera desde muy alto con un paracaídas de 2 m de radio, y luego con uno de 4 m. Con el doble de radio, baja a la mitad de velocidad.',
  },
  'motor.jet': {
    what: 'El motor de los aviones. Traga aire por delante, lo aprieta, le quema queroseno y lo echa por detrás mucho más deprisa.',
    steps: [
      'Suéldalo a lo que quieras empujar: empuja hacia donde mira su ventilador. En un coche o una vagoneta va a la plataforma, tumbado.',
      'Mientras conduces o vuelas, acelera o mantén pulsada F. En la vagoneta se enciende con F, una vez.',
      'En «Mis construcciones» tienes un «Avión a reacción» listo: llévalo a la carretera, sube el gas y pilótalo con el ratón.',
      'Tarda un par de segundos en coger vueltas: no responde de golpe, como un cohete.',
      'Su mando regula el gas. En el poste de cada vía puedes cambiar los cohetes de la vagoneta por estos.',
      'No pongas nada detrás: su chorro sale a 650 °C.',
    ],
    idea: 'Un cohete lleva su oxígeno a cuestas; este lo toma del aire, y por eso gasta doce veces menos. A cambio, sin aire no funciona, y pasado Mach 2 su toma ya no puede con el que le llega.',
    experiment:
      'Quita el aire en la configuración y ponlo en marcha: no gira. Con un cohete, en cambio, da lo mismo.',
  },
  'motor.rocket': {
    what: 'Un cohete de combustible sólido. Empuja hacia donde apunta su punta hasta que se le acaba, y se suelda a lo que lo pongas.',
    steps: [
      'De pie en el suelo del patio, ponlo en marcha: despega solo. Al pararlo vuelve a su sitio, otra vez lleno.',
      'En un coche va a la plataforma de detrás, apuntando hacia delante. Mientras conduces, se enciende manteniendo F.',
      'Ponle varios a una construcción para hacerla volar. Si no empujan alrededor de su centro de masas, dará vueltas.',
      'Su mando regula el empuje: con menos, dura más.',
      'No pongas nada detrás: su chorro, a 2500 °C, prende o funde lo que alcanza.',
      'También lo enciende el fuego: una llama en la tobera, un bidón que revienta cerca o mucho calor. Entonces no se puede apagar.',
    ],
    idea: 'Echa gases hacia atrás muy deprisa, y ellos lo empujan hacia delante: acción y reacción. No se apoya en el aire y lleva su propio oxígeno, así que funciona también en la Luna.',
    experiment:
      'Al 5 % de empuje no puede con su peso. Ponlo al 10 % y sube despacio, pero cada vez acelera más: empuja lo mismo y, al gastar combustible, pesa menos.',
  },
  'motor.traction': {
    what: 'Un motor pequeño, rápido y de mucha tensión, como los que mueven un coche eléctrico. Va con la batería de coche.',
    steps: [
      'Colócalo en la plataforma de un coche, con una batería de coche al lado.',
      'Une con cables el + con el + y el − con el −, y sube a conducir.',
      'Fuera de un coche funciona como cualquier motor: mueve lo que le montes en el eje.',
    ],
    idea: 'La potencia es tensión por corriente. A 96 V hace falta ocho veces menos corriente que a 12 V, y los cables se calientan mucho menos.',
    experiment:
      'Ponte a 25 km/h y frena con la tecla de saltar: el cuadro pasa de «Ahora gasta» a «Recupera», y lo gastado baja.',
  },
  'fuel.can': {
    what: 'Una garrafa de gasolina para repostar los motores.',
    steps: [
      'Déjala a menos de 3 m de un motor y repóstalo desde el inspector, o mirándolo a pie con E cuando esté vacío.',
      'O selecciónala, pulsa C y únela al motor con una manguera: lo irá llenando sola.',
      'La mirilla ámbar enseña lo que le queda. Se rellena mirándola a pie con E o desde el inspector.',
      'Aléjalo del fuego: arde unos segundos y revienta en una bola que prende lo que alcanza, también otros bidones.',
      'Casi vacío es peor: queda vapor mezclado con aire, y explota al momento. Prueba con un 1 % y con un 100 %.',
    ],
    idea: 'Un litro de gasolina guarda unos 32 MJ de energía: tanta como 200 baterías de portátil de 45 Wh.',
    experiment:
      'Pon un motor con 0,001 L de gasolina, móntale una rueda y enciéndelo: se para enseguida. Únelo con una manguera a un bidón y sigue girando.',
  },
  'motor.electric': {
    what: 'Convierte electricidad en giro. Mueve ventiladores, coches, ascensores y casi cualquier máquina.',
    steps: [
      'Colócalo y monta en su punta un eje, una rueda o un engranaje.',
      'Elige en el inspector la velocidad y el par, que es la fuerza con la que gira. Con velocidad negativa va al revés.',
      'Sin cables funciona solo. Si lo conectas, pasa a depender del circuito: de serie es de 12 V.',
      'Pulsa «Poner en marcha», o E a pie.',
      'A más de 180 °C se le quema el barniz del hilo y se para. Deja que se enfríe y repáralo con E.',
    ],
    idea: 'Más tensión da más velocidad, y más carga pide más corriente. La potencia es par por velocidad: P = M · ω. Si algo lo hace girar, funciona al revés y genera corriente.',
    experiment:
      'Une dos motores con poleas y una correa. Deja el primero sin cables y conecta una bombilla al segundo: se enciende. Es lo que hace una central eléctrica.',
  },
};
