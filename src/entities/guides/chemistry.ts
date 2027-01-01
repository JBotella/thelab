import type { Guides } from './types';

const CONTENTS =
  'Elige en el inspector qué contiene, su concentración y cuánto hay al empezar. Un indicador le da color según el pH.';
const POUR =
  'Para volcarlo en otro, usa «Verter en…» y haz clic en él. A pie, con E lo coges, y con E mantenida sobre el otro lo viertes.';
const READ =
  'Selecciónalo para ver su pH, su temperatura y su volumen. Después de usarlo, «Dejar como al principio» lo devuelve a lo que traía.';

export const chemistry: Guides = {
  'chemistry.beaker': {
    what: 'El recipiente de todos los días en un laboratorio: para mezclar, calentar y ver reaccionar.',
    steps: [
      CONTENTS,
      POUR,
      READ,
      'En la estantería de química, coge con E un frasco de sólido; la rueda elige los gramos y E los echa. Al construir, con «Echar un sólido».',
      'Ponlo sobre el pie de una bureta o bajo un caño: lo que cae dentro se mezcla y reacciona.',
    ],
    idea: 'El pH mide la acidez: 7 es neutro, menos es ácido y más es básico. Cada punto supone diez veces más o menos acidez: pH = −log[H⁺].',
    experiment:
      'Pon ácido clorhídrico a 0,1 mol/L y mira el pH: 1. Con 0,01 será 2. El vinagre a 0,1 no baja de 2,9, porque es un ácido débil.',
  },
  'chemistry.erlenmeyer': {
    what: 'Un matraz cónico. La base ancha no vuelca y la boca estrecha evita salpicaduras al agitar. Es el de las valoraciones.',
    steps: [
      CONTENTS,
      'Colócalo bajo una bureta, con la boca justo debajo de la punta: lo que cae fuera no entra.',
      POUR,
      READ,
    ],
    idea: 'Como se estrecha hacia arriba, el nivel sube despacio al principio y deprisa al final, aunque el chorro sea siempre el mismo.',
    experiment:
      'Haz una valoración: ácido e indicador en el matraz, y sosa en la bureta. Cuando el color cambia de golpe hay tantos moles de una como del otro: C₁ · V₁ = C₂ · V₂.',
  },
  'chemistry.florence': {
    what: 'Un matraz redondo con la base plana. La bola reparte bien el calor: es el que se usa para hervir.',
    steps: ['Ponlo sobre una placa calefactora y enchúfala.', CONTENTS, POUR, READ],
    idea: 'Al hervir, todo el calor se gasta en pasar el agua a vapor. Por eso no pasa de 100 °C por mucho que sigas calentando.',
    experiment:
      'En la mesa de química, hierve sulfato de cobre a 0,05 mol/L hasta que quede la mitad. El azul se vuelve más intenso: se va el agua, pero el cobre se queda.',
  },
  'chemistry.tube': {
    what: 'Un tubo de vidrio para probar reacciones con muy poca cantidad.',
    steps: [CONTENTS, 'Tiene un pie ancho para sostenerse solo.', POUR, READ],
    idea: 'La concentración es la cantidad entre el volumen: C = n / V. Un tubo pequeño reacciona igual que un vaso grande, con menos gasto y menos riesgo.',
    experiment:
      'Pon en fila tres tubos con indicador universal: uno con vinagre, otro con agua y otro con sosa. Ya tienes tu propia escala de colores del pH.',
  },
  'chemistry.tub': {
    what: 'Un recipiente grande y ancho, para reacciones que en un vaso no cabrían o lo romperían.',
    steps: [
      CONTENTS,
      'Con «Echar un sólido» eliges cuál y cuántos gramos. A pie, mírala y pulsa E: eliges el líquido, el sólido y los gramos, y la empiezas de nuevo.',
      'Agranda el radio y el alto en el inspector: admite más agua y aguanta explosiones mayores.',
      READ,
    ],
    idea: 'Un metal alcalino le quita el hidrógeno al agua: 2 Na + 2 H₂O → 2 NaOH + H₂. Da tanto calor que el hidrógeno arde y, con bastante metal, explota.',
    experiment:
      'Echa 2 g de litio, de sodio y de potasio, cada uno en su cuba con agua. Los dos primeros burbujean; el potasio explota. Con 12 g de sodio también, y un vaso se rompería.',
  },
  'chemistry.balloon': {
    what: 'Una bolsa de goma muy fina. Con helio flota; vacía, sirve para recoger el gas que suelta una reacción.',
    steps: [
      'Elige de qué está lleno. Suéltalo con «Soltar el globo» o iniciando la simulación.',
      'Átale algo con una cuerda, o pégalo encima, para que lo levante. Seleccionado, dice cuántos gramos puede.',
      'Deshinchado, señala con él un tubo o un matraz: se pone en su boca y se hincha con el gas que salga.',
      'Revienta si se llena de más, contra la punta de un cono, con fuego o con un láser que no esté lejos.',
    ],
    idea: 'El aire lo empuja hacia arriba con lo que pesa el aire que aparta. Si el globo con su gas pesa menos, sube: es el principio de Arquímedes.',
    experiment:
      'Pon uno deshinchado en un tubo con vinagre a 0,3 mol/L, lleno al 60 %, y échale 20 g de bicarbonato: el CO₂ lo hincha. Con uno de 8 cm de radio, revienta.',
  },
  'chemistry.burette': {
    what: 'Un tubo con una llave que deja caer líquido poco a poco. Sirve para saber cuánto hace falta exactamente.',
    steps: [
      'Elige en el inspector lo que lleva dentro.',
      'Coloca un vaso o un matraz sobre su pie, bajo la punta.',
      'Ponla en marcha y abre la llave en el inspector o, a pie, con la rueda.',
      'Si le conectas cables, además necesita 12 V: así se puede automatizar.',
    ],
    idea: 'En una valoración se añade una sustancia conocida hasta neutralizar otra. Con lo gastado se calcula la concentración que no conocías: C₁ · V₁ = C₂ · V₂.',
    experiment:
      'Deja caer bicarbonato sobre vinagre: burbujea, porque suelta CO₂, y se enfría. Prueba después con sosa sobre sulfato de cobre: aparece un sólido azul claro.',
  },
  'chemistry.heater': {
    what: 'Una placa eléctrica para calentar lo que se le ponga encima: un recipiente o una pieza.',
    steps: [
      'Enchúfala: es de 230 V y va directa a la red.',
      'Pon encima un vaso o un matraz.',
      'También calienta metales. A pie, coge con E una pieza pequeña y suelta: la llevas con pinzas, y E la suelta donde miras, también dentro de un vaso.',
      'Cambia la potencia en el inspector. En una mesa, un vaso con 0,7 L tarda dos minutos y medio en hervir a 1500 W; fuera de ella los vasos son mucho mayores y tardan más.',
    ],
    idea: 'El calor necesario es Q = m · c · ΔT. Subir 1 °C un litro de agua cuesta unos 4180 julios.',
    experiment:
      'Calienta un vaso lleno al 20 % y después otro igual al 40 %. Con el doble de agua tarda más o menos el doble en subir los mismos grados.',
  },
  'chemistry.furnace': {
    what: 'Una cámara de fibra aislante con una resistencia. Con él se cuece la cerámica, se templa el acero y se quema una muestra para ver qué queda.',
    steps: [
      'Enchúfalo: es de 230 V. En el inspector eliges a qué temperatura se mantiene.',
      'A pie, E abre y cierra la puerta. Mirando adentro, E coge con las pinzas lo que hay, o deja lo que llevas.',
      'Ciérralo: con la puerta abierta el calor se escapa por la boca.',
      'Saca la pieza al rojo y métela en agua, o mira cómo pierde el color.',
    ],
    idea: 'Lo muy caliente irradia muchísimo: la energía crece con la cuarta potencia de su temperatura absoluta. Por eso cuesta tanto pasar de 800 a 1000 °C, y tan poco llegar a 200.',
    experiment:
      'Ponlo a 1000 °C y cierra la puerta: llega en unos minutos. Ahora ábrela: cae hasta unos 600 y de ahí no sube, aunque la resistencia no pare.',
  },
  'chemistry.crucible': {
    what: 'Un vaso de cerámica que aguanta 1800 °C. En él se funde el metal en las fundiciones y en los talleres de joyería.',
    steps: [
      'Mételo en el horno: vacío, a pie, se lleva con las pinzas.',
      'Echa dentro una pieza de metal que quepa por la boca y cierra el horno.',
      'Al fundirse toma la forma del crisol. Cógelo con las pinzas y viértelo en un molde, o deja que se enfríe y saca el lingote.',
      'Dos metales líquidos en el mismo crisol se mezclan: cobre y estaño dan bronce; cobre y zinc, latón; estaño y plomo, soldadura; oro y cobre, oro rosa.',
      'El estaño se funde a 232 °C, el plomo a 327, el aluminio a 660, el oro a 1064 y el cobre a 1085. El acero, a 1500: ese, solo con el soplete de acetileno.',
    ],
    idea: 'Fundir cuesta calor aunque la temperatura no suba: es el calor latente, Q = m · L. Se gasta en soltar los átomos de su sitio, y al solidificarse vuelve a salir.',
    experiment:
      'Funde un cubo de aluminio de 3 cm con el horno a 1000 °C y míralo con un termómetro: al llegar a 660 °C se para, y no sigue hasta estar todo líquido.',
  },
  'chemistry.mould': {
    what: 'Un hueco con la forma de una pieza, para llenarlo de metal líquido. Así se fabrican desde campanas hasta bloques de motor.',
    steps: [
      'Elige lo que sale, un lingote, un disco o un engranaje, y su tamaño.',
      'A pie, coge del horno el crisol con el metal líquido, mira el molde y pulsa E para verterlo. Lo que no cabe, rebosa y se pierde.',
      'Espera a que se enfríe y sácala con E: ya es una pieza de verdad, que puedes montar en una máquina.',
      'Si no se llena, sale solo un trozo: echa más metal en el crisol antes de verter.',
    ],
    idea: 'Lo que hace falta es el volumen del hueco por la densidad del metal: m = ρ · V. El mismo molde gasta más del triple de cobre que de aluminio.',
    experiment:
      'Funde juntos un cubo de cobre de 4 cm y otro de estaño de 2,5 cm, y viértelos en un molde de lingote: sale una pieza de bronce, que se funde a 950 °C y no a 1085.',
  },
  'chemistry.sketch-mould': {
    what: 'Un molde con el hueco que tú dibujas. Los talleres hacen así las piezas de repuesto que ya no se venden.',
    steps: [
      'Dibuja el contorno de la pieza en la hoja y elige su grosor. Los agujeros del dibujo también salen en el metal.',
      'Si ya tienes una pieza a medida, selecciónala y pulsa «Hacer su molde».',
      'El inspector dice cuánto metal hace falta para llenarlo.',
      'A pie, vierte en él el crisol con E. Cuando se enfríe, E saca la pieza.',
    ],
    idea: 'Un molde se puede usar muchas veces, y todas las piezas salen iguales: así se fabrica en serie. Lo que cuesta es hacer el molde, no cada pieza.',
    experiment:
      'Dibuja una L y llena su molde de estaño: sale una pieza a medida de estaño, con el mismo contorno y el mismo volumen que el hueco.',
  },
  'chemistry.ice': {
    what: 'Agua congelada, a 10 grados bajo cero. Se derrite sola, muy despacio, y deprisa en agua o sobre algo caliente.',
    steps: [
      'Mételo en un vaso con agua: flota, la enfría y se convierte en más agua.',
      'A pie, cógelo con las pinzas. Mientras construyes con todo parado no se derrite.',
      'También puedes hacer de hielo cualquier otra pieza: elígelo en «Material».',
    ],
    idea: 'Mientras quede hielo, el agua no baja de 0 °C ni el hielo sube de ahí: todo el calor se va en derretirlo. Cuesta tanto como calentar esa misma agua hasta 80 °C.',
    experiment:
      'Echa un cubito en un vaso con agua y mide con una sonda: la enfría unas cuatro veces más que el mismo peso de agua a 0 °C.',
  },
  'chemistry.torch': {
    what: 'Una llama a chorro para calentar un punto muy deprisa. Lo usan fontaneros, joyeros y soldadores.',
    steps: [
      'Pon lo que quieras calentar delante de la boquilla, a menos de un palmo.',
      'A pie, E lo enciende y lo apaga. También puedes acercar una pieza a la llama con las pinzas.',
      'Para llevarlo en la mano, míralo y haz clic, o coge con E el de la mesa de química. Mantén el clic para dar llama donde miras, y E lo devuelve a su sitio.',
      'Con él en la mano se lee a qué apuntas y a cuántos grados está.',
      'Prende la madera y el papel, revienta los globos y estropea motores, baterías y electrónica: aparta lo que no quieras quemar.',
      'Elige el gas: el acetileno lleva su propio oxígeno, da una llama de 3100 °C y arde hasta en la Luna.',
      'Para cortar, pasa despacio la llama de acetileno por una chapa de acero, de lado a lado. El propano solo puede con metales que funden antes, como el estaño.',
      'Para soldar, deja la llama quieta donde se tocan dos piezas de metal hasta que salte la chispa y quede el cordón. Al volver a construir, todo está como antes.',
    ],
    idea: 'No es lo mismo temperatura que calor. La llama siempre está igual de caliente, pero lo que sube una pieza depende de su masa: ΔT = Q / (m · c).',
    experiment:
      'Calienta un cubo de acero de 3 cm y otro de 10 cm. En un par de minutos el pequeño está al rojo y el grande apenas quema: tiene 37 veces más masa. Con acetileno, parte en dos una plancha de 5 mm.',
  },
  'chemistry.extinguisher': {
    what: 'Apaga lo que arde. Hay uno en cada pasillo, y no todos valen para todo: depende de lo que se queme.',
    steps: [
      'A pie, coge con E uno de la mesa de química o el que hayas puesto. Mantén el clic para echarlo donde miras, y E lo deja.',
      'Acércate: el de CO₂ llega a 2,5 m y el de agua a 4. Hay que insistir un segundo.',
      'El CO₂ sirve para todo, también para la gasolina, pero apenas enfría: la madera con brasas puede volver a arder.',
      'El agua apaga la madera del todo, y enfría lo que quema para poder repararlo. Nunca la eches sobre gasolina.',
      'Tampoco la eches a un aparato enchufado: a 230 V se cortocircuita y salta el enchufe, que no aguanta rearmado hasta que se seca.',
    ],
    idea: 'Un fuego necesita combustible, aire y calor. El CO₂ le quita el aire; el agua, el calor. La gasolina flota en el agua, que hierve de golpe y la lanza ardiendo.',
    experiment:
      'Prende dos cubos de madera y espera a que ardan bien. Apaga uno con CO₂ y otro con agua: al cabo de unos segundos, el del CO₂ vuelve a arder.',
  },
  'chemistry.ph-probe': {
    what: 'Mide la acidez de un líquido y avisa al llegar al valor elegido. Se usa en piscinas, acuarios y fábricas.',
    steps: [
      'Colócala de modo que la punta quede dentro de un recipiente.',
      'Elige el pH a partir del cual conduce.',
      'Sus bornes son un contacto: llévalos a un relé o a un microcontrolador.',
    ],
    idea: 'Cerca del punto neutro, una sola gota cambia mucho el pH. Por eso una máquina que mide sin parar acierta más que el ojo.',
    experiment:
      'Haz una valoración que se detenga sola: la sonda, a pH 7, activa un relé, y la bureta se alimenta por su contacto cerrado en reposo.',
  },
  'chemistry.thermometer': {
    what: 'Mide la temperatura de lo que toca su punta: un líquido, una pieza o el aire. Es el de la cocina y el de los laboratorios.',
    steps: [
      'Colócalo con la punta dentro de un líquido o apoyada en una pieza.',
      'Tarda en marcar: es su propia punta la que se tiene que calentar. En «Tiempo de respuesta» eliges cuánto.',
      'El digital llega a 300 °C. Para más, elige el termopar, que aguanta 1250.',
      'A pie, coge uno con E en la mesa de química y mira de cerca lo que quieras medir.',
    ],
    idea: 'Dos cuerpos que se tocan acaban a la misma temperatura: es el equilibrio térmico. El termómetro solo sabe la suya, y por eso hay que esperar.',
    experiment:
      'Mete la punta en un vaso sobre una placa encendida: mientras el agua se calienta, marca siempre algo menos de lo que hay. Apágala y la alcanzará.',
  },
  'chemistry.thermostat': {
    what: 'Mide la temperatura y avisa al llegar a la elegida. Lo llevan el horno, la nevera y la calefacción.',
    steps: [
      'Colócalo de modo que la punta quede dentro de un recipiente.',
      'Elige la temperatura a partir de la cual conduce.',
      'Úsalo con un relé para cortar la corriente de la placa.',
    ],
    idea: 'Medir, comparar y corregir, una y otra vez: eso es un control con realimentación, la base de toda la automatización.',
    experiment:
      'Mantén el agua a 60 °C: el termostato activa la bobina de un relé, y la placa se alimenta por su contacto cerrado en reposo. La temperatura se queda rondando ese valor.',
  },
};
