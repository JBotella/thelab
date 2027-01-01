# THE LAB

Sandbox 3D de construcción, ingeniería y experimentación. Construye, experimenta y descubre.

## Jugar y desarrollar

| Qué                                         | Cómo                                                       |
| ------------------------------------------- | ---------------------------------------------------------- |
| Jugar, en una sola ventana                  | doble clic en `TheLab.vbs` (recompila solo si hay cambios) |
| Jugar en modo desarrollo                    | doble clic en `jugar.bat`, o `npm run dev`                 |
| Crear las versiones de Windows, Mac y Linux | doble clic en `crear-versiones.bat`                        |
| Crear solo una                              | `npm run package:win`, `package:mac`, `package:linux`      |
| Comprobarlo todo (lint, tests, compilación) | `npm run check`                                            |

Necesita Node.js 22.2 o más nuevo. Las versiones se guardan en `release/` y no necesitan instalar
nada: abren el juego en una ventana propia de Chrome o Edge. El `.exe` solo se puede crear desde
Windows; las otras dos, desde cualquier sistema. El número de versión sale de `package.json`.

`node_modules/`, `dist/` y `release/` se regeneran y se pueden borrar (`npm ci` recupera la primera).

## Controles

Las teclas de esta página son las de entrada: en **Configuración → Teclas** se cambian, y las fichas, las lecciones y
los botones pasan a nombrar las nuevas.

**Tab** cambia entre explorar y construir. **F2** hace una foto del laboratorio, sin botones ni
paneles. **B** vuelve al instante a la entrada de la nave, se esté donde se esté; el coche se queda donde
estaba. **F3** muestra el rendimiento y **Esc** pausa.

**Explorar:** WASD para moverse, ratón para mirar, Espacio para saltar y Mayús para correr.
**E** acciona lo que se tiene delante: un interruptor, una máquina o la persiana. La **rueda** gira los
reguladores de tensión (con Mayús, de 10 en 10). En cualquier otro sitio, la rueda acerca la vista hasta 8 aumentos, y pulsarla la devuelve a lo normal. **H** enseña la ficha de la pieza que se mira.

**Construir:**

| Acción                                 | Control                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Orbitar, desplazar, acercar            | como en SketchUp: rueda pulsada, con Mayús (o con el botón izquierdo), y girar la rueda; doble clic con ella centra                                                                                                                                                                                                                  |
| Volar, bajar y subir                   | WASD, Q y E (con Mayús, más rápido)                                                                                                                                                                                                                                                                                                  |
| Mirar alrededor                        | arrastrar con el botón derecho                                                                                                                                                                                                                                                                                                       |
| Menú de una pieza                      | clic derecho                                                                                                                                                                                                                                                                                                                         |
| Encuadrar la selección                 | F                                                                                                                                                                                                                                                                                                                                    |
| Colocar una pieza                      | arrastrarla desde la biblioteca, o elegirla y hacer clic; con Mayús se colocan varias; R la gira antes. Las que tienen pantalla o mandos te los enseñan, y las que apuntan a algún lado (cañón, cronógrafo, medidor de distancia…) llevan la pantalla por los dos lados. Todas están retroiluminadas: se leen con las luces apagadas |
| Hotbar                                 | teclas 1 a 9; se arrastra un componente a un hueco para cambiarlo y clic derecho lo vacía                                                                                                                                                                                                                                            |
| Seleccionar                            | clic; Ctrl añade, Mayús alterna y las dos quitan                                                                                                                                                                                                                                                                                     |
| Seleccionar varias                     | recuadro desde un sitio vacío: hacia la derecha elige lo que contiene; hacia la izquierda, lo que toca                                                                                                                                                                                                                               |
| Mover una pieza ya puesta              | arrastrarla con el ratón hasta donde se quiera; se lleva lo que tenga montado                                                                                                                                                                                                                                                        |
| Mover, rotar, escalar                  | G, R, T (V vuelve a seleccionar)                                                                                                                                                                                                                                                                                                     |
| Unir dos piezas                        | U, se elige el tipo de unión y se pulsan los dos puntos                                                                                                                                                                                                                                                                              |
| Tender un cable                        | C, y se pulsan los dos bornes                                                                                                                                                                                                                                                                                                        |
| Seleccionar un mecanismo entero        | doble clic                                                                                                                                                                                                                                                                                                                           |
| Activar o quitar el ajuste             | X                                                                                                                                                                                                                                                                                                                                    |
| Activar o quitar el imán de engranajes | M                                                                                                                                                                                                                                                                                                                                    |
| Ejes del gizmo: mundo o pieza          | L                                                                                                                                                                                                                                                                                                                                    |
| Copiar, cortar, pegar                  | Ctrl+C, Ctrl+X, Ctrl+V: la copia sigue al ratón y se coloca con un clic                                                                                                                                                                                                                                                              |
| Duplicar, eliminar                     | Ctrl+D, Supr                                                                                                                                                                                                                                                                                                                         |
| Deshacer, rehacer                      | Ctrl+Z, Ctrl+Y                                                                                                                                                                                                                                                                                                                       |
| Ficha del componente                   | H, o parar el ratón sobre él en la biblioteca                                                                                                                                                                                                                                                                                        |
| Guardar ya                             | Ctrl+S o el botón «Guardar»                                                                                                                                                                                                                                                                                                          |
| Ajustar un número                      | flechas arriba y abajo: cambian la cifra donde está el cursor                                                                                                                                                                                                                                                                        |

**Simular** (al construir y a pie):

| Acción                       | Control |
| ---------------------------- | ------- |
| Iniciar o pausar             | P       |
| Detener y volver a construir | O       |
| Reiniciar desde el principio | I       |

Las piezas solo se editan con la simulación detenida. Las marcadas como «Fija» en el inspector no
se mueven. A pie se pueden empujar las piezas ligeras.

## Aprender

En la portada, **Lecciones** reúne 76 lecciones guiadas, paso a paso, de mecánica (caída libre, resistencia del aire, rozamiento, péndulo,
engranajes, cónicos, correas, atascos, palanca, muelle, polipasto, servo, motor de gasolina, los cuatro tiempos, lo que gasta un coche, un cohete, el centro de gravedad, la inercia y la barrera del sonido), electricidad (circuito, LED, fusible, corriente alterna y rectificado, sol, viento, un aerogenerador que sigue al viento una casa con su cuadro dos centrales y una batería de agua), automatización
(puerta automática y microcontrolador), óptica (espejo, lente y prisma), fluidos (vasos comunicantes, bomba, cilindro hidráulico, flotación, contrapeso de agua y central hidroeléctrica) y química (neutralizar,
hervir, reactividad de los metales, un globo que se hincha con una reacción, calorimetría, fundir y colar un engranaje, y qué extintor va con cada fuego), y astronomía (órbitas, la ley de Kepler, velocidad de escape, fases de la Luna y qué telescopio comprar). Al final hay seis **retos** sin pasos: un problema, sus condiciones a la vista con lo que
llevas conseguido, y muchas soluciones (dos esquinas, diez vueltas por minuto, carguero de acero, luz con brisa, un día entero con luz y subir
gastando poco). El juego comprueba solo cada paso, da pistas si se piden y explica lo que acaba de pasar. Cada lección tiene su
propio laboratorio: no toca los demás, se puede dejar a medias y se puede empezar de nuevo. A pie, las preguntas se responden
con las teclas 1 a 3.

Cada componente tiene una **ficha** con qué es y para qué sirve, cómo se usa, la idea científica que hay detrás y un
experimento que probar. Aparece al parar el ratón sobre él en la biblioteca. Con H, o con «Qué es y cómo se usa» en el
inspector, se queda abierta y cambia según lo que se elija. A pie, H enseña la de la pieza que se mira.

## Si un mecanismo se atasca

Cuando un motor no puede con su mecanismo, el juego busca la causa y la explica: marca en rojo **las piezas que se rozan**,
con el punto exacto, o **las correas y engranajes que se contradicen** porque piden velocidades o sentidos distintos a un
mismo eje. También avisa si **un cilindro hidráulico no puede con su carga**, y con cuánta fuerza empuja. El aviso sigue ahí al detener la simulación, hasta que se cambia algo de lo señalado.

## Reutilizar construcciones

Selecciona unas piezas (doble clic elige todo el mecanismo) y pulsa **«Guardar construcción»**, en el botón derecho o en el
inspector. Se guardan con sus medidas, uniones, mandos y programas en **Mis construcciones**, el último apartado de la
biblioteca, y sirven en cualquier laboratorio. Se colocan como un componente: con un clic, arrastrando o desde un hueco de
la barra de abajo. En una mesa, el material de laboratorio y los aparatos salen de su tamaño de verdad (un vaso de 16 cm, un horno de 44), y las máquinas, a escala 1:5. Fuera de ella, todo sale a tamaño normal. Si un laboratorio antiguo tiene material a 1:5 en las mesas, la barra de arriba muestra **«Tamaño real»**: lo agranda donde está, y se puede deshacer.

Las uniones con piezas que no estaban seleccionadas no se guardan.

## El laboratorio

- **Un solo edificio.** En la zona diáfana está la mecánica, con las mesas de taller y de precisión a la derecha. Por sus puertas se pasa a **electrónica**, **química** y **física**, enfrente, y al **almacén**, a la derecha, que ocupa todo ese lado. El altillo queda a la izquierda. La sala de física no tiene ventanas, para ver bien los rayos de luz, y lleva en la pared una regla de 4 m. Lo que tuvieras en las mesas de antes se traslada solo.
- **Segunda planta.** Encima de los laboratorios y del almacén, abierta a la nave y con barandilla. Se llega por la escalera del altillo, que sigue subiendo por la misma pared. Las mesas con experimentos van contra la pared del fondo, entre las ventanas, cada una con su nombre encima. Tiene sus propias luces.
- **Mesa de órbitas.** En Astronomía hay una mesa, estrellas, planetas y lunas. Pon encima los astros y enciéndela: se atraen de verdad, dan vueltas, chocan o se escapan según su masa, su distancia y su velocidad. Al seleccionar uno se ven su año, su velocidad y la forma de su órbita. La Tierra tarda 365 días.
- **Reloj del laboratorio.** Al explorar se ven arriba a la izquierda la hora, la fecha y el sitio donde está. La ciudad se elige con el buscador, en Configuración → Clima.
- **Planetario.** El edificio redondo al oeste del patio. En la cúpula se ven las 5.044 estrellas que se distinguen a simple vista, las 88 constelaciones con su nombre, el Sol, la Luna con su fase y los cinco planetas, cada cosa donde está de verdad en esa fecha. Un buscador de ciudades pone el sitio y su hora oficial: con internet encuentra cualquiera (Open-Meteo, datos de GeoNames); sin él, las capitales de provincia y las más conocidas. Los eclipses se ven como desde allí, y se puede ir al próximo: de Sol, con el cielo que se apaga, el anillo de diamante y la corona; de Luna, roja en la sombra de la Tierra. Los cálculos son de [astronomy-engine](https://github.com/cosinekitty/astronomy) (licencia MIT). Se puede ver el cielo de ahora mismo, que sigue al reloj, y a qué hora sale y se pone el Sol. Una pantalla en la mesa de mandos dice la ciudad, sus coordenadas, la fecha y la hora; al usarla se eligen. El botón AHORA pone el cielo de este momento. Con zoom salen más nombres: Urano, Neptuno, 211 estrellas y 41 galaxias, nebulosas y cúmulos con su distancia. El buscador del cielo, en el mismo panel, lleva la vista hasta cualquiera de ellos, lo marca y, si ahora no se ve, va a la hora en que se ve mejor. También se acelera la noche y se quitan las figuras o la atmósfera. También en Configuración, «Planetario». Con un astro de la mesa de órbitas en marcha, «Ver el cielo desde aquí» lleva a la cúpula y proyecta lo que se vería desde él: Júpiter desde Ío, o la Tierra desde la Luna, a su tamaño y con su fase.
- **Telescopio.** En su plataforma, al sur del planetario para que la cúpula no tape lo que se mira, y con su misma ciudad y su misma hora. Se mira con E: la Luna con las sombras de sus cráteres, las fases de Venus, las cuatro lunas de Júpiter y sus sombras, los anillos de Saturno con la inclinación de esa fecha y seis de sus lunas, con Titán, el Sol con filtro, Plutón como un punto que se mueve de una noche a otra (y, de cerca, como lo vio la sonda New Horizons), estrellas que son dos y 41 galaxias, nebulosas y cúmulos. En modo simple, de 50 a 2.500 aumentos; en «Mi telescopio» se monta uno con los datos de su caja (refractor, Newton, Schmidt-Cassegrain o Maksutov; abertura, focal, ocular, Barlow, aire y cielo) y se ve como se vería por él. En los dos, con el tiempo parado, acelerado o el de ahora. Las posiciones, los tamaños y las caras que se ven son las de verdad. Fotos: Digitized Sky Survey, Pan-STARRS y 2MASS, servidas por el CDS de Estrasburgo; relieve de la Luna: NASA. Los detalles, en `public/licencias/telescopio.txt`.
- **Esfera celeste.** Pieza de la categoría Astronomía: el cielo visto por fuera, con su ecuador, la eclíptica y el horizonte. Gira con la hora, el día y la latitud. El catálogo es de [d3-celestial](https://github.com/ofrohn/d3-celestial), con licencia BSD: `public/licencias/estrellas.txt`.
- **Sala de astronomía.** En el edificio de Astronomía, entre el planetario y Grandes ensayos. En la pared hay un botón por sistema: planetas interiores con la Luna, sistema solar completo con el cometa Halley, la Tierra y la Luna, Marte, Júpiter y Saturno con sus lunas, y una estrella doble. Los planetas llevan el mapa de su superficie, de [Solar System Scope](https://www.solarsystemscope.com/textures/) con datos de la NASA (licencia CC BY 4.0). Con E aparece en la mesa, ya en marcha, y con Mayús y la rueda sobre la mesa se acelera o se detiene el tiempo; la rueda sola acerca la vista. Al construir, los mismos sistemas están en el inspector de la mesa, donde también se ven los astros a escala real. De una luna se leen su fase y sus eclipses.
- **Vigas carril.** De las vigas naranjas que cruzan la nave a 5 m se cuelgan carros y polipastos.
- **Camino.** Un camino asfaltado de 10 m de ancho rodea el edificio y sale al patio por los dos lados: se puede recorrer a pie o en coche.
- **Puerta y carretera.** Al fondo del patio, a continuación del camino, una puerta corredera de alambrada de 10 m da al exterior. Se abre sola al acercarse conduciendo y se cierra detrás; a pie, con E desde ella o desde sus mandos (o con doble clic al construir), y así se queda como se la deje. Fuera hay campo abierto y una recta de 2 km, con hitos cada 50 m, carteles cada 250 y sitio al final para dar la vuelta. En ella hay **un kilómetro cronometrado**, con pórticos de salida, 400 m y meta: el tiempo arranca y se para solo al cruzar las líneas, y el panel da los segundos, el 0 a 100 km/h si se sale parado, y la velocidad punta. Las **mejores marcas** de cada coche se guardan en este equipo, aparte las de salida parada y las de lanzada: se ven al llegar a la salida y, al construir, con el coche seleccionado, donde también se borran. Al salir por la puerta, a la derecha, un camino lleva a la **pista de saltos**: 250 m de carrera, una rampa de 6 m de alto y 500 m para caer, con la distancia pintada en el suelo. Mide lo largo, lo alto, el tiempo en el aire y la velocidad de salida, y guarda el salto más largo de cada coche si cae de pie y no lleva alas.
- **Persiana y patio.** La persiana se abre desde ella o desde su caja de mandos: con E a pie, o con doble clic al construir. Da a un patio con una pista medida, rampas, baches, escalones, un muro de choque
  y otra zona de construcción. A la derecha está el campo de renovables, con 16 × 26 m despejados y cimientos para placas
  y aspas. Si al cerrarse encuentra algo debajo, vuelve a subir.
- **Nada se mete dentro de nada.** Una pieza no puede ocupar el sitio de otra ni el del escenario: al colocarla, la
  vista previa sale en rojo; al arrastrarla, se queda en el último sitio libre. Sí se tocan, se apoyan y engranan.
- **Almacén.** Las estanterías de su sala guardan tus construcciones: a pie, míralas y pulsa E para abrir la
  biblioteca por «Mis construcciones».
- **Reactivos.** En la balda de abajo de la estantería de química hay un frasco de cada reactivo con su rótulo: míralo
  y pulsa E para dejar un vaso de él en la mesa, en el primer hueco libre.
- **Experimentos con la tabla periódica.** En la estantería hay cinc, magnesio, sodio y cobre. Echa ácido
  clorhídrico sobre el cinc o el magnesio: burbujean hidrógeno y se calientan, el magnesio más deprisa (la serie de
  reactividad); el cobre no reacciona. El sodio reacciona con el agua sola y la deja muy básica. El cinc en
  sulfato de cobre se cubre de cobre. En la ficha de los elementos que tiñen la llama, «Probar en el mechero» (o F a
  pie) pone una sal suya en la llama del mechero de la mesa de química.
- **Mesas de trabajo.** Hay siete: precisión y taller en la nave, una en física, y dos en química y en electrónica. Lo que se coloca en ellas mide cinco
  veces menos, y la cuadrícula también. Después se puede cambiar el tamaño, como el de cualquier pieza.

## Mecánica

- **Se monta sola.** Basta con acercarla: se pone azul cuando va a montarse. Un engranaje, una rueda o una polea se ensarta en el eje donde se coloca y queda
  accionado si se pone sobre un motor. En cualquier otra superficie gira sobre ella.
- **Imán de engranajes** (botón Imán o tecla M; de entrada, desactivado). Activado, al acercar un engranaje a otro se coloca
  solo y adapta sus dientes, y al cambiar el tamaño de uno los demás lo siguen. Desactivado, se queda donde lo dejas.
- **Los engranajes se mueven si se tocan.** Si los dientes se tocan,
  se mueven, aunque no estén justo a la misma altura. Si el encaje no es bueno, el inspector dice por qué y lo arregla
  con «Encajar».
- **Engranajes cónicos** para girar en ángulo recto: un cónico en un eje de pie y otro en un eje tumbado que apunte
  hacia él. Al ensartarlo, se desliza por el eje hasta que los dientes se tocan.
- **Varias piezas en un eje** se ponen una junto a otra, nunca fuera. Si no caben, se ve en rojo.
- **Correas:** selecciona una polea, pulsa C y pulsa la otra. Si están a distinta altura, una se desliza por su eje.
- **Cuerdas, poleas, tambor y gancho.** Con la unión Cuerda se pulsa donde se ata (o un tambor, para que se enrolle
  al girar), las poleas por las que pasa y donde acaba. La tensión es la misma en toda la cuerda: si la carga cuelga de
  varios tramos, como en un polipasto, cada uno aguanta una parte. El inspector la muestra mientras funciona, y la cuerda
  se pone roja al acercarse a su carga de rotura, y se rompe si la pasa. El gancho agarra lo que toca con el pestillo
  cerrado y lo suelta al abrirlo (E). En el patio hay una grúa montada para probarlo.
- **Carro de viga.** Se coloca debajo de una viga (las naranjas que cruzan la nave o las del altillo) y,
  con E, corre a lo largo de ella hasta su final. De él se cuelga un gancho con una cuerda, o se le suelda un motor con
  un tambor para subir y bajar la carga: junto a la sala de electrónica hay un polipasto de techo montado.
- **Piezas a medida:** «Pieza a medida», en Construcción, abre una hoja donde se dibuja un contorno con la medida de cada lado, se taladran agujeros y se elige el grosor. La pieza pesa, choca, flota y deja pasar cosas por sus agujeros como
  Los lados se curvan, las esquinas se redondean y un agujero puede ser «para un eje»: así se hacen levas, manivelas y bielas. Se retoca con «Cambiar el dibujo» y se guarda con «Guardar construcción».
- **Torno:** «Pieza torneada» hace dar una vuelta a media silueta: ruedas, poleas, copas, neumáticos o peonzas, sueltas o para montar en un eje.
- **Girar con precisión** (tecla R): la pieza sigue al ratón por el anillo, y cuanto más lejos del centro, más fino. El ajuste llega a 0,1°, y con Mayús gira de grado en grado. Abajo se lee lo girado.
- **Uniones** (tecla U): soldadura, bisagra, corredera, rótula, muelle, correa y cuerda. Se pulsa primero la
  pieza que se mueve y después la que la sujeta. Se ajustan y se quitan en el inspector.
- **Topes en la bisagra:** en el inspector, hasta dónde puede girar hacia atrás y hacia delante. Para puertas, palancas
  y brazos que no deben dar la vuelta.
- **Servo:** un motor que gira hasta un ángulo, de −90° a 90°, y lo sostiene con su par. Lo que se monta en su eje
  sigue al mando: la rueda a pie, o el inspector. Para brazos articulados y pinzas.
- **Viento:** se elige en «Clima y luces». Sopla en el patio, y en la nave solo por la persiana abierta. Empuja lo que es ligero y gira las aspas; montadas en un motor, dan corriente.
- **Motor de gasolina:** con acelerador, depósito a la vista y consumo. Se reposta de un bidón cercano, o solo con una manguera; apagarlo no lo llena. Parado tiene menos fuerza que a media velocidad, echa CO₂
  y, sin gasolina o sin aire (en la Luna), no funciona. El arranque y el embrague no se simulan.
- **Coche:** viene sin motor. En la plataforma de detrás se coloca uno de gasolina, o uno eléctrico con su batería y dos cables, o los dos. Se sube y se baja con E, y se conduce con las teclas de andar. No tiene velocidad máxima: cambia de marcha solo y corre lo que le permitan la potencia de su motor y el aire. Las rpm del motor de gasolina las manda el acelerador: a fondo sube a las que se le hayan puesto, y al soltarlo baja al ralentí en un segundo, aunque el coche siga rodando. Suena a sus rpm de verdad. Los faros se encienden solos de noche o con lluvia, y con L a mano. Al parar su motor se queda donde está, y ahí mismo se le pueden cambiar los parámetros. En el modo construir también se apaga solo al quitarle una unión o al usar con él Mover, Girar o Escalar. Tiene suspensión, derrapa y vuelca si se le exige. El cuadro da velocidad, rpm y consumo; el eléctrico recupera energía al frenar. Lo que se coloca encima queda sujeto, y su peso se nota. En los laboratorios nuevos espera en la pista del patio.
- **Láser que quema:** se le elige la potencia, de un puntero de 5 mW a 1000 W por rayo. Deja marcas negras y prende la madera, el cartón, el papel y la espuma; el fuego pasa a lo que toca. El haz se abre con la distancia, así que de lejos calienta menos, y una lente lo concentra. Seleccionado, dice el ancho de la mancha y los grados que alcanza lo que toca. Al construir con todo parado no quema nada.
- **Medir temperaturas:** cualquier pieza se calienta con un láser, y también encima de una placa. Se mide con dos termómetros:
  - **Láser (infrarrojos):** de lejos y sin tocar. Hace la media de un círculo que crece con la distancia, marca de menos en el metal pulido si no se le ajusta la emisividad, y no ve a través del vidrio.
  - **Sonda:** mide el líquido o la pieza que toca, y tarda en alcanzarla. Digital, hasta 300 °C, o termopar, hasta 1250 °C.
  - Los dos dibujan la gráfica de todo el experimento, y a pie se cogen con E en la mesa de química para llevarlos en la mano.
- **Calorimetría:** el calor pasa entre las piezas que se tocan y al líquido que las rodea, sin perderse por el camino. A pie, E coge con unas pinzas una pieza pequeña y suelta, y la suelta donde se mira, también dentro de un vaso. Un metal muy caliente se ve al rojo, y al caer al agua suelta vapor.
- **Horno de mufla:** eléctrico, con termostato hasta 1200 °C y puerta. A pie, E la abre y la cierra, y las piezas entran y salen con las pinzas. Abierto, el calor se escapa por la boca y no llega a su temperatura.
- **Cortar y soldar:** con acetileno, la llama corta chapas y barras rectas de acero de hasta 3 cm por donde pasa, y lo que queda suelto cae; cuanto más gruesa, más despacio. Los demás metales se cortan si la llama llega a fundirlos ahí. Quieta donde se tocan dos piezas de metal, las suelda. Al volver a construir, todo queda como estaba. Lección: «Partir el acero con fuego».
- **Mancha del soplete:** donde da la llama, la pieza sube mucho antes que el resto y se ve al rojo; una chapa, en segundos. El acetileno concentra más el calor que el propano. El termómetro marca más en la mancha, y en agua no se forma.
- **Soplete:** calienta, prende o revienta lo que alcanza su llama, también lo que se le acerca con las pinzas. De propano, a 1950 °C, o de acetileno con oxígeno, a 3100 °C, que arde sin aire. También se lleva en la mano: con E el de la mesa de química, o con un clic el que se mira. Da llama donde se mira mientras se mantiene el clic, y E lo devuelve a su sitio. Junto al punto de mira se lee a qué se apunta y a cuántos grados está, también el líquido de un recipiente.
- **Hielo:** sale a −10 °C, flota y enfría el agua en la que se derrite; fuera de un vaso deja un charco. Con todo parado, al construir, no se derrite.
- **Fundir metales:** estaño, plomo, aluminio, oro, cobre y acero, cada uno a su temperatura, que no sube hasta que se ha fundido todo. En un crisol toman su forma; fuera, se extienden. Al enfriarse queda un lingote que se coge con las pinzas. Las máquinas no se funden, pero se estropean.
- **Averías por calor:** un motor eléctrico aguanta 180 °C; uno de gasolina, 250; una batería, 130, y la electrónica, unos 125 o 150. Al pasarse echan humo y dejan de funcionar. Se reparan con E o en el inspector cuando se han enfriado.
- **Aleaciones:** dos metales líquidos en el mismo crisol se mezclan. Salen bronce, latón, soldadura de estaño y oro rosa, cada uno con su color, su densidad y su punto de fusión. En otras proporciones queda el metal del que más hay.
- **Moldes:** de lingote, disco o engranaje, a la medida que se pida. A pie, el crisol se coge con las pinzas y se vierte con E; lo que no cabe, rebosa. Lleno y frío, E saca una pieza de verdad, que se guarda con el laboratorio y sirve para construir. El **molde a medida** se dibuja, con agujeros si hacen falta, y cualquier pieza a medida tiene en el inspector «Hacer su molde».
- **Globos:** de helio, hidrógeno, aire o CO₂. Los ligeros flotan y levantan lo que se les ate. Deshinchado, se pone en la boca de un tubo o un matraz y se hincha con el gas de la reacción. Revientan llenos de más, con una punta, con fuego o con un láser; a uno rojo le cuesta más con luz roja. Los de hidrógeno explotan.
- **Metales alcalinos en agua:** litio, sodio, potasio y cesio, con los gramos que se elijan. Con pocos, burbujean; con más, arden y explotan, y el recipiente puede romperse: los grandes, como la cuba, aguantan más. La onda empuja lo que hay cerca. Lo roto, reventado o quemado vuelve entero al construir, al detener o al reiniciar.
- **Fuego y gasolina:** un bidón prende con una llama o un láser, arde unos segundos y revienta en una bola de fuego que prende lo que alcanza. Casi vacío, su vapor explota al momento; seco o sin aire, no arde. El fuego en la tobera de un cohete lo enciende, y ya no se apaga. Su chorro prende o calienta lo que tiene detrás. El depósito de un motor aguanta más; si revienta, el motor se queda averiado y sin gasolina.
- **Extintor:** se coge con E, de la mesa de química o uno que se haya puesto, y se echa manteniendo el clic. El de CO₂ apaga todo, pero la madera con brasas puede volver a arder; el de agua enfría, y sobre gasolina provoca una llamarada. Un aparato con más de 50 V que se moja se cortocircuita, y su enchufe salta hasta que se seca; a 12 V sigue funcionando. También mojan un chorro que le caiga encima y la lluvia, si no tiene un tejado; las dos cosas apagan fuegos y enfrían. Los vasos, depósitos, piscinas y barcos que estén en el patio sin techo recogen la lluvia, y en un minuto entra lo de una hora. Los aparatos eléctricos arden si el calor ya los ha estropeado.
- **Motor a reacción:** toma el aire de fuera y gasta doce veces menos que un cohete, pero tarda en coger vueltas y sin aire no funciona. Vale para coches, aviones y vagonetas.
- **Cohete:** empuja hacia donde apunta hasta que se le acaba el combustible, y funciona también sin aire. De pie en el suelo, despega al ponerlo en marcha; en el coche va detrás y se enciende con F al conducir; soldado a cualquier construcción, la hace volar. Al pararlo se rellena.
- **Volar:** al coche se le ponen unas alas y un motor de hélice, o cohetes. Despega solo al coger velocidad; en el aire, Espacio sube el morro, Mayús lo baja, A y D inclinan y giran, y sin tocar nada mantiene la altura. Si se levanta demasiado el morro, el ala entra en pérdida. El cuadro da la altura y lo que sube o baja.
- **Drones:** cuatro o más rotores eléctricos, una controladora de vuelo y una batería, soldados a un armazón. La controladora encuentra sola los rotores y reparte la fuerza para que no vuelque; al soltar las teclas se queda quieto, también con viento o con la carga a un lado. Se pilota con E mirándolo, o con un mando a distancia: desde fuera o desde el propio dron, con ayuda o en manual. Con cuatro rotores, si falla uno cae; con seis, aguanta. En «Mis construcciones» hay dos ya montados: uno pequeño y uno de carga con gancho.
- **Motor de hélice:** también vale suelto. Mirando hacia arriba levanta lo que lleve soldado, y lo hace girar al revés que la hélice, salvo que haya otro que gire al contrario.
- **Paracaídas:** se abre solo al caer, o con su mando; en el coche, con Q al conducir.
- **Motor por dentro:** transparente y lento, con cigüeñal, biela, pistón y válvulas a la vista. Dice en cuál de los cuatro tiempos está y mueve lo que lleve en el eje.
- **Nada flota si no está anclado.** Una pieza que gira sobre el suelo o una superficie se suelta si se gira o se
  levanta, y cae al simular. Para que se quede en el aire hay que anclarla.
- **Solo se pone en marcha lo que es una máquina:** algo con motor, corriente, agua o una unión que se mueva. Un vaso o una viga no lo ofrecen. El menú del botón derecho da a cada pieza lo suyo: encender un interruptor, verter un recipiente en otro, repostar o conectar.
- **Cada máquina se enciende aparte.** «Iniciar» pone en marcha el tiempo: caen las cosas, corre el agua y pasa la
  corriente, pero los motores sin cables esperan. Con E a pie, o «Poner en marcha» en el inspector, se enciende un
  mecanismo, también sin iniciar la simulación, y sigue así al volver a abrir el laboratorio. En las lecciones, iniciar
  arranca el montaje.
- **Al apagarlo se frena por su inercia:** cuanto más pesa y más ancho es lo que gira, más tarda. Encima de cada motor, en
  el inspector y al mirarlo a pie se leen sus rpm de ese momento.
- **El suelo, las paredes y el techo no se atraviesan:** al mover, girar o agrandar una pieza, se queda apoyada en ellos.

## Electricidad

- **Piezas:** batería, placa solar, aerogenerador, enchufe de 230 V, transformador y fuente de alimentación con regulador de tensión, generador
  de alterna, interruptor, fusible, resistencia y bombilla. Los motores también tienen bornes.
- **Cables** (tecla C): se pulsa un borne y después otro; basta con apuntar cerca. El «Cable de enchufe»
  une de una vez los dos bornes de cada pieza: sirve para enchufar el transformador y lo que cuelgue de él.
- **Todo a 230 V** si se conecta directamente al enchufe. Los motores y las bombillas nuevos son de 12 V:
  hay que poner un transformador en medio, o cambiar su tensión nominal.
- **Motores:** sin cables funcionan solos, como siempre. Con cables dependen del circuito: más tensión,
  más velocidad. Si otra máquina los hace girar, generan corriente.
- **Cuadro eléctrico:** une placas, aerogeneradores, centrales y una batería con tres salidas. Su pantalla dice lo que se produce, lo que se gasta y lo que queda, con su gráfica; con poca batería corta dos salidas y guarda la principal, y salta si se le pide demasiado. La salida 3 puede esperar a que sobre sol o viento.
- **Casa con batería de agua:** viene montada, en «Ya montados» de Electricidad. Con lo que sobra de día, una bomba sube agua a una torre, y de noche el agua da la luz.
- **Centrales:** una de agua, que da un 80 % de la presión por el caudal que le llega por sus tuberías, y otra de vapor, con caldera, turbina y condensador, que tarda en calentarse, quema según lo que se le pide y cuenta el gas y el CO₂.
- **Aerogenerador:** se pone en el patio, se vuelve solo hacia el viento y da corriente por dos cables, como la placa. Arranca con 2 m/s y se frena con más de 20. También se puede montar uno con un motor y unas aspas, y el inspector dice qué falla.
- **Sol:** la placa solar da según la luz que recibe, del sol o de una lámpara, y lo inclinada que esté; las sombras cuentan.
  Con ella se carga una batería. La hora, las nubes y la lluvia cambian lo que da.
- **Enchufes:** 230 V y 16 A, escrito en su placa. Al mirarlos de cerca se lee lo que están dando.
- **Averías:** lo que recibe demasiada tensión o corriente se quema, los cables se funden y el enchufe
  salta. Se arregla con E a pie, con «Reparar» en el inspector, o parando el mecanismo. Un fusible lo evita.
- **Medidas:** al seleccionar una pieza en marcha se ven su tensión, corriente, potencia y carga. Un
  cable demasiado fino para la corriente que lleva se pone al rojo antes de fundirse.
- **Corriente alterna:** el generador la da a cámara lenta, de 0,25 a 5 veces por segundo, para poder verla. Los enchufes
  dan directamente su valor eficaz, 230 V, y los transformadores también aceptan continua.
- En un laboratorio nuevo hay enchufes en las paredes y tres circuitos de muestra en la mesa de electrónica.

## Electrónica

- **Diodo y LED:** solo dejan pasar la corriente de + a −. Un LED necesita una resistencia en serie: con 12 V
  sirve la de 10 Ω, que es la de serie.
- **Condensador:** se carga al conectarlo y devuelve la carga después.
- **Bobina:** se resiste a los cambios de corriente: deja pasar la continua y frena la alterna rápida.
- **Osciloscopio:** dibuja cómo cambia la tensión en sus dos canales. Al seleccionarlo en marcha se ve en grande, con
  el máximo, el mínimo y el valor eficaz.
- **Transistor:** deja pasar corriente del drenador al surtidor según la tensión de su puerta.
- **Relé:** con una corriente pequeña en la bobina se manda otra grande, por ejemplo 230 V con 12 V.
- **Potenciómetro:** divide la tensión según la posición de su mando.

## Automatización

- **Pulsador:** conduce mientras se mantiene pulsado, con E a pie o desde el inspector.
- **Sensor de presencia:** conduce cuando una pieza o el jugador corta su rayo, que se ve rojo y pasa a verde.
  Con un alcance de centímetros sirve de final de carrera.
- **Sensor de luz:** conduce cuando le llega luz de una bombilla, un LED o un láser. No nota la luz del techo ni la del sol.
- **Microcontrolador:** cuatro entradas (E1–E4) y cuatro salidas (S1–S4). Al seleccionarlo se elige qué hace cada
  salida (seguir, parpadear, cambiar, encenderse o apagarse con retraso) y con qué condiciones, también en marcha.
- **Mando de la persiana:** con corriente la abre y al quitársela la cierra. Con un sensor, una puerta automática.

## Óptica

- **Piezas:** láser, foco de luz blanca, espejo, lentes convergente y divergente, y prisma. Los rayos se ven también con la
  simulación parada, para poder apuntarlos.
- **Un rayo** va recto hasta lo primero opaco. Un espejo lo devuelve con el mismo ángulo y el vidrio lo dobla, más o menos
  según el material: vidrio, metacrilato o vidrio óptico. Si llega muy inclinado, no sale y rebota dentro.
- **Cualquier pieza** de esos materiales vale: una esfera de vidrio es una lente y una caja de espejo, un espejo.
- **La luz blanca** lleva siete colores, y un prisma los separa. **Los sensores de luz** notan los rayos.

## Fluidos

- **Piezas:** depósito, piscina, casco de barco, toma de agua, bomba, válvula, electroválvula, válvula antirretorno, caño, turbina y cilindro hidráulico.
- **Tuberías** (tecla C con una pieza de agua seleccionada): de una boca azul a otra. Se ven azules cuando llevan agua.
- **Depósito:** abierto por arriba, también se llena con lo que le caiga dentro. Sus dos bornes son un flotador, que
  conduce al llegar el agua a su altura: con él y una electroválvula se llena solo.
- **Bomba:** sin cables funciona sola. Con cables es de 230 V y se puede enchufar directamente.
- **Cilindro hidráulico:** lo que se ponga encima queda montado en su vástago. Sube al entrar agua por la boca de abajo
  y baja al entrar por la de arriba, o por su peso si se deja salir.
- **Turbina:** el agua que pasa hace girar su eje. Con una polea y una correa a un motor, es una central eléctrica.
- **El agua pesa:** un kilo por litro. Un depósito lleno cuesta más de levantar, sirve de contrapeso e inclina una
  balanza. El inspector lo dice aparte de la masa de la pieza.
- **Flotación:** en una piscina o un depósito, lo que pesa menos que el agua que aparta flota, y lo demás se hunde y pesa
  menos dentro. El agua sube con lo que se mete en ella y, si no cabe, se derrama. El inspector dice el empuje.
- **Casco de barco:** flota aunque sea de acero, aguanta carga, y si el borde queda bajo el agua se inunda. También flotan
  los depósitos y los recipientes vacíos.
- **Simplificaciones:** solo hay agua, las tuberías están siempre llenas y la superficie del agua no se inclina ni chapotea.

## Química

- **Piezas:** vaso de precipitados, cuba de reacción, matraz Erlenmeyer y de fondo plano, tubo de ensayo, globo, bureta, placa calefactora, sonda de pH y termostato.
- **Sustancias:** agua, ácido clorhídrico, sosa, vinagre, bicarbonato, sulfato de cobre, sal y siete metales. Se eligen en el
  inspector, con su concentración y un indicador de color.
- **Verter:** a pie, E coge un vaso, un matraz o un tubo; mirando a otro recipiente, se vierte mientras se mantiene E, y mirando a cualquier otro sitio E lo devuelve a donde estaba. Manteniendo el clic se derrama donde se mira. Al mirar un recipiente se lee cuánto tiene, su pH y su temperatura.
- **Echar sólidos:** en la estantería de química, E coge el frasco de bicarbonato, sulfato de cobre, sal, cinc, magnesio, litio, sodio, potasio, cesio o cobre. La rueda elige los gramos. Mirando a un recipiente con líquido, cada E echa una cucharada, mayor cuanto más grande es el recipiente. Lo que ya no se disuelve no entra. Los líquidos de la estantería se ponen en la mesa en un vaso.
- **Qué ocurre:** al mezclarlas se calculan el pH, el calor que desprenden, el CO₂ que burbujea y el cobre que
  precipita. El agua hierve a 100 °C.
- **Bureta:** coloca un vaso sobre su pie y abre la llave con la rueda o en el inspector. Con cables, además necesita
  corriente.
- **Sonda y termostato** son contactos eléctricos: con un relé o un microcontrolador, cortan la bureta al llegar a un pH
  o la placa al llegar a una temperatura.
- **Tabla periódica:** encima de la mesa de química, con los 118 elementos. A pie, mira una casilla y pulsa E para leer
  su ficha: masa, protones, electrones y neutrones, posición, configuración electrónica, estado, densidad, puntos de
  fusión y ebullición, electronegatividad, año de descubrimiento y para qué sirve. Con la ficha abierta, sigue a la mirada. Al construir, haz clic en una casilla y pasa de uno a otro con ← →.
- **En la mesa de química** hay una valoración preparada: apunta a la bureta, pulsa E y gira la rueda.
- **Simplificaciones:** se mezcla al instante, las constantes son las de 25 °C, no cristalizan las sales y todas las
  disoluciones pesan como el agua.

## Medir y apuntar

- **Instrumentos** (apartado «Medida»): balanza con tara, dinamómetro, barrera de luz con cronómetro, multímetro, vatímetro de pinza, anemómetro, manómetro y medidor de distancia. Cada uno enseña lo que mide en su pantalla y en el inspector.
- **Cuaderno** (tecla K): elige qué va en cada eje, entre los instrumentos, el tiempo, un valor escrito a mano o cualquier dato de la pieza seleccionada. J apunta una medida; también puede apuntar solo cada cierto tiempo. Dibuja la gráfica, busca la fórmula que mejor encaja y copia la tabla para una hoja de cálculo. Se guarda en este equipo y sirve para todos los laboratorios.
- **Experimentos ya montados:** en la mesa «Medir», contra la pared de la sala de física, mira un botón del cartel y pulsa E: péndulos, medir la gravedad, ley de Ohm, empuje y presión del agua. Uno sustituye a otro, y lo tuyo no se toca. También están en la biblioteca.
- **Lecciones:** «Descubre una fórmula» y «La resistencia misteriosa».

## Magnetismo

- **Piezas** (apartado «Magnetismo»): imanes de tres materiales, electroimán, hilo recto, brújula, bandeja de limaduras, teslámetro y rotor de bobina. Los imanes se atraen, se repelen y tiran del acero; la aguja siente también el campo de la Tierra, con el norte al fondo de la nave.
- **Motor hecho por ti:** el rotor no lleva imanes. Con uno a cada lado y corriente, gira; si lo haces girar, da tensión.
- **Mesa de magnetismo**, en la segunda planta: dibujar el campo, corriente y brújula, caída frenada, imán que flota, grúa magnética, y motor y dinamo.
- **Lecciones:** «La corriente es un imán» y «Un motor hecho por ti».
- **Simplificaciones:** solo tiran del imán las piezas de acero, solo frenan los tubos de metal y ningún imán se desgasta ni se rompe.

## Gases y vacío

- **Piezas** (apartado «Gases y vacío»): campana de vacío con su bomba, jeringa tapada, bombona, máquina de vapor y una caja con las moléculas de un gas a la vista.
- **Campana:** lo que está dentro tiene otra presión. El agua hierve fría y se enfría, los globos crecen hasta reventar y nada frena lo que cae.
- **Máquina de vapor:** calienta agua de verdad, coge presión y mueve lo que lleve en el eje. Al apagar el quemador sigue un rato con el calor que guarda.
- **Mesa de gases**, en la sala de química: apretar un gas, hervir en frío, espuma y plomo, hinchar globos, máquina de vapor y un gas por dentro.
- **Lecciones:** «Apretar un gas» y «Hervir sin fuego».
- **Simplificaciones:** el agua no llega a congelarse en el vacío, la campana no aplasta ni atrapa piezas, y la máquina de vapor pierde solo el calor de la caldera y el del vapor que gasta.

## Ondas y sonido

- **Piezas** (apartado «Ondas y sonido»): diapasón, altavoz con generador, micrófono con osciloscopio, cuerda vibrante, tubo que resuena y cubeta de ondas.
- **Se oye de verdad:** cada nota llega según la distancia, y dos iguales se refuerzan o se anulan según dónde estés. El tono cambia si tú o la fuente os movéis (Doppler): monta un altavoz en un coche. Sin aire no se oye nada.
- **Mesa de ondas y sonido**, en la segunda planta: suena solo, batidos, cuerda vibrante, tubo que resuena, dos que se anulan, cubeta de ondas y altavoz que gira.
- **Lecciones:** «Las notas de una cuerda» y «Medir la velocidad del sonido».
- **Simplificaciones:** el sonido no rebota ni lo tapan las paredes, y en la cubeta todas las olas van a la misma velocidad.

## Pilas, cristales y mezclas

- **Piezas** (apartado «Pilas, cristales y mezclas»): cuba de electrólisis, pila con las dos placas que elijas, destilador, vaso de cristales y cromatografía en papel.
- **A su ritmo:** un cristal tarda horas y el papel un cuarto de hora. Con la rueda se aceleran, y la pantalla dice siempre a qué velocidad van.
- **Mesa de pilas y cristales**, en la sala de electrónica: romper el agua, tres pilas y un LED, destilar vino, hacer cristales y de qué está hecho el negro.
- **Lecciones:** «Una pila con dos metales» y «Romper el agua».
- **Simplificaciones:** cada pila da la tensión de tablas de sus dos metales, sea cual sea el líquido, y lo que se destila no se puede echar en otro vaso.

## Materiales y Tierra

- **Piezas** (apartado «Materiales y Tierra»): prensa de ensayos, mesa vibratoria, edificio de prueba y sismógrafo.
- **Prensa:** estira o aplasta ocho materiales hasta romperlos y dibuja su curva. Al pararla pone una probeta nueva.
- **Mesa vibratoria:** se mueve de verdad y arrastra lo que tenga encima, también lo que construyas tú. De lado a lado o como un terremoto.
- **Mesa de materiales y terremotos**, en la nave, junto a la puerta de química: estirar hasta romper, las dos caras del hormigón, cada edificio con su ritmo, el truco del contrapeso y terremoto.
- **Lecciones:** «Por qué el hormigón lleva hierro» y «El ritmo de un edificio».
- **Simplificaciones:** solo se rompe por fuerza lo que se prueba en la prensa y los edificios de prueba; el resto de piezas del laboratorio no. Los edificios se balancean en una sola dirección, y su vaivén se dibuja seis veces mayor.

## Biología

- **Piezas** (apartado «Biología»): microscopio con cinco preparaciones, placa de cultivo, maceta con semilla y elodea con lámpara.
- **Microscopio:** 40, 100, 400 y 1000 aumentos, con una regla que dice cuánto mide lo que ves. Los paramecios nadan y los estomas se abren y se cierran.
- **Mesa de biología**, en la segunda planta: de qué estamos hechos, una gota de charca, para qué sirve la nevera, semillas y luz, y burbujas de oxígeno.
- **Lecciones:** «Cuánto mide una célula» y «Dos, cuatro, ocho, un millón».
- **Simplificaciones:** las preparaciones son dibujos a su tamaño real, sin enfoque ni profundidad; por encima de 46 °C las bacterias dejan de crecer, pero no se cuentan las que mueren.

## Física moderna

- **Piezas** (apartado «Física moderna»): fuente radiactiva con cinco isótopos, contador Geiger, pantalla contra rayos, cámara de niebla, doble rendija y célula fotoeléctrica.
- **Contador Geiger:** cuenta los rayos uno a uno, con su clic. Baja con el cuadrado de la distancia, y lo frena cualquier pieza que se ponga en medio, según lo que pese.
- **Mesa de física moderna**, en la segunda planta: alfa, beta y gamma, la vida media, ver lo invisible, grano a grano, y luz que arranca electrones.
- **Lecciones:** «La mitad de la mitad» y «La luz va en granos».
- **Simplificaciones:** la radiactividad no hace daño al jugador; los rayos van en línea recta, sin rebotar, y una pieza hueca frena como si su masa estuviera repartida por todo su hueco.

## Calculadora

- **A mano en cualquier sitio:** `Y` la abre y la cierra, también andando o conduciendo: el ratón queda libre y, al cerrar con `Esc` o pulsar fuera, se sigue donde se estaba. Al construir, también en la barra de arriba. Se mueve por su cabecera y recuerda dónde estaba y las últimas 30 cuentas.
- **Científica:** potencias, raíces, logaritmos, senos y sus inversas, factorial, paréntesis y `ans`, en grados o radianes.
- **Con unidades:** `12 V / 4 Ω` son 3 A, y `100 km/h en m/s` lo convierte. Dice qué magnitud ha salido y lo enseña en otras unidades; si algo no casa, como sumar metros y segundos, lo explica.
- **Conversor:** 26 magnitudes. Un valor se ve en todas sus unidades a la vez.
- **Constantes** de la física, que se ponen en la cuenta al pulsarlas.
- **Cómo lee:** lo que va pegado se multiplica antes, así que `10 km / 2 h` son 5 km/h. `20 °C` es lo que marca un termómetro; un salto de temperatura se escribe en K.

## Tercera persona, brújula y mapa

- **Tercera persona:** `V` cambia entre primera y tercera, a pie y en lo que se conduce; la rueda acerca y aleja la cámara, que no atraviesa paredes. Con algo en la mano, y al construir, vuelve sola a primera.
- **Tu aspecto:** en Configuración. Cuerpo de hombre o de mujer; cabeza, ropa de arriba, pantalón o falda y calzado que se combinan; con pelo, al rape o sin él, y con barba o sin ella; bata de laboratorio, gafas, y colores de piel, pelo y cada prenda. El personaje da vueltas al lado y se gira arrastrándolo. Se guarda en este equipo, no en el laboratorio. Los modelos son de [Quaternius](https://quaternius.com), de dominio público (CC0): `public/licencias/personajes.txt`.
- **Minimapa:** fuera de la nave, con el norte arriba, dice a cuánto queda y hacia qué lado.
- **Brújula:** en lo que se conduce, el rumbo y hacia dónde quedan la nave (naranja) y el aro que toca (verde).
- **Mapa grande:** `M`. Siempre caben la nave y tú.

## Avioneta y circuito de aros

- **Avioneta:** cabina con tres ruedas, motor de hélice, alas con alerones y cola. Se monta pieza a pieza, o viene hecha en «Mis construcciones». Sin cola no se gobierna; sin alerones no gira.
- **Avión a reacción:** la misma cabina con un ala más corta y un reactor a cada lado. Viene hecho en «Mis construcciones», se lleva igual y llega a unos 300 km/h, se inclina más para girar y aun así necesita mucho más sitio.
- **Pilotar como en un simulador:** el ratón es la palanca (hacia delante baja el morro, hacia ti lo sube, a los lados alabea) y vuelve sola al centro; `W` y `S` mueven la potencia, que se queda puesta; `Q` y `E` son el timón. `Z` mira alrededor, `C` abre el paracaídas y `X` baja del avión. Un aro marca adónde va de verdad.
- **Otras formas de pilotar**, en Configuración → Juego: que el avión vaya hacia donde miras, o solo con teclas. Un coche con alas, mientras vuela, va hacia donde miras.
- **Circuito de aros:** siete aros sobre el campo, al este de la carretera, con cronómetro, indicaciones hasta el siguiente y mejor vuelta. Sirve con la avioneta, con el coche con alas y con drones.
- **Lecciones:** «Cómo se sostiene un dron» y «Por qué un avión necesita cola».
- **Simplificaciones:** los timones y los alerones no se ven moverse, y un sistema como el de los aviones modernos nivela las alas al soltar los mandos.

## Hervir y fundirse

- **Hervir:** desde unos 55 °C humea; desde 68 suelta burbujas pequeñas que se deshacen por el camino, y a 100 hierve a borbotones, con la superficie revuelta y su borboteo. En la campana de vacío, a menos.
- **Fundirse:** un metal se ablanda, se le redondean las esquinas, gotea si está en alto y acaba en un charco o con la forma del recipiente. Al rojo lleva una costra que se mueve. El hielo se redondea, encoge y gotea.

## Límites y velocidad

- **Límites:** en Configuración, los máximos del inspector para cohetes, soplete, láser, horno, carga, cañón y motores. Son de este equipo; las piezas ya colocadas no cambian.
- **Sin tope de velocidad:** nada se recorta a 1440 km/h.
- **Barrera del sonido:** cerca de Mach 1 el aire frena más del doble. Al pasarla sale un cono de niebla y la onda de choque, y se oye un doble estampido cuando la onda alcanza a quien escucha, más tarde cuanto más lejos; quien va dentro no lo oye, porque la onda viaja con él: nota que tiembla, y al pasarla se calma y el rugido de los cohetes se apaga. Sin aire no pasa nada de esto.

## Vagoneta de cohetes

- **Tres vías:** de 2, 5 y 10 km, al otro lado de la puerta del patio, a la izquierda de la carretera. El final, con traviesas rojas, frena solo. Cada una da una vagoneta con cohetes a su medida.
- **Poste de la salida:** el botón naranja pone una vagoneta o la trae de vuelta con los motores llenos, y el rojo la lanza sin nadie. Los demás ponen y quitan motores, hasta diez cohetes de los de serie, y cambian los cohetes por motores a reacción.
- **Vista desde fuera:** lanzada sin nadie, la cámara la acompaña y el ratón la rodea. V vuelve a tu sitio, y otra vez a ella; al terminar, R la trae a la salida. Yendo dentro, R os devuelve a los dos.
- **Montado:** `E` sube y baja, `F` enciende los cohetes, `Espacio` frena y `R` vuelve a la salida.
- **Medidas:** de 0 a 100, 200, 300, 400, 500, 1000 km/h y más, paso por 100 m, 400 m, 1, 2, 4 y 8 km, velocidad punta, g al acelerar y al frenar, empuje, recorrido, gráficas y mejores marcas.
- **A tu gusto:** en su plataforma van los cohetes que quieras. Al soltarla cerca de la vía, encaja sola.

## Sótano y azotea

- **Sótano.** Debajo de la plataforma del altillo hay una escalera que baja al laboratorio de balística. Un panel en la pared dice lo que hay.
- **Túnel de tiro:** un cañón de laboratorio fijo, 22 municiones, placas de siete materiales, cronógrafos y un péndulo balístico. La bala se ve a cámara lenta.
- **Munición a medida:** en el inspector del cañón se parte de una de las comunes (de la .22 LR a la .50 BMG, el calibre 12 o un balín de aire) y se cambia el peso, el calibre, la pólvora, el material, la punta y el largo del cañón, también en marcha. La velocidad sale de la energía de la pólvora y de lo que empujan los gases. Los datos son los típicos de catálogo; lo cambiado es una estimación para comparar, no una tabla de recarga.
- **Cámara ignífuga:** hornos que siguen la curva de los ensayos de verdad, y una carga regulable con sensores de presión.
- **Con lo que quieras.** En las dos mesas del sótano vale cualquier pieza: ponla al construir y dispárale, quémala con un soplete o ponla junto a la carga. A pie, `E` dispara, enciende o detona, y `R` cambia la munición, la placa o el material (con Mayús, al revés).
- **Repetición a cámara lenta:** con T, a pie o conduciendo, se vuelven a ver los últimos 15 s, a velocidad real o hasta 50 veces más despacio. Mientras tanto el laboratorio espera, y la cámara vuela por donde quieras o sigue lo que mires. Repite lo que se mueve, los maniquíes, los disparos, las explosiones y los airbags; no el fuego, los líquidos ni las quemaduras, que se ven como están ahora.
- **Coches que se abollan:** en un choque de verdad, el morro del coche y el de la avioneta se hunden por donde dan, y se quedan así hasta que los recoges o los reinicias. El coche puede llevar un morro largo, que se aplasta medio metro y se come parte del golpe, uno corto o uno rígido. Contra un poste se hunde más y solo por ahí. Los laterales no se abollan.
- **Grandes ensayos:** otra nave, al oeste, para lo que pide fuerza bruta. Se llega por el hueco de la valla del camino que rodea la nave.
- **Campos y partículas:** otra nave, al norte, con una sala central alta y cuatro salas a los lados. En la central está la alta tensión. Las dos del oeste están a oscuras hasta que se encienden en su interruptor.
- **Sótano ampliado:** debajo de los laboratorios hay otras tres salas, con sus mismos tabiques, para balística, fuego y explosiones. A la del fondo, la de los cañones, se llega sin cruzar las otras dos: el paso está abierto al resto del sótano, sin puerta.
- **Cámara de niebla:** en la sala a oscuras del fondo, en «Campos y partículas», se ven los rastros de las alfas, las betas y los muones del cielo. Se cambia la fuente, se ponen delante papel, aluminio o plomo, y un contador Geiger mide lo que pasa. Un imán tuerce lo que lleva carga.
- **Cañones eléctricos:** en el sótano, debajo de física, uno de raíl y otro de bobinas, con el mismo banco de condensadores de 20 a 320 kJ y las mismas dianas. Con poca energía ganan las bobinas; con mucha, el raíl.
- **Alta tensión:** una bobina de Tesla de hasta 10 kW que lanza chispas a lo metálico que tenga más cerca, toca una melodía con ellas y enciende tubos fluorescentes sin cables. Al lado, una jaula de Faraday en la que se entra.
- **Ciclotrón:** protones, deuterones o partículas alfa que dan vueltas en un imán de hasta 1,2 T y ganan un empujón cada media vuelta, con la espiral a la vista. Si van muy deprisa pierden el paso: hay que subir el voltaje o bajar la frecuencia.
- **Levitación magnética:** una pastilla superconductora que, enfriada con nitrógeno líquido, flota sobre una pista de imanes y da vueltas casi sin frenarse. También cuelga boca abajo, aguanta peso y se cae al calentarse.
- **Reactor de plasma:** un tokamak abierto en el que se eligen imán, calor, gas y tamaño. Calculado como ITER devuelve unas diez veces lo que se le mete; con demasiado gas o presión, el plasma se rompe.
- **Láseres:** en una sala a oscuras, un haz rojo, verde o azul pasa por una o dos rendijas, un pelo, un agujero, una red de rayas o un interferómetro, y deja en la pantalla el dibujo que toca, para medirlo con regla. Con humo se ve el haz.
- **Hipervelocidad:** en el sótano, un cañón de hidrógeno dispara bolitas de aluminio a más de 6 km/s contra escudos de satélite, con el corte a cámara lentísima en una pantalla. Con pólvora la bolita va más despacio y, aun así, atraviesa el escudo que antes la paraba.
- **Ondas de choque:** un tubo con una membrana lanza una onda contra un cristal, un cristal laminado, un muro o un maniquí. Se ve correr por el tubo, 400 veces más lenta, y rebotar; el panel dibuja el golpe en kPa.
- **Planetario a oscuras:** su única puerta, negra, se cierra con un botón, por dentro o por fuera, y dentro solo queda el cielo.
- **Un solo recinto:** una valla alrededor de todo y una carretera de dos carriles que lo rodea, para ir en coche de un edificio a otro.
- **Retos:** dos en cada máquina grande, a la vista en su panel. Al conseguir uno se enciende su estrella.
- **Ajustes a tu gusto:** el botón AJUSTES de cada máquina, también en la prensa, la bobina de Tesla y los cañones eléctricos, abre un panel con deslizadores y materiales: el peso de la bola, de qué es y de qué grosor es el muro, lo alto que es el dique, el color del láser o de qué es la pastilla que levita.
- **Con fuentes:** [`docs/CIENCIA.md`](docs/CIENCIA.md) cuenta qué ley usa cada máquina, con qué dato se ha comprobado y qué simplifica.
- **Astronomía:** un edificio propio, al lado del planetario. En medio, una mesa de órbitas de 6 m, con un mirador para verla desde arriba; alrededor, un pozo de gravedad en el que lanzar planetas, una maqueta que explica las fases y por qué casi nunca hay eclipses y, nada más entrar, un círculo en el que pesas y saltas como en la Luna, Júpiter o el Sol. Pon tu masa en AJUSTES y se recuerda.
- **Cañón de mano:** colgado a la entrada del túnel de tiro del sótano; o apunta a cualquier cañón tuyo y pulsa para llevarte uno igual. Un clic, un disparo, donde mires y con las mismas cuentas que el fijo. R cambia la munición y el botón derecho abre sus ajustes. Al ir a construir sigue contigo, y si cambias el cañón del que lo copiaste, cambia también el tuyo.
- **Prensa de 2000 t:** aplasta acero, aluminio, hormigón, madera, goma, corcho blanco, una sandía o un coche. También lo que construyas: déjalo en la bancada, o elígelo al construir y pulsa LA MÍA. Con QUITAR sale entero y se queda al lado. Dibuja la fuerza según baja el plato y marca dónde cede cada uno. LA MÍA quita la de muestra y deja sitio para la tuya.
- **Bola de demolición:** de 100 kg a 2 toneladas, desde medio metro hasta 3,5, contra un muro de ladrillo, de hormigón armado o de tablones. El panel dice la energía del golpe y la que se queda el muro.
- **Puente hasta la rotura:** una viga, una celosía y un arco con los mismos 250 kg de acero, aluminio o madera. Se cargan en el centro o por igual hasta que cede una barra; los colores dicen cuáles se estiran y cuáles se comprimen, y el panel, cuál ha fallado y por qué.
- **Canal de olas:** 14 m de canal de cristal en el que se rompe una presa, hay oleaje o llega una ola gigante. Delante se pone una casa de madera o de ladrillo, o un barco, y se ve si se los lleva. Un dique los protege, o no.
- **Centrifugadora:** un brazo que gira hasta 100 g con una persona, un piloto con traje anti-g, un flan, una sandía o un huevo. También te puedes subir tú: a partir de 4 g se ve gris, luego por un tubo, y a 6 te desmayas.
- **Torre de caída:** al este de la nave, pasado el hueco de la valla del camino, 20 m de tubo de cristal. Una bomba saca el aire; se sueltan una pluma y una bola, o un maniquí, y dos barreras de luz miden el tiempo, del que sale la gravedad. Un ascensor sube a lo alto para verlo desde arriba.
- **Catapulta de contrapeso:** al final del camino de las vías. Lanza bolas de piedra o de acero, un balón de corcho o el maniquí, y mide la distancia, la altura, la velocidad y qué parte de la energía del contrapeso se lleva la carga, al lado del tiro anterior. Con AJUSTES se ponen al kilo el contrapeso (de 500 a 10.000 kg), la honda y el ángulo del gancho, y se elige qué se lanza, también una bola a medida: de qué y cuánto pesa. Con SUBIRTE te lanzas tú: la tecla de saltar abre el paracaídas, y el panel dice los g de la honda y de qué altura sería esa caída. Para probar: con 4000 kg, la bola de piedra cae a unos 140 m; con 6000, a unos 220. Para ver bien la honda, pulsa T: repite el tiro a cámara lenta, también con su sonido.
- **Túnel de viento:** en su propia nave, junto al camino de las vías, con luz para usarlo de noche. 14 m de túnel, un ventilador desde 20 km/h hasta la velocidad máxima que le pongas en AJUSTES (600, y como mucho 1200: casi la del sonido), humo que deja ver por dónde pasa el aire, y una balanza que mide el freno, la sustentación y el coeficiente de lo que pongas: con el botón MODELO, una bola, un cubo, un cono, un ala, un coche o el maniquí; o algo tuyo, anclado dentro. Con ±5° se le levanta o baja el morro. Lo que está suelto sale volando.
- **Pista de choques:** junto a la carretera, pasada la puerta y a la derecha. Un cable estrella el coche contra un muro a la velocidad que elijas, de 20 a 150 km/h, y un panel enseña los g de la cabeza, el pecho y la cadera del maniquí, y qué le pasaría a una persona, al lado del choque anterior. En la misma consola eliges su cinturón (de cadera, de tres puntos o ninguno), el airbag, el casco y el morro del coche.
- **Maniquí de gel balístico:** a tamaño real, 1,75 m y unos 66 kg, con la estatura ajustable. Las balas dejan su canal dentro del gel, y las grandes, un boquete; una explosión lo lanza y le arranca trozos; el fuego lo funde, lo hace gotear y lo quema de abajo arriba; con un extintor se apaga. Sentado se suelda a coches, aviones, cohetes y vagonetas: mide los g y el peor golpe, y a mucha velocidad se rompe. Aguanta tieso hasta que algo lo golpea o pierde el equilibrio, y entonces se desploma doblando cuello, cintura, hombros, codos, caderas y rodillas; atado a un asiento, el tronco se le va hacia delante y vuelve; sin cinturón, sale despedido. Puede llevar casco y airbag. Puede ser de cualquier material, que le cambia el peso, el aspecto y lo que aguanta. Al volver a construir, está entero otra vez.
- **Mesas:** en el túnel, el maniquí de gel, antes y después, cuántas tablas, el chaleco, cristal y goma, y péndulo balístico; en la cámara, un maniquí y una carga, cuatro puertas al fuego, la onda de choque, y grosor y calor.
- **Lecciones:** «Qué para una bala» y «Por qué aguanta una puerta cortafuegos».
- **Azotea.** Por fuera, en la fachada oeste, una escalera metálica sube a la cubierta, que tiene barandilla todo alrededor.
- **Simplificaciones:** el impacto se calcula con fórmulas de ingeniería (De Marre, Recht e Ipson) ajustadas a valores conocidos; cada disparo cuenta como el primero sobre la placa, y las balas van rectas. No sirven para calcular protecciones de verdad.

## Configuración

Desde la portada o con el engranaje de la barra de construcción.

- **Laboratorio:** gravedad, densidad del aire, rozamiento y temperatura. Se guardan con cada laboratorio, y hay atajos
  para la Tierra (condiciones normales), la Luna, Marte, Júpiter y el espacio. Sin aire, una plancha de espuma cae
  igual que una de acero.
- **Clima y luces** (tecla N, la nube de la barra o el mando junto a la persiana): hora, nubes, lluvia, viento, también a rachas, y sol,
  con tiempos ya hechos, y las luces de cada zona. El día puede estar parado o pasar a la velocidad que se elija, con el
  sol de cualquier ciudad y fecha. Junto a cada puerta hay además un interruptor; con una zona apagada quedan
  las de emergencia. Las farolas del patio se encienden solas al anochecer.
- **Gráficos:** calidad (automática, alta, media o baja sin sombras) y campo de visión.
- **Sonido:** volumen general, de las máquinas y de la interfaz. Los disparos suenan según su pólvora y las explosiones según su tamaño, con el eco de cada sala; de lejos llegan tarde y apagados. Los motores suenan más agudos cuanto más deprisa giran, y el de
  gasolina arranca y petardea;
  los golpes, según el material (metal, madera, plástico, vidrio, goma, hormigón), su fuerza y la distancia. Lo que se
  quema o salta chisporrotea.
- **Juego:** sensibilidad del ratón, invertir el eje vertical, cámara lenta o tiempo acelerado, autoguardado e imán de
  engranajes.

## Dónde se guarda

Cada cambio se guarda solo, salvo que se desactive el autoguardado (junto al nombre del laboratorio o en
la portada): entonces se guarda a mano y se avisa antes de perder cambios. En la versión de escritorio, en la carpeta `TheLab` de tu usuario:
`laboratorios`, `construcciones`, `capturas` (las fotos de F2), `copias` (una por día, las 7 últimas) y `papelera` (los eliminados). Si algo falla, queda apuntado en `errores.log`, que no sale del equipo. Con
`npm run dev` se usa el almacenamiento del navegador. Desde la portada se pueden exportar e importar.

## Documentación

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): arquitectura, decisiones, riesgos y hoja de ruta.
