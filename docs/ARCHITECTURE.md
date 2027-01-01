# Arquitectura de THE LAB

## Idea central

El mundo es un **documento de datos** (`WorldDocument`): JSON puro, sin objetos de Three.js ni de
Rapier. Todo lo demás se deriva de él.

```
                    WorldDocument (worldStore)
                     │                     │
          EntitiesView (render)     GameRuntime (simulación)
             Three.js / R3F            Rapier, jugador
```

- Guardar es serializar el documento.
- Deshacer es volver a un documento anterior.
- STOP es descartar la simulación y volver al documento, que nunca se modificó.

## Capas

| Carpeta                                       | Responsabilidad                                                             | Puede usar React/Three |
| --------------------------------------------- | --------------------------------------------------------------------------- | ---------------------- |
| `src/core`                                    | Matemáticas, formas, identificadores                                        | No                     |
| `src/materials`                               | Catálogo de materiales (físico y visual)                                    | No                     |
| `src/entities`                                | Formato del mundo y registro de componentes                                 | No                     |
| `src/editor`                                  | Operaciones de edición: colocar, transformar, historial                     | No                     |
| `src/systems`                                 | Reglas de cada disciplina: transmisiones y mecanismos, circuitos eléctricos | No                     |
| `src/lessons`                                 | Lecciones: montaje inicial, pasos y cómo se comprueba cada uno              | No                     |
| `src/persistence`                             | Formato de archivo, validación, migraciones y almacenamiento                | No                     |
| `src/engine/physics`, `src/engine/simulation` | Rapier encapsulado, paso de tiempo fijo                                     | No                     |
| `src/engine/rendering`                        | Geometrías, texturas y materiales de GPU                                    | Three                  |
| `src/game/{runtime,player,level}`             | Partida, jugador y escenario                                                | No                     |
| `src/game/input`                              | Teclado y ratón                                                             | No (usa el DOM)        |
| `src/game/view`                               | Componentes R3F que conectan todo con la pantalla                           | Sí                     |
| `src/state`, `src/ui`, `src/app`              | Estado, interfaz y arranque                                                 | React                  |
| `desktop`, `scripts/package`                  | Versión de escritorio y empaquetado                                         | No                     |

ESLint comprueba estas fronteras (`eslint.config.js`), y los tests ejecutan el juego en Node, sin
navegador: si la simulación dependiera del render, fallarían.

## Decisiones

1. **Una sola descripción de forma** (`core/shapes.ts`) genera la malla y el collider. Lo que se ve y
   lo que colisiona no pueden divergir.
2. **Sin escala en las entidades.** Escalar cambiará las dimensiones reales (`params`). Una malla
   escalada dejaría mal la masa, la inercia y el collider.
3. **Componentes por registro.** Añadir una pieza es registrar un `PartDefinition`; sus `params`
   servirán para generar el inspector automáticamente.
4. **Rapier desde el hito 1**, para el suelo, las paredes y el jugador. Unas colisiones provisionales
   habrían acabado en la basura en el hito 4.
5. **Paso fijo de 60 Hz** con interpolación: el comportamiento no depende de los FPS.
6. **Unidades SI**, eje Y hacia arriba y rotaciones en cuaterniones.
7. **Escenario como datos** (`game/level`: nave, mesas y patio), fundido por material en pocas draw calls.
8. **Sombras bajo demanda y resolución automática**: de 24 a 60 FPS en una Intel Iris Xe.
9. **Escritorio sin Electron**, siguiendo el modelo de mcrfV12: un servidor Node mínimo y la ventana de
   Chrome o Edge. El juego es el mismo en la web y en el escritorio. El programa termina cuando se
   corta la conexión con la última ventana, no por avisos periódicos, porque los navegadores frenan
   los temporizadores de las ventanas minimizadas.
10. **La edición son funciones puras** (`src/editor`) que reciben datos y devuelven datos. Los gizmos,
    el inspector y los atajos solo las llaman, siempre a través de `state/editorActions.ts`.
11. **El historial guarda documentos completos.** Al ser inmutables comparten memoria, y cualquier
    operación futura se podrá deshacer sin escribir su inversa. Un arrastre es un solo paso.
12. **Seleccionar y colocar usan rayos contra la física**, no contra las mallas: ya conoce todas las
    formas y se puede probar sin navegador.
13. **La cuadrícula ajusta bordes, no centros**, y al colocar sobre otra pieza se usa el sistema de
    referencia de esa pieza: quedan enrasadas aunque esté girada o inclinada.
14. **Un laboratorio cargado se valida entero** en `persistence/format.ts`: puede venir de otra
    versión, de otra persona o estar dañado. Para cambiar el formato: subir `CURRENT_VERSION` y
    añadir la migración desde la versión anterior.
15. **El servidor de escritorio guarda en disco** escribiendo aparte y renombrando, con copia diaria.
    Solo acepta identificadores simples y peticiones de su propia página.
16. **Importar siempre crea una copia**, y eliminar mueve a la papelera.
17. **La hotbar es una preferencia del jugador**, no del laboratorio: vive en el navegador.
18. **La simulación nunca modifica el documento.** Detener y reiniciar vuelven a crear los cuerpos a
    partir de él, así que el estado inicial se recupera exacto y el autoguardado no se entera.
19. **Las poses simuladas van del runtime a las mallas sin pasar por React** (`EntitiesView`),
    interpoladas entre los dos últimos pasos. La interfaz recibe un resumen 10 veces por segundo.
20. **En pausa las piezas se congelan como cuerpos fijos** y guardan su velocidad: el mundo físico
    sigue avanzando para que el jugador pueda caminar entre ellas.
21. **La masa sale de `volumeOf`** tanto en el inspector como en Rapier: no pueden discrepar.
22. **Las uniones son datos** (`entities/connections.ts`), con los puntos relativos a cada pieza.
    `editor/mounting.ts` decide cuál corresponde al colocar; el jugador elige las demás.
23. **Las piezas soldadas son un solo cuerpo físico** (`systems/mechanics/assemblies.ts`): una soldadura
    no puede ceder ni vibrar, y cuesta menos que una articulación.
24. **Engranajes y correas se resuelven aparte** (`CouplingSolver`): impulsos de giro que imponen la
    relación de dientes o de radios y corrigen el desfase acumulado. Los dientes no chocan entre sí;
    sí lo hacen con las demás piezas.
25. **Un mecanismo es todo lo que está conectado**, y cada uno se simula por separado. Los de
    `world.running` funcionan siempre, sin depender de iniciar, pausar o detener la simulación. Se
    guarda que están en marcha, no su posición: al abrir el laboratorio parten de como se construyeron.
26. **Agarrar una pieza y colocar una nueva son la misma operación** (`placePart`): se monta igual en un
    eje o en un motor. Los ejes atraen al ratón cuando pasa cerca, porque son demasiado finos para
    acertarles. Lo que está montado sobre una pieza se mueve con ella (`editor/carrying.ts`).
27. **La persiana no es parte del documento**: es escenario que se mueve (`game/runtime/Door.ts`). Su
    cuerpo fijo se rehace en cada paso con la altura que le queda por recoger.
28. **La cámara de construcción vuela por zonas comunicadas** (`core/zones.ts`): pasa de la nave al
    patio por la persiana y no atraviesa las paredes.
29. **En las mesas solo cambia el tamaño inicial** (`entities/benchScale.ts`): las medidas de las piezas
    son reales, así que una miniatura no necesita reglas físicas propias. Las máquinas salen a 1:5; el material de
    laboratorio, como el de verdad. Lo que se coloca a la vez comparte escala, o dejaría de encajar.
    `editor/benchSize.ts` agranda lo que salió a 1:5 en laboratorios antiguos: es un botón y no una migración, porque
    puede no caber.
30. **Los cables son uniones** (`wire` y `cord`) entre bornes, que cada pieza declara en `electrical`.
    Así heredan guardado, historial, duplicado y agrupación en mecanismos. No sujetan nada.
31. **Un circuito por mecanismo** (`systems/electricity/Circuit.ts`), resuelto por análisis nodal. Todo
    son conductancias y fuentes de corriente: la matriz es simétrica y solo se vuelve a factorizar al
    cambiar una conductancia (un mando, o una fuente que llega a su límite).
32. **Las tensiones son valores eficaces**: no se distingue entre continua y alterna. Un transformador
    conserva la potencia, salvo lo que pierde dentro.
33. **Un motor con cables recibe del circuito** una velocidad y una ganancia que ya cuentan con la
    resistencia del resto (equivalente de Thévenin). Así Rapier lo resuelve sin oscilar.
34. **Los mandos van aparte de las piezas** (`world.controls`): moverlos no rehace el mecanismo, que
    sigue girando.
35. **Cada pieza eléctrica es un `Device`** (`systems/electricity/devices.ts`) que solo describe sus ramas
    y su estado; `Circuit` no conoce ningún tipo concreto salvo el motor. Añadir uno es una clase y un caso.
36. **Las averías son de la simulación, no del documento**: al parar el mecanismo todo vuelve a estar bien.
37. **Los programas son reglas, no texto** (`entities/program.ts`): una por salida, se guardan en
    `world.programs` y las ejecuta `ProgramRunner`. Todas ven las salidas del paso anterior, así que el
    orden no importa y no puede haber bucles.
38. **Los sensores los pone al día `GameRuntime`** antes de cada paso, porque ven el laboratorio entero y no
    solo su mecanismo. El circuito solo recibe si detectan algo.
39. **Un pulsador apretado no está en el documento**: es entrada del jugador, como andar. Así no se guarda ni
    se deshace.
40. **Circuitos y tuberías comparten cálculo** (`systems/network/Network.ts`): tensión es a corriente lo que
    presión a caudal. La presión incluye la altura, así que la gravedad sale sola. La pérdida de una tubería crece
    con el cuadrado del caudal, y `Passage` la resuelve por el método de Newton.
41. **Un cilindro es a la corredera lo que un motor a la bisagra**: no es una pieza que se deforme, sino una que
    empuja a lo que lleva montado. El vástago solo se dibuja.
42. **El cilindro mide lo que ha avanzado, no su velocidad**: la de Rapier incluye correcciones minúsculas que, con
    el agua encerrada, se convertirían en presiones enormes.
43. **La química no es una lista de reacciones** (`systems/chemistry/equilibrium.ts`): se guarda cuánto hay de cada
    cosa que se conserva y se busca el pH al que las cargas se compensan. Neutralizaciones, gas, precipitado y calor
    salen de ahí. Una sustancia nueva con estos mismos componentes es una línea en `entities/substances.ts`.
44. **Cada recipiente es independiente** y solo intercambia líquido al caer, así que puede llenarse desde otro
    mecanismo. El pie de la bureta sujeta el vaso para que ambos arranquen juntos.
45. **Una pieza transparente seleccionada tapa su contorno por dentro** (`InsideMask`): si no, se vería a través de
    ella y parpadearía con su líquido.
46. **Un recipiente es un contorno** (`core/shell.ts`): radio a cada altura. De él salen la malla, las colisiones, el
    volumen y el nivel del líquido. Un tubo es el caso recto. Lo que cae solo entra si acierta en la boca.
47. **Cada componente tiene su ficha** (`entities/guides`): qué es, cómo se usa, la idea y un experimento. Una prueba
    falla si falta alguna, y `experiments.test.ts` simula varios de los experimentos que proponen.
48. **Duplicar, guardar y colocar comparten una pieza** (`editor/fragment.ts`): un fragmento son piezas con sus
    uniones, mandos y programas, que se puede mover, escalar y clonar. Elegir un componente coloca un fragmento de una pieza.
49. **Una construcción guardada es un laboratorio pequeño**: mismo formato, validación y migraciones, en otra carpeta
    (`construcciones`). Se guarda a tamaño normal y con la base en el origen. Al escalarla, todas sus piezas usan el
    mismo factor aunque alguna llegue a su límite, para que sigan encajando.
50. **Contacto y encaje son cosas distintas** (`gearsMesh` y `gearContacts`): si los dientes se tocan, se transmite el giro,
    en proporción a los radios. Si el encaje es malo, se avisa, pero no se impide.
51. **Mover o redimensionar un engranaje arrastra a los que engranan con él** (`editor/gearing.ts`), cada uno con su eje.
    El que tiene el motor se queda quieto.
52. **Señalar una pieza ensartada es señalar su eje** (`freeHeight`): así dos piezas nunca se pisan ni se salen de él.
53. **El imán de engranajes es opcional** (`gearMagnet`, desactivado de entrada). Sin él, un engranaje solo se gira un poco
    para que sus dientes no atraviesen los del vecino; con él, además se acerca y adapta sus dientes (`Fit` en `gearing.ts`).
54. **Al abrir una partida se reparan las uniones sin pieza** (`repairMounts`): las guardaron así la 0.12.0 y la 0.12.1.
55. **Cada lección es un laboratorio.** Su identificador (`leccion-…`) dice qué lección está abierta, así que no cambia el formato
    de archivo, se guarda y se reanuda como cualquier otro y nunca toca los del jugador. El progreso va aparte, en el navegador.
56. **Los pasos se comprueban mirando el mundo, no los clics.** Cada uno es una función del documento y de los instrumentos de la
    partida (`LabInstruments`), evaluada cuatro veces por segundo. Da igual cómo lo consiga el jugador, y la misma función sirve
    en las pruebas: `lessons.test.ts` completa todas las lecciones con las operaciones del editor y la física real.
57. **Las contradicciones se calculan; los roces se observan.** Un círculo de correas o engranajes que no puede girar se deduce
    de las relaciones (`systems/mechanics/jams.ts`). Lo que se roza se pregunta a la física (`contactsOf`), y solo cuando un motor
    lleva un segundo por debajo de la mitad de su velocidad (`JamWatch`): así no cuesta nada mientras todo va bien y no se
    avisa de contactos inofensivos. Estar apoyado no cuenta como rozar.
58. **Pegar es colocar**: lo copiado (`state/clipboard.ts`) es un fragmento más, como una construcción guardada, y pasa por la
    misma vista previa, montaje y escala. No se guarda: dura lo que la sesión y sirve entre laboratorios.
59. **Las fotos se dibujan aparte** (`CaptureProbe`): un fotograma más, al doble de resolución y sin interfaz, aunque el juego
    haya bajado la suya para ir fluido. No obliga a conservar cada imagen en la gráfica.
60. **La corriente alterna va a cámara lenta.** Con 60 pasos por segundo no se puede simular una onda de 50 Hz. El generador da
    de 0,25 a 5 Hz, que se ven a simple vista, y los enchufes siguen dando su valor eficaz. La bobina usa Euler implícito, como el
    condensador. La pantalla del osciloscopio (`scopeScreen.ts`) es la misma función en la pieza y en el inspector.

## Dependencias

Las pedidas: React, Three.js, React Three Fiber, Drei, Zustand, Rapier, Vite, TypeScript, ESLint y
Prettier. Añadida: **Vitest**, para probar la simulación sin navegador.

Vite 6 y ESLint 9 no son las últimas versiones: las siguientes exigen un Node.js más nuevo que el
22.2 instalado.

## Riesgos técnicos

| Riesgo                                                          | Plan                                                                                         |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Engranajes por contacto: inestables en cualquier motor físico   | Transmisión como restricción matemática (relación de dientes), no por colisión de dientes    |
| Cadenas largas de articulaciones que vibran o se estiran        | Más iteraciones del solver, articulaciones multibody y unir en un cuerpo las piezas soldadas |
| Masas muy dispares (tornillo de 10 g bajo 2 t)                  | Límites por componente y aviso al jugador                                                    |
| Cientos de piezas: draw calls y sincronización con React        | Mallas instanciadas y posiciones escritas directamente en Three.js durante la simulación     |
| Sombras en movimiento: son lo más caro en gráficas integradas   | Mapa estático para el escenario y otro pequeño para lo que se mueve                          |
| Partidas antiguas al cambiar el formato                         | `schemaVersion` y migraciones encadenadas                                                    |
| Circuitos eléctricos: no encajan en un motor de cuerpos rígidos | Hecho: sistema propio (decisiones 31 y 33) que intercambia velocidad y par con la mecánica   |
| Circuitos muy grandes: factorizar cuesta n³                     | Solo al accionar un mando. Con cientos de bornes en un mismo circuito, matriz dispersa       |

61. **Un cilindro parado no siempre está atascado.** Puede haber llegado al final, sostener su carga con la válvula cerrada o no
    poder con ella, y la presión es la misma en los tres casos. `Plumbing.freeSpeed` lo distingue: prueba en una copia de la
    instalación a qué velocidad saldría el vástago sin carga. Solo se calcula si lleva un segundo sin avanzar.
62. **Una cuerda es una sola restricción** (`RopeSolver`): la suma de sus tramos y de lo que rodea las poleas no puede pasar
    de su largo, que cambia lo que giran los tambores. Por eso la tensión es la misma en toda ella y la ventaja de un polipasto
    sale sola. Se resuelve antes de cada paso, como las correas, contando con la gravedad que sumará Rapier.
63. **La cuerda tira de lo que de verdad se mueve** (`levers.ts`): una polea en su eje no gira por ella, así que el tirón va a
    lo que sostiene el eje; un tambor o un brazo con bisagra al suelo solo pueden girar, y un gancho y lo que agarra se mueven
    como uno. Si no, la cuerda empujaría una pieza ligera que Rapier frenaría después, y la carga caería.
64. **Lo que agarra un gancho no está en el documento**, como un pulsador apretado: `GameRuntime` lo une con una soldadura de
    Rapier al tocarlo, porque puede ser de otro mecanismo, y la suelta al abrir el pestillo o al pararse cualquiera de los dos.
65. **Cada rueda gira sobre su propio eje** (`Spinner.axis`). Con ruedas paralelas da igual, pero dos cónicos se mueven
    alrededor de ejes en ángulo recto, y su soporte recibe la reacción de cada uno por separado. Engranan si sus círculos de
    contacto, a media altura de los dientes, pasan por un mismo punto (`bevelContact`). Sus tramos no chocan con otros
    engranajes, porque en el punto donde engranan se cruzan.
66. **Nada queda en el aire sujeto al escenario.** Una bisagra, corredera, rótula o muelle «al mundo» solo sujeta si su
    punto toca algo fijo: el escenario o una pieza anclada (`PhysicsWorld.touchesFixed`, al montar cada mecanismo). Así
    también se corrigen las partidas guardadas. El editor, además, suelta esa unión al girar o subir la pieza; si solo se
    desliza por la misma superficie, la conserva. En las pruebas, `onSupports` pone un taco anclado donde antes bastaba
    el aire.
67. **Un carro de viga es una corredera al escenario a lo largo de su X** (`mount: 'slider'`). Su recorrido es lo que
    dura bajo él lo fijo que toca (`PhysicsWorld.reachAlong`), menos lo que sobresalen sus ruedas: no hace falta decirle
    dónde acaba la viga. Su mando empuja la corredera, y para la cuerda solo se desplaza por su vía (`slid`): el peso que
    cuelga lo aguanta la viga.
68. **Reglas del laboratorio y preferencias del jugador van aparte.** Gravedad, aire, rozamiento y temperatura son del
    laboratorio: van en `world.simulation`, se guardan con él y se deshacen; las que faltan en los archivos antiguos son
    las normales (`rulesOf`). Calidad, campo de visión, ratón, velocidad del tiempo y volumen son del jugador y de su
    equipo (`settingsStore`).
69. **El aire frena según lo que la pieza presenta de frente**: F = ½ · ρ · Cd · A · v², con A la de la caja que la
    envuelve vista desde donde va. Una plancha cae despacio de plano y deprisa de canto; con lo que pesa casi todo, solo
    se nota en la espuma. El rozamiento se multiplica en cada colisionador, sin rehacer nada.
70. **El sonido se sintetiza con Web Audio** (`SoundEngine`): no hay archivos que descargar. Los efectos salen de los
    cambios del documento (colocar, quitar, unir, accionar); el zumbido de los motores, de su giro y su distancia.
71. **La tabla periódica se deduce del número atómico** (`systems/chemistry/elements.ts`): periodo, grupo, bloque y
    configuración electrónica (regla de Madelung, con las excepciones medidas) se calculan; a mano solo van símbolo, nombre,
    masa y electronegatividad. `periodicLayout.ts` dice qué casilla hay en cada punto de la tabla, y lo usan el dibujo de la
    pared y el rayo de la mirada. No es una pieza del documento: es escenario, como los rótulos.
72. **Los cónicos son un engranaje que se estrecha** (`taper` en la forma `gear`): la malla, el collider (tronco de cono)
    y el volumen salen de la misma forma. Dos rectos engranados giran sobre el eje del primero aunque el otro apunte al revés;
    los cónicos, cada uno sobre el suyo.
73. **Dos cónicos engranan si sus conos primitivos se tocan sin cruzarse** (`bevelGap`): se mide la distancia, con signo,
    de la cara de uno al cono del otro. Al ensartarlo, el cónico se desliza hasta tocar; si queda metido en otro más de lo que
    encajan los dientes, no se puede dejar ahí. Los núcleos (hasta la raíz) chocan entre sí en la física.
74. **Ninguna pieza ocupa el sitio de otra** (`PhysicsWorld.deepestOverlap`, `GameRuntime.overlapOf`): al colocar o
    arrastrar, se mide con la física cuánto se mete cada forma en lo ya colocado y en el escenario. Vale lo mismo que al simular:
    los dientes de dos engranajes se cruzan y lo unido entre sí no cuenta. Más de 3 mm y no se puede dejar ahí.
75. **Los golpes se oyen por el cambio brusco de velocidad** (`Mechanism.listen`): sin eventos de contacto de Rapier.
    Más de 1,2 m/s en un paso es un golpe; suena según el material, la fuerza y la distancia (`ImpactSounds`).
76. **Topes y servo, en la articulación de Rapier**: los topes de la bisagra se ponen al crearla (en la descripción, Rapier no
    los aplica); el servo la lleva a su ángulo con un motor de posición que acelera igual pese lo que pese lo que mueve.
77. **La turbina es un pistón que da vueltas** (`Turbine`): cada radián deja pasar un volumen fijo, y la presión que se pierde es
    el par. El trabajo del eje sale del agua, así que no puede dar más energía de la que recibe. Un hueco deja escapar algo.
78. **El motor de gasolina tiene regulador** (`systems/engines/CombustionEngine.ts`): el acelerador pide una velocidad y el par
    que puede dar depende de la que lleva, del aire del laboratorio y de que quede combustible. Turbinas y motores de este tipo
    empujan su bisagra en cada paso (`Mechanism.turnShaft`), como los eléctricos con cables.
79. **El líquido pesa sin ser un cuerpo** (`systems/mechanics/liquid.ts`): se suma a la masa, el centro y la inercia del cuerpo
    que lleva el recipiente, y se vuelve a contar cuando cambia más de una milésima. No chapotea: se mueve con él. Lo que
    calcula con masas (`levers.ts`) las pregunta en cada paso, porque ya no son fijas.
80. **Las teclas son acciones con nombre** (`core/keys.ts`), no códigos repartidos por el juego. Al elegir una ocupada se
    intercambian, así que nunca hay dos acciones con la misma en el mismo sitio. Los textos siguen escritos con las de
    entrada («pulsa C») y `withKeys` pone las elegidas al enseñarlos. Con `KeyboardEvent.code` y nunca con `key`.
81. **Los errores se apuntan en el escritorio** (`app/errorLog.ts` → `/api/errors` → `errores.log`): los de la interfaz, los
    que nadie recoge, la pérdida de WebGL y los del propio servidor. Uno repetido se apunta una vez, hasta 30 por sesión.
82. **La flotación son trozos bajo el agua** (`systems/fluids/buoyancy.ts`): cada cuerpo se divide una vez en trozos, y en cada
    paso se suma cuánto de cada uno queda bajo la superficie. El empuje va en el centro de esa agua, así que lo que
    flota se endereza o vuelca solo. Lo muy ligero sería un muelle demasiado duro para un paso: se cuenta con lo que
    cambiará el empuje durante él.
83. **Un casco es un hueco, no una excepción:** el interior de un depósito aparta agua como si fuera macizo y su contenido se
    cuenta como peso. Al inundarse, las dos cosas se compensan y se hunde sin ningún caso especial. Dentro de un hueco que
    flota no hay agua de fuera.
84. **El agua empuja con fuerzas, no con cambios de velocidad** (`DynamicBody.push`): Rapier suma la gravedad poco a poco
    durante el paso, y un empujón de golpe hacía resbalar la carga de los barcos. Las cuerdas leen esa fuerza (`pushed`)
    para que la tensión de lo que cuelga dentro del agua sea la buena.
85. **El sol y el viento son reglas del laboratorio**, como la gravedad (`SimulationRules.sun` y `wind`), y cada planeta trae
    su sol. La misma dirección (`entities/weather.ts`) alumbra la escena y las placas, que miran con rayos si algo les hace
    sombra (`lightOn`): donde se ve una mancha de sol, dan corriente.
86. **El viento es que el aire se mueve:** el rozamiento de siempre cuenta la velocidad respecto a él. Las aspas
    (`PartDefinition.blades`) reciben además un par que baja con el giro (`systems/mechanics/wind.ts`). Bajo techo
    solo sopla delante de la persiana abierta (`level/zones.ts`); fuera no hay remansos detrás de las cosas.
    Con `gusts` cambia de fuerza y de rumbo (`breezeAt`): depende solo del tiempo que lleva soplando, y todo lo que se mueve
    con él, también la manga, la lluvia, las nubes y el sonido, lee el mismo (`GameRuntime.breeze`).
87. **Rapier busca por sitio, no por nombre:** un identificador viejo devuelve lo que ocupe ahora su sitio. Antes de quitar algo
    se comprueba que siga siendo lo mismo (`PhysicsWorld.attach`), y su memoria se carga una sola vez aunque se pidan dos
    mundos a la vez: si no, lo de uno se borra en el otro.
88. **Los rayos de luz siguen caras exactas** (`runtime/beams.ts` y `systems/optics/`): lo opaco y los espejos los encuentra la
    física, pero el vidrio se cruza con su fórmula, porque la forma con la que choca una lente tiene caras planas y no
    enfocaría. El efecto es del material (`MaterialDefinition.optical`), no de la pieza. Lo hueco, como un vaso, deja pasar la
    luz sin doblarla, y el agua también.
89. **Las salas son datos** (`level/dimensions.ts`): de cada una salen sus paredes con huecos (`level/rooms.ts`), por dónde
    vuela la cámara y sus luces. Sus puertas tienen que verse desde el centro de la nave, y una prueba lo comprueba. La física es la misma en todas partes; el viento y las luces dependen de la zona (`level/zones.ts`). Al
    cambiar una mesa de sitio, una migración se lleva lo que había en ella (`persistence/moveBenches.ts`).
90. **Un reto es una lección de un solo paso con condiciones** (`lessons/challenge.ts`): se miran todas a la vez y se enseña lo
    que mide cada una. Lo que ya está puesto se compara con el montaje inicial. Los límites se prueban con una solución, en
    `lessons.test.ts`.
91. **La corriente sale del giro medio del paso** (`DynamicBody.meanSpin`), no del final: una cuerda frena el tambor de golpe
    y el motor lo recupera antes de que acabe. Con el del final, subir una carga costaba menos energía de la que ganaba.
92. **Los giros rápidos se llevan en dos partes** (`DynamicBody.hiddenSpin`): Rapier recorta a 45° por paso (449 rpm) lo que
    gira al empezar cada uno. Lo que va en un eje fijo y equilibrado simula hasta ahí y suma aparte el resto; engranajes,
    correas y motores usan el total. Un tope de par en la unión también recorta, así que los motores rápidos limitan su ganancia.
93. **Los choques entre pasos solo se buscan si algo avanza a más de 1 m/s** (`PhysicsWorld.isAnythingFast`): con una rueda
    atravesada por su eje costaban 20 ms por paso, aunque nada corriese.
94. **Un mecanismo está `on`, `idle` o `cut`** (`Mechanism.power`). Iniciar deja los motores sin cables en `idle`; apagarlos
    los pasa a `cut`: no empujan, solo rozan, y con todo detenido el mecanismo sigue vivo hasta que se para. Las lecciones usan
    `autoStart`, porque su montaje es lo único que hay.
95. **El escenario limita la edición** (`state/solidRoom.ts`): todo cambio de sitio, giro o tamaño pasa por `keepInRoom`, que
    empuja fuera lo que ha cambiado o, si eso lo separa de lo que lo sujeta, lo rechaza. La partida presta su física.
96. **Los dientes se encajan al dibujar** (`CouplingSolver.align`, `DynamicBody.trim`): el motor tira de su rueda un paso antes que
    de las demás, y corregir ese desfase en la física le quitaba fuerza. Al construir, `teethClash` compara los contornos y
    `keepTeethApart` gira la rueda hasta su hueco o rechaza el cambio.
97. **Una unión dañada no impide abrir un laboratorio** (`parseWorld`): se quita y se avisa. Un cable entre dos bornes de una misma
    pieza es válido; rechazarlo dejó sin abrir un laboratorio entero, y en su lugar aparecía el de muestra.
98. **Los cables cuelgan** (`HangingCable`): nudos con peso que chocan con lo que tienen al lado (`surfacesNear`) y salen de cada borne hacia donde mira. Al tenderlos se busca un camino libre, por un lado o por encima. Solo es dibujo, no empujan nada,
    y dejan de calcularse cuando están quietos.
99. **El clima se calcula en un solo sitio** (`weatherOf`): hora, nubes, lluvia y aire dan la luz directa y la difusa, y de ahí
    salen las placas, los sensores de luz, el cielo, las sombras y las farolas. A las 12 y despejado todo vale lo de antes.
100.  **Las luces son una regla más** (`SimulationRules.lights`), con solo lo que se ha tocado: las farolas sin tocar van solas. Una
      zona apagada reutiliza sus mismas luces, tenues, como emergencia: añadir otras costaría en todo lo que se dibuja.
101.  **Una lección con viento abre la persiana** (`Lesson.openDoor`): sus montajes están dentro, y sin ella no les llegaría.
102.  **La gasolina vive en `FuelStore`**, fuera de los mecanismos: apagar un motor lo rehace, y no por eso se llena. Vuelve a como se
      construyó al detener o reiniciar, como todo lo demás. Las mangueras (`hose`) son otra línea más, y las mueve `FuelLines`.
103.  **Una pieza a medida es un contorno extruido (`extrusion`)**, con su dibujo en `params`, respecto a su ancho y su fondo: escalar, copiar, deshacer y guardar no saben que es distinta. Los triángulos y los trozos convexos salen de `core/outline.ts`, el mismo sitio para la malla, la física y la flotación.
104.  **El centro de una pieza dibujada es el agujero de su eje**, si lo tiene: así el montaje, que supone que el eje pasa por el origen, no sabe que es distinta. `mount` puede depender de los parámetros; se lee con `mountOf`. Las piezas torneadas (`revolution`) comparten hoja, formato y trozos convexos con los perfiles.
105.  **Lo de dentro del motor transparente no tiene física**: se dibuja a partir del ángulo de su cigüeñal (`strokes.ts`), que lleva `CombustionEngine`. Con cuerpos de verdad, cada pistón añadiría tres uniones que resolver para acabar en el mismo sitio.
106.  **Las ruedas del coche no son cuerpos.** Pesan, pero en marcha no chocan: cada una busca el suelo con tres rayos y empuja como un muelle (`systems/vehicles/Vehicle.ts`). Así va fino a 60 pasos por segundo, sube bordillos y no hay cuatro bisagras que resolver. Quieto es una pieza como las demás, con sus ruedas sólidas.
107.  **Quien conduce no choca y pesa 80 kg.** Su cápsula se apaga y su peso se suma al coche, como el líquido de un depósito. Al apagar el mecanismo se queda a pie donde iba.
108.  **Un coche no tiene motor propio**: lo mueven los que lleve soldados sin nada en el eje (`systems/vehicles/powertrain.ts`), cada uno con un cambio continuo. Las rpm del de gasolina las manda el acelerador, con un tiempo fijo para subir y otro para bajar: el cambio pone la marcha que casa con las ruedas y, si ni la primera llega, patina el embrague. El eléctrico va siempre engranado y gira con ellas. No hay velocidad máxima: la ponen el motor y el aire. El eléctrico va con un regulador: en el circuito es una fuente de corriente que toma la potencia justa, o la devuelve al frenar.
109.  **Lo que se lleva en la mano no mueve su cuerpo físico** (`HeldVessel`): solo cambia dónde se ve y de dónde cae lo que vierte, que sigue el mismo camino que los chorros de buretas y grifos. Al dejarlo vuelve a su sitio sin poder quedar metido en nada.
110.  **Un edificio, dos plantas** (`level/dimensions.ts`): `ROOM` es la zona diáfana; `BUILDING`, todo lo de dentro, y `UPPER_FLOOR`, el suelo de la segunda planta. La zona de luz de un punto (`zoneAt`) depende también de su altura. El camino que lo rodea sale de `PATH_EDGE`.
111.  **Lo hueco rueda redondo** (`PhysicsWorld.ts`): un tubo o una pieza torneada choca con 16 gajos, y cada gajo lleva puntos intermedios en su cara de fuera. Con solo los de los extremos, un aro no arrancaba en cuestas de menos de 11°.
112.  **La luz ambiente es de cada zona** (`view/zoneLight.ts`). Three.js la da igual en toda la escena, así que se retocan sus trozos de shader para que cada punto reciba la de su zona. Con una sola, según dónde está la cámara, una planta apagada se seguía viendo iluminada desde la otra. Los límites repiten los de `zoneAt`.
113.  **Los motores y las baterías van a la plataforma del coche** (`VehicleModel.deck`), se señale la parte que se señale. Un coche que se quedó en marcha se apaga al ir a ponerle o quitarle algo, y se queda donde está (`parkVehicle`). Lo mismo al pararlo a mano (`toggleRunning`): el documento no sabe hasta dónde ha llegado, así que se lo pregunta a la partida (`state/parking.ts`).
114.  **Fuera de la valla** (`level/road.ts`): el terreno son losas de 500 m, porque con una sola el choque perdería precisión. El cielo va con la cámara, y lejos de la nave el encuadre de las sombras también, a saltos de 20 m. La puerta (`runtime/Gate.ts`) distingue si la abrió un coche, para cerrarse sola, o alguien a mano.
115.  **Ayudas al conducir** (`Vehicle.ts`): sin velocidad máxima, un motor potente alzaría el coche hasta volcarlo o lo haría trompear. Se recorta el empuje si el eje delantero se descarga, se guarda agarre para ir recto y, a velocidad, se corrige el giro que no pide el volante.
116.  **Un cohete es una fuerza y un peso que baja** (`systems/engines/Rocket.ts`). Gasta empuje / 2000 m/s kilos por segundo, y su combustible es lastre del cuerpo, como un líquido. Si su mecanismo tiene un coche, solo lo enciende quien conduce.
117.  **Un recipiente no se pone en marcha, se usa** (`isMachine`, `canRun` en `mechanisms.ts`). La partida anota los que reciben líquido o calor (`takeStirred`), y el visor los añade a `running` sin pasar por deshacer (`stirVessels`). «Verter en…» usa lo mismo que verter a mano, sin nadie que lo lleve (`pourOver`).
118.  **Volar es cosa del mecanismo, no del coche** (`systems/flight`). Alas, hélices y paracaídas son fuerzas en un punto de cualquier cuerpo. Solo los mandos (`stick.ts`) necesitan un piloto: buscan el giro que pide y compensan lo que descentran los motores, pero como mucho con lo que da el aire que pasa por las alas. Por eso despacio no responden.
119.  **Las palas de una hélice no son un cuerpo**: a 2600 rpm, Rapier perdería precisión. Su giro es un número (`Propeller.ts`) que mueve un motor de gasolina corriente, y la reacción empuja la pieza hacia el otro lado. Como las ruedas del coche, pesan pero en marcha no chocan.
120.  **Lo que se rompe se quita de su cuerpo, no del documento** (`Mechanism.destroy`, `gone`): se van sus colisionadores, sus cuerdas y su líquido, y lo demás sigue donde estaba. Rehacer el mecanismo lo devolvería todo a donde se construyó. Vuelve entero con `restoreLost`, que el visor pide al construir. Dos piezas soldadas por otra que se quema siguen siendo un solo cuerpo.
121.  **El calor de un láser depende de su mancha** (`beams.ts`, `Fire.ts`): se sigue el borde del haz, que se abre con su divergencia y se cierra al pasar por una lente. Los grados que sube un material son los vatios que absorbe por su resistencia térmica, que baja al crecer la mancha. El fuego consume más deprisa que en la realidad: una tabla tardaría horas. Las máquinas no arden, aunque sean de madera.
122.  **Un globo es una fuerza y unos moles** (`systems/gases/Balloon.ts`): su volumen sale de la ley de los gases, y su empuje, del aire que aparta. Su colisionador no crece: el que se hincha va en la boca de un recipiente. El aire lo frena de forma implícita, porque pesa unos gramos.
123.  **Que un metal explote es cuestión de potencia** (`Mixture.ignite`): moles por velocidad de reacción por calor. No hay una lista de casos: el potasio explota con menos gramos que el sodio porque reacciona más deprisa. La onda (`GameRuntime.explode`) baja con la distancia y es cuatro veces la real, para que se note.
124.  **El giro del gizmo no es el de Three.js** (`editor/turning.ts`): aquel dependía de la distancia de la cámara. Se mide el ángulo del ratón en el plano del anillo y, de canto, lo que avanza a lo largo.
125.  **Lo que mide un termómetro no es la temperatura** (`Heat.ts`, `Thermometer.ts`): `Heat` sabe la de verdad, una por pieza más la de la mancha de cada láser, y el instrumento la estropea como el real. El de infrarrojos suma T⁴ por emisividad en 19 rayos y añade el reflejo del laboratorio; la sonda va con retraso. Los errores salen de ahí, no están programados.
126.  **La gráfica cabe siempre entera**: al llenarse se queda con una medida de cada dos y mide la mitad de seguido (`Thermometer.record`), dure el experimento un minuto o una hora.
127.  **Una placa calienta solo su cara** (`SKIN`): su caja entera de acero tardaría una hora. El líquido que tiene encima recibe toda su potencia, y ella queda algo más caliente que eso; una pieza se calienta por contacto.
128.  **El calor que pierde una pieza lo gana otra** (`GameRuntime.conduct`, `exchanged`): cada par se resuelve con su solución exacta, así que no se pasa del equilibrio con ningún paso. Un recipiente con líquido cuenta como su líquido. Una pieza grande y fría se sigue mientras le llega calor, aunque cada paso le suba milésimas: olvidarla lo perdía.
129.  **El jugador lleva las piezas fuera de la física** (`GameRuntime.carry`): mientras están en las pinzas su cuerpo está desactivado, y al soltarlas vuelve, quieto, en otro sitio. En un recipiente entran por su boca, no por donde se mira.
130.  **Un horno es su cámara** (`systems/thermal/furnace.ts`): `Heat` guarda la temperatura de dentro, con la poca masa de la fibra, y la caja queda casi fría. Lo que hay dentro no pierde calor al laboratorio (`Supply.leak` a 0): solo lo cambia con la cámara. El termostato corta la corriente de verdad (`Resistor.demanded`), así que el consumo se ve en el circuito.
131.  **La puerta del horno no es un cuerpo sólido**: es el mando de la pieza. Cerrada, `shutFurnaceAt` hace que la vista, la mano y el termómetro láser se queden en ella; un láser, en cambio, la atraviesa.
132.  **La llama de un soplete da calor según lo que le falta a la pieza para estar como ella**, no una potencia fija: por eso ninguna la pasa, y las pequeñas dejan escapar parte.
133.  **Fundirse es contar julios** (`Heat.absorb`): se suman desde «sólida y a punto de fundirse», y de ahí salen la temperatura y la parte líquida. Al enfriarse se recorre el mismo camino al revés, así que no se pierde nada.
134.  **El metal fundido es otro cuerpo** (`GameRuntime.collapse`): la pieza se quita de su mecanismo, como una quemada, y en su lugar cae un disco con su mismo id y su volumen, tan ancho como el hueco en el que está. `shapesOf` da las formas de ahora; `getEntityShapes`, las construidas.
135.  **El hielo empieza a contar cuando se usa** (`isStored`): su temperatura de partida no es la del laboratorio, y si contara siempre se derretiría mientras se construye.
136.  **En los vasos también se flota**, pero lo que se hunde no les sube el nivel: eso solo lo hacen los depósitos.
137.  **Una colada lleva su receta** (`Casting.parts`, `materials/alloys.ts`): kg de cada metal puro. La aleación, su volumen y su punto de fusión salen de ella, así que volver a fundir bronce con más cobre da lo que toca. `pieceOf` da la pieza tal como es ahora; el documento sigue teniendo la construida.
138.  **El metal de un recipiente no es un cuerpo que choca** (`carryCasts`, `setGhost`): se mueve con él, y los rayos lo encuentran. Tiene la forma exacta del hueco, y con colisionadores temblaría contra sus paredes.
139.  **Sacar una pieza del molde cambia el documento** (`keepCast`): quita las piezas fundidas y pone la nueva, en un solo paso que se deshace. Es lo único de la fundición que se guarda.
140.  **Una máquina se estropea por su temperatura entera** (`systems/thermal/endurance.ts`, `GameRuntime.scorch`), no por la de la mancha de un láser. Usa la misma avería y la misma reparación que una sobrecarga, y no se repara mientras siga por encima de su límite. Lo que vive de calentarse, como una placa o una bombilla, no tiene límite.
141.  **El molde a medida es una pieza dibujada más** (`sketchMould`): su dibujo va en los mismos parámetros que el de una pieza a medida, y por eso pasan de una a otra sin traducir nada. Se vierte por el punto más metido del hueco (`deepestPoint`), porque el centro de una L o de un aro es pared.
142.  **El soplete de la mano no es una pieza** (`GameRuntime.aimTorch`, `HandTorch`): la sesión guarda sus ajustes y el mundo no cambia. Su llama es la misma que la de los otros (`blow`), con el id `HAND_TORCH`.
143.  **Un bidón arde como cualquier pieza, pero acaba en una bola de fuego** (`GameRuntime.burst`): su radio sale de los kilos de gasolina, y durante un momento prende lo que tiene a la vista (`engulfed`). Con menos de un 2 % cuenta como vapor y la mecha es cero.
144.  **Un cohete prendido por el fuego deja de obedecer** (`Rocket.isAblaze`): arde aunque su mecanismo no tenga conductor o su mando esté a cero. Si estaba parado, el fuego pone en marcha su mecanismo entero, como al calentar un vaso.
145.  **El chorro de un cohete es la llama de un soplete enorme** (`GameRuntime.blast`): mismo rayo y mismo reparto del calor, con lo que alcanza prendido al momento. Mide lo que se ve de él.
146.  **Un motor arde por su depósito** (`burst`, `Mechanism.spoil`): cuenta su temperatura entera y no la mancha de un láser, y al reventar no desaparece, porque dejaría sueltas las piezas que mueve.
147.  **El extintor tampoco es una pieza cuando se lleva en la mano** (`GameRuntime.aimExtinguisher`, `handTools.ts`): como el soplete, la sesión guarda sus ajustes. `Fire.douse` decide si apaga, deja brasas o empeora el fuego, y `extinguish` se lleva el calor con `exchanged`.
148.  **Lo mojado es una resistencia más del circuito** (`Circuit.puddles`): une los bornes de la pieza mientras no se seca. Que salte el enchufe, que se funda un cable o que a 12 V no pase casi nada sale de resolver la red; lo único puesto a mano es que por encima de 50 V el aparato se avería.
149.  **Una máquina eléctrica se estropea antes de arder, y no desaparece** (`isAppliance`, `outlivesFire`): quemar un motor dejaría sueltas las piezas que mueve.
150.  **La lluvia no son gotas** (`GameRuntime.rain`): cuatro veces por segundo se mira qué hay en el patio sin nada encima, con un rayo hacia arriba, y solo entre lo que puede mojarse, arde o está caliente. Un tejado construido por el jugador protege de verdad.
151.  **Recoger lluvia va 60 veces más deprisa** (`HASTENED`): un temporal de 40 mm/h deja 4 cm en una hora, y no se vería. Lo que apaga, moja y enfría no se acelera. Cuenta el área de la boca, no la del recipiente.
152.  **El cronómetro va con la física** (`Sprint`): suma los pasos simulados, no el reloj, y reparte el paso en el que se cruza cada línea. Así un tirón del PC no cambia la marca.
153.  **Las marcas no van en el laboratorio** (`recordStore`): son del jugador, como el progreso de las lecciones. Si fueran en el documento, deshacer las borraría y una copia del laboratorio traería las de otro.
154.  **En el aire, el morro sigue la trayectoria** (`Vehicle.balance`): es una ayuda, no física. Al dejar la rampa primero las ruedas de delante, el coche cabecearía hasta caer de morro. Con alas no actúa.
155.  **Un salto acaba al primer golpe, no al apoyar ruedas** (`Jump`): si rebota de morro o de techo, lo delata un cambio brusco de velocidad hacia arriba.
156.  **Los astros no son cuerpos de Rapier.** Una mesa de órbitas y lo que lleva encima son un solo mecanismo (`tablesOf`), pero a los astros los mueve `Orbits`, en kg, m y s de verdad: a la escala de la mesa, sus fuerzas no caben en un motor de física. Para señalarlos, `GameRuntime.pick` los busca aparte.
157.  **Las órbitas se integran con salto de rana** y con pasos que marca la pareja más rápida. No pierde energía vuelta tras vuelta, y el año no se acorta. Si no da tiempo a calcular lo pedido, el tiempo de la mesa va más despacio y se avisa: antes lento que falso.
158.  **La velocidad de un astro es un tanto por ciento** de la de una órbita redonda alrededor de lo que manda donde está, por su esfera de Hill (`centersOf`). Así un planeta recién puesto ya da vueltas, y una luna sigue a su planeta.
159.  **Los sistemas de verdad son datos** (`systems/astronomy/systems.ts`): masas, semiejes y excentricidades. Cada planeta empieza en su punto más cercano al Sol, donde su velocidad es perpendicular y basta con un número. Los periodos no se escriben en ningún sitio: salen de la gravedad, y las pruebas los comparan con los reales.
160.  **Los eclipses se buscan a pasos de una hora** (`Orrery.watch`): el tiempo de la mesa puede correr días por fotograma, y una sombra dura unas horas. Sin estrella en la mesa, la luz viene de `FAR_SUN`; la vista usa la misma, así lo que se lee es lo que se ve.
161.  **El cielo se calcula, no se guarda** (`ephemeris`): todo son direcciones ecuatoriales, y una sola matriz (`horizonAt`) las gira a la sala. Las pruebas son citas de verdad, como el eclipse de 2026.
162.  **La cúpula no recibe el sol** (`zoneLight`): está fuera del mapa de sombras, que habría que agrandar para todo el patio. Como no tiene ventanas, el shader apaga ahí la luz direccional. El catálogo se carga al acercarse, y los nombres van en una textura y una malla (`skyLabels`): 120 rótulos sueltos serían 120 dibujos.
163.  **La mesa de órbitas nace fijada** (`createEntity`): quien anda es un cuerpo cinemático, y si se mete bajo el tablero lo arrastra pese lo que pese. Subirle la masa no lo arregla.
164.  **El cielo desde un astro sale de la mesa** (`Orrery.skyFrom`): direcciones y tamaños de verdad, no los ampliados que se dibujan. El plano de la mesa es la eclíptica, así cuadra con las constelaciones. Al llegar se busca la hora en que lo más grande está alto: si no, podría quedar bajo el horizonte.
165.  **Un eclipse depende de medio kilómetro por segundo** (`eclipses`, `ephemeris`): se calcula desde la ciudad, no desde el centro de la Tierra, y con `astronomy-engine`, porque un error de una centésima de grado convierte un total en parcial. El Sol y la Luna se dibujan cuatro veces más grandes, y cerca del Sol se amplía igual lo que los separa (`spreadFrom`): se tocan cuando se tocan de verdad.
166.  **La cúpula frena la mesa** (`Orrery.watched`): a varios días por segundo, un eclipse cabe en un fotograma. Solo mientras alguien mira el cielo desde uno de sus astros.
167.  **Lo único que sale a internet es lo escrito en el buscador de ciudades** (`citySearch`). Si falla, se busca en la lista propia y se avisa.
168.  **Una luna se puede dibujar más lejos de lo que está** (`away`, `Orrery.spreads`): a la escala de los planetas, la Luna quedaría a 2 mm del centro de la Tierra. Los cálculos usan la distancia de verdad y solo se estira lo que se dibuja; a escala real no se estira nada.
169.  **El cielo está en los ejes del año 2000, y el horizonte se lleva a ellos** (`horizonAt`): la hora sidérea cuenta con el eje de la Tierra de la fecha, que gira. Mezclarlos adelantaba el Sol minuto y medio.
170.  **Lo débil tiene un aumento a partir del que se ve** (`zoomFor`, `tier`): los nombres van todos en la misma malla y es el shader el que los enseña y los encoge al ampliar.
171.  **Los nombres del cielo se reparten el sitio** (`labelRoom`, `spreadLabels`): varias veces por segundo se ve cuáles chocan en la pantalla; el menos importante se aparta y, si no cabe, no sale.
172.  **El ocular tiene su propio lienzo** (`ui/telescope`): mide en partes del campo, no en metros, y así no se pierden decimales con un disco de 20 segundos de arco. Se carga al mirar por primera vez.
173.  **La cara que se ve de cada astro sale de sus ejes** (`axesOf`), contando lo que tarda la luz. Las sombras de las lunas, de los anillos y del planeta se calculan en el shader, sin luces de three.js.
174.  **Plutón lleva su propio fondo** (`plutoStars.json`, de Tycho-2): las estrellas débiles de su camino entre 2015 y 2035. El catálogo general se queda en la magnitud 6, y sin ellas no se notaría que se mueve.
175.  **La óptica es otra pasada** (`Lens`): se dibuja el cielo perfecto y encima se aplican nitidez, luz, color y giro, que salen de `systems/astronomy/optics.ts`. Quien dibuja los astros no sabe por qué telescopio se mira; solo el campo y la magnitud límite.
176.  **Nada del nivel puede cortar el paso a la puerta de la carretera** (x −20,6): `Gate.test.ts` lleva un coche hasta ella.
177.  **Una lección puede hacerse por el telescopio** (`telescope: true`): su contexto lleva a qué se apunta y con qué óptica, el panel se enseña junto a los mandos, y un botón lleva hasta él.
178.  **Las lunas de Saturno son elipses ajustadas a JPL Horizons** (`moons.ts`), porque `astronomy-engine` solo trae las de Júpiter. `moons.test.ts` las compara con posiciones publicadas. Mimas no está: su vecina la adelanta y la retrasa 43°, y una elipse no lo recoge.
179.  **Un dron es cualquier cuerpo con una controladora** (`Autopilot.ts`): manda en los rotores eléctricos soldados a él, estén donde estén. Pide una fuerza y un par, y `allocation.ts` los reparte por mínimos cuadrados entre lo que da cada rotor: primero no volcar, luego sostenerse y al final no dar vueltas. Por eso no hay un caso para cada número de rotores ni para cuando uno falla. Lo que tira de él, como el viento, una carga o una cuerda, se mide en cada paso y no se acumula: acumulado, un dron atado seguía empujando hacia arriba al pedirle que bajara. La corriente pasa por la controladora (`Regulator`), que gasta los vatios de sus hélices.
180.  **El mando de un dron no mueve al jugador** (`GameRuntime.takeRemote`): se queda donde está y solo va la cámara. Sus teclas son un sitio aparte, `pilot`, y pueden repetir las de andar. Al soltarlo, la controladora posa el dron sola.
181.  **Una herramienta en la mano no es una copia** (`GameRuntime.stow`): la pieza sigue en el documento, pero para todo lo demás es como si no estuviera, y al dejarla vuelve a su sitio. Las de la mesa de química son decorado (`LevelPiece.tool`) y solo se ocultan. Al construir se dejan solas.
182.  **Ninguna luz atraviesa el edificio** (`level/walls.ts`): las farolas y las lámparas de cada sala no tienen mapa de sombras, que costaría seis dibujos de la escena por luz. `BARRIERS` describe muros, forjado y cubierta con sus huecos, y el shader (`zoneLight`) mira por cuál pasa la recta hasta la luz; la persiana, según lo abierta que esté. Los muros van como datos y en un solo bucle para todas las luces: escritos uno a uno, el primer arranque pasaba de 18 a 83 s. En calidad baja sirve también para el sol y los focos. Un muro o una ventana nuevos van ahí.
183.  **Aparatos** (`entities/apparatus.ts`, `systems/apparatus`, `runtime/Workbench.ts`): lo que mide o lleva un experimento dentro declara `apparatus` (qué es) y `panel` (dónde está su pantalla). Cada clase es un `Apparatus` puro con un `step` que solo ve el laboratorio por `Surroundings` (posturas, fuerzas, cuerdas, rayos, líquidos), y da una lectura genérica: magnitudes con etiqueta, valor y unidad. Con eso valen para todos la misma pantalla (`panelScreen`), el mismo apartado del inspector, el cuaderno y las lecciones (`gaugeOf`). Un aparato nuevo es un modelo, una clase y su `case`.
184.  **La balanza mide fuerza**: con física, el impulso de los contactos partido por el paso; con todo parado, la masa de lo que hay apilado por la gravedad. **La barrera de luz** no se conforma con pasos de 1/60 s: bisecciona el instante llevando el rayo hacia atrás con la velocidad de lo que lo corta. El tiempo entre dos barreras va de mitad a mitad del paso, que es cuando se lleva la velocidad media que marca cada una.
185.  **Cuaderno** (`systems/notebook`, `state/notebookStore.ts`, `state/measuring.ts`): vive en `localStorage`, no en el laboratorio, así que no toca su formato. Una columna es el tiempo, algo escrito a mano o una magnitud de una pieza. `fitAll` prueba recta por el origen, recta, potencia, exponencial y parábola, y ordena por Akaike: cada número de más en una fórmula tiene que ganárselo. Un exponente a menos de 0,04 de uno de los de las leyes de verdad se redondea a él.
186.  **Experimentos ya montados** (`src/experiments`, `level/experiments`): datos puros respecto al centro de una mesa. Los usan los botones del cartel de la mesa (`state/experiments.ts`), la biblioteca y las lecciones (`onTable`). Lo que pone un cartel lleva `mesa-<id>-` en el identificador: así se recoge al cambiar de experimento sin tocar nada del jugador.
187.  **Imanes** (`systems/magnetism/poles.ts`, `runtime/Magnets.ts`): un imán son dos polos algo metidos en sus extremos, con el momento que da su volumen: de lejos el campo es exacto y junto a la cara se aparta menos de un 20 %. El hierro (piezas de acero) atrae como si reflejara el imán en su cara más cercana, con menos fuerza cuanto más pequeña es la pieza: exacto para una plancha y, de lejos, para una bola. La fuerza entre dos imanes se promedia por el camino que recorren en el paso (`PATH`); con la del principio, uno que rebotaba en otro salía disparado con más energía de la que traía.
188.  **Un tubo de metal frena** con `F = −k·v`, y k es la fórmula del tubo fino. Frena tanto que un paso explícito temblaría: la fuerza se calcula contando ya con lo que caerá en ese paso. Solo frenan los tubos, no las planchas.
189.  **El rotor de bobina es un motor sin constante propia** (`winding`): la suya sale del campo que cruza la bobina en cada paso, `K = 2/π·N·A·B`. Con ella sirven tal cual el motor y el generador del circuito. El norte está al fondo de la nave (−Z), y los nombres de los polos van con él.
190.  **Presión por sitios** (`Settings.vacuumAt`): una campana de vacío cambia la presión solo de lo que tiene su centro dentro. La preguntan los recipientes (a cuántos grados hierven), los globos (cuánto ocupan) y el rozamiento del aire; fuera de ella, `null` y todo sigue como siempre. La curva de ebullición es la de Antoine (`systems/gases/pressure.ts`).
191.  **El agua que hierve en frío** saca el calor de sí misma, poco a poco (`COLD_BOIL`), y su vapor llena la campana: por eso la bomba no baja de la presión de vapor mientras quede agua.
192.  **Un aparato puede mover un eje** (`Surroundings.drive`): la máquina de vapor es un motor con `drive` a 0 que pide velocidad y ganancia en cada paso. La unión se crea sin tope de par, porque Rapier recortaría con él todo lo que pidiera después. `runs: true` hace que una pieza así se pueda poner en marcha.
193.  **La caja de moléculas** simula 140 bolas que chocan, a cámara lenta (`SLOWED`), y mide la presión por sus golpes: sale la de `nRT/V` con un 15 % de margen, que es el ruido de contar tan pocas.
194.  **El sonido son tonos puros** (`systems/waves/sound.ts`): cada aparato que suena da su nota, su presión a un metro y por dónde va su onda. `hear` calcula lo que llega a un punto que se mueve (distancia, Doppler y fase) y `mix` junta los que tienen la misma nota sumando sus fases: de ahí salen las zonas de silencio. El micrófono y el oído del jugador usan lo mismo, y `SoundEngine.setTones` lo hace oír.
195.  **La cubeta de ondas** (`systems/waves/RippleTank.ts`) resuelve la ecuación de ondas en 150 × 100 celdas, con orillas que se tragan las olas. Interferencia, difracción, refracción y enfoque no están programados: salen solos.
196.  **Lo lento lleva un mando «Acelerar»** (`paceOf` en `systems/apparatus/chemistry.ts`): a cero va a ritmo real; si no, multiplica el tiempo solo de ese aparato, y su pantalla lo dice. El laboratorio sigue a su paso.
197.  **El destilador** (`systems/chemistry/separation.ts`) busca a qué temperatura hierve la mezcla con Antoine y Van Laar, y cuánto alcohol lleva su vapor. Que no se pase del 96 % sale de ahí, igual que hervir antes con menos presión.
198.  **Un diodo puede tener resistencia propia** (`resistance`): la cuba de electrólisis es eso, 1,8 V de los que no baja y los ohmios de su líquido.
199.  **La mesa vibratoria es un cuerpo que manda sobre los demás** (`DynamicBody.leads`): dinámico, para que las miradas y los apoyos lo traten como a cualquier pieza, pero sin gravedad ni giro y con 200 toneladas de más, así que nada la frena. Cada paso va a donde le toca (`Mechanism.shake`), y el rozamiento arrastra lo que lleva encima.
200.  **El edificio de prueba** (`systems/materials/quake.ts`) es un péndulo del revés con la regla de 10/pisos hercios. Lee cómo se mueve su base de la propia pieza, así que vale sobre cualquier cosa que tiemble. El sismógrafo hace lo mismo con una masa colgada.
201.  **Lo que se ve al microscopio** (`engine/rendering/specimens.ts`) se dibuja en µm, siempre igual para la misma preparación: al cambiar de objetivo se ve la misma muestra más de cerca, y solo se dibuja lo que cabe. Las que no se mueven se dibujan una vez.
202.  **Lo vivo son funciones del tiempo** (`systems/biology/growth.ts`): bacterias que se duplican según su temperatura (modelo de Rosso) y plantas que dependen de los días, la luz y el agua. Así da igual cuánto se acelere: el resultado es el mismo.
203.  **El azar cuántico es de verdad azar, pero repetible** (`systems/quantum/particles.ts`): cada aparato tiene su dado con semilla fija. Las cuentas siguen una distribución de Poisson, y los fotones de la doble rendija se sortean uno a uno según el patrón de interferencia.
204.  **Lo que frena un rayo** (`Surroundings.crossed`) sale de cruzar la escena de ida y de vuelta: por dónde entra y por dónde sale de cada pieza, y su densidad media. El contador lo pasa a g/cm², que es lo que cuenta para cada tipo de rayo.
205.  **Un disparo se resuelve de una vez** (`systems/apparatus/ballistics.ts`): el cañón busca, en orden, lo que su línea de tiro cruza, y `systems/ballistics/impact.ts` da la velocidad de salida. Lo que se ve es a cámara lenta: cada placa guarda su impacto hasta que llega la bala.
206.  **El fuego de ensayo** (`systems/ballistics/furnace.ts`) sigue la curva ISO 834 y calcula el calor en doce capas de la placa, con el agua que se evapora y lo que se quema. Falla cuando la cara de atrás sube 140 °C, como en la norma.
207.  **El sótano** (`level/basement.ts`) ocupa un hueco en la losa de la nave y en la del terreno. Es una zona de luz más, y todo lo que está por debajo del suelo es suyo. Las escaleras nuevas salen todas de `level/flight.ts`, y los paneles de secciones, de `level/directory.ts`.
208.  **Un avión solo tiene los mandos que lleva puestos** (`VehicleModel.tail`): el tope de cada uno sale de la superficie de la cola por su brazo, y de los alerones. El ala se calcula en dos mitades, que frenan el alabeo, y la cola, como dos alas sin curvatura. El coche con alas sigue como estaba.
209.  **El circuito de aros** (`systems/vehicles/Rings.ts`, `level/rings.ts`) mira si en un paso se ha cruzado el plano del aro siguiente por dentro y en su sentido. Vale para aviones y drones, y la mejor vuelta se guarda como las demás marcas.
210.  **El suelo depende de dónde se esté** (`floorUnder` en `level/zones.ts`): lo que se hunde sale al suelo del sótano si está en él, y si no, al de la nave.
211.  **Una bala da en cualquier pieza** (`Gun.pierce`): su material se trata como la placa que más se le parece (`plateLike`), con el grosor que cruza el tiro. Los agujeros van con la pieza y no se guardan. Lo que está quieto se pone en uso antes de recibir el golpe (`rouse`), y lo mismo alrededor de una carga.
212.  **Una opción se cambia a pie** si la pieza dice cuál en `swaps`. Es un cambio más del documento, así que se puede deshacer.
213.  **La vagoneta** (`systems/vehicles/Sled.ts`) no se apoya en los raíles: su cuerpo solo puede moverse a lo largo de Z. Así no descarrila a 500 km/h. La zona de frenado limita su velocidad a la que aún permite parar. Las medidas de la vía están en `entities/mechanics/sled.ts`, que también usan el escenario y el editor.
214.  **Recogerla** (`state/sled.ts`) la apaga y mueve sus piezas del documento a la salida: por eso vuelve entera y llena. Encaja en la vía al editarla (`editor/onRail.ts`), dentro de la misma comprobación que impide atravesar el suelo.
215.  **Una onda se para en el edificio** (`isShielded` en `GameRuntime`): un rayo desde la explosión hasta cada pieza, sin contar las del jugador. Las energías van en kJ. Un cristal suelto se rompe por la presión que le llega, la misma que marcan los sensores.
216.  **Golpear no es encender** (`nudged`): lo que se pone en uso por un disparo o una onda obedece a la física, pero con la corriente en espera. Cambiar su opción a pie (`swaps`) tampoco lo rehace.
217.  **Rapier recorta a 400 m/s por su unidad de longitud** (`liftSpeedLimit` en `PhysicsWorld`): mientras algo pasa de 60 m/s se multiplica por 100 y se dividen igual las tolerancias, así los contactos no cambian. También sube el umbral para dormirse, y por eso cada pocos pasos se despierta lo que aún se mueve.
218.  **El máximo del inspector y el de la pieza son dos** (`limits.ts`): `max` es el de serie, que el jugador cambia en Configuración, y `ceiling`, el absoluto. Al abrir un laboratorio solo cuenta `ceiling`: bajar un límite no toca lo ya puesto.
219.  **Las vías son una lista** (`RAILS`): cada una con su largo, su frenado y los cohetes de su vagoneta. La vagoneta sabe cuál es la suya por dónde está al ponerse en marcha.
220.  **El estampido lo lleva la onda** (`SonicBooms` en `systems/vehicles/sonic.ts`): suena cuando el cono de Mach alcanza a la cámara; si está detrás, cuando el sonido vuelve hasta ella. Si lo que corría frena antes, la onda sigue sola a la velocidad del sonido. Quien va dentro no lo oye: `rideMach` mueve su temblor (`buffetAt`), el ruido del aire (`airRoar`) y lo que deja de oír de los cohetes (`leftBehind`).
221.  **El aerogenerador no es un mecanismo de eje** (`Turbine`): su cabeza y sus palas solo se dibujan girando, y en el circuito es una fuente como la placa solar, con los vatios que le deja el viento. Unas aspas montadas en un motor sí pasan por la física.
222.  **El cuadro eléctrico es una pieza y dos sistemas:** en el circuito, contactos entre sus bornes con la batería como barra común (`devices/Switchboard.ts`); en los aparatos, las cuentas y la pantalla (`apparatus/Switchboard.ts`, `balanceScreen.ts`). La carga no se deduce de la tensión: `Circuit` sigue los cables hasta las baterías y se la da.
223.  **La hora que pasa va aparte del laboratorio** (`state/daylight.ts`): cada minuto sería un cambio que deshacer y que guardar. Manda mientras no cambien la hora puesta (`withMoment`), y se guarda con lo demás. Con un sitio (`SimulationRules.place`), el sol sale de su latitud, su huso y la fecha (`entities/sun.ts`); una prueba lo compara con el del planetario. Lo que consuma la hora debe leer `rulesNow`, no el laboratorio.
224.  **Las centrales son fuentes como el aerogenerador:** en el circuito comparten su modelo, y alguien les dice los vatios que pueden dar. A la de agua, la instalación de tuberías (`Hydro`, en `fluids/devices.ts`: una tobera, sin eje en la física); a la de vapor, su aparato (`SteamPlant`), con `generate`.
225.  **Los sobrantes del cuadro solo cuentan sol y viento:** si el agua o el vapor encendieran la salida 3, una bomba subiría el agua con la que baja. La casa con batería de agua (`experiments/storage.ts`) es la misma en la biblioteca y en su lección.
226.  **Las bombillas no son luces de Three.js:** van en una lista del shader (`zoneLight.ts`), que cada punto recorre saltando las que están a más de 7 m. Así alumbran hasta 16 a la vez, en vez de 2.
227.  **El motor a reacción es un cohete que respira:** usa el mismo campo `rocket` de las piezas, con `fan`, y así comparte montaje, chorro y tecla. Lo que cambia es `Turbojet`: tarda en coger vueltas, y su empuje sale del aire y de la velocidad.
228.  **La vista desde fuera de la vagoneta es de la sesión** (`chasing`), no de la partida: el jugador sigue en su sitio, y por eso el estampido no suena mientras la cámara viaja con ella.
229.  **Un avión se inclina más cuanto más corre, y solo con altura:** a 300 km/h, con la inclinación de la avioneta, el giro tendría 830 m de radio; pero en un giro cerrado baja unos quince metros, así que cerca del suelo no se le deja.
230.  **Con el ratón se pide un rumbo, no un giro:** `FlightControls` guarda el gas y convierte la mirada en `aim`; `stickTorque` calcula la inclinación que hace falta para ir hacia allí. La vista es entonces respecto al mundo. La simulación no sabe de ratones, y las pruebas pueden pedir rumbos.
231.  **La palanca pide a qué ritmo gira, no cuánto:** `StickControls` la mueve con el ratón y la devuelve al centro; centrada, el avión mantiene inclinación y pendiente. Así un ratón, que no tiene centro, sirve de palanca.
232.  **En tercera persona se alcanza desde la cabeza:** quien mira qué hay delante usa `sightOf(camera)`, que descuenta lo que la cámara se ha alejado. Lo que se lleva en la mano se dibuja respecto a la cámara, y por eso entonces se vuelve a primera.
233.  **El personaje se cose en el juego:** `scripts/personajes.mjs` junta los modelos de Quaternius en un archivo por cuerpo, con un esqueleto y sin normales; `figure/smooth.ts` los suaviza al ponerse cada prenda, y así ocupan 2,3 MB y no nueve. La bata no está en el modelo: `wardrobe.ts` corta el faldón a la medida del pantalón que tapa.
234.  **Andar y correr van con los metros, no con el reloj:** el punto del paso sale de lo que se ha avanzado, para que los pies no patinen. Sentarse y saltar se doblan encima de estar de pie, y los pies, que en ese esqueleto no cuelgan de la pierna, se llevan con ella.
235.  **La pantalla mira a quien coloca:** `placeFragment` recibe hacia dónde está quien mira y vuelve la pieza a cuartos de vuelta si `hasFront`. Todo lo que se lee va en la cara +Z de la pieza; un aparato nuevo que siga esa norma se orienta solo.
236.  **Las unidades son cuentas:** la calculadora lleva cada cantidad en el SI con los exponentes de sus dimensiones, y el conversor lee sus unidades con el mismo lector (`unitOf`). Radianes y vueltas cuentan como 1, pero se recuerdan: así `3000 rpm en Hz` da 50, y si el 2π es dudoso se avisa en vez de elegir.
237.  **Una opción se retoca con ceros:** los parámetros `tunes` del cañón valen 0 si son los de la munición elegida (`loadOf`), y así las partidas antiguas y las 22 de serie no guardan nada. Se cambian en marcha, como la propia opción, y al elegir otra vuelven a 0. La velocidad sale de lo que se expanden los gases, ajustada para que cada una dé la de su ficha.
238.  **Lo que apunta se lee por los dos lados:** si importa hacia dónde mira la pieza (cañón, barrera, varilla o rayo), su pantalla lleva `both` y se repite en −Z con la misma imagen. Volverla hacia quien coloca no basta: al girarla para apuntar, quedaría detrás. La cara de atrás tiene que estar libre a la misma distancia.
239.  **Una pantalla se dibuja con los píxeles que se ven** (`useScreen`): el alto del dibujo sale de su tamaño, la distancia y el zoom, a saltos y con margen para no cambiar sin parar. Así de cerca es nítida y de lejos gasta menos que con una resolución fija; y al no sobrar píxeles no hace falta reducirla, que es lo que emborronaba las cifras.
240.  **Fuego, humo y vapor en una sola llamada de dibujo** (`effects`): cada vista añade en cada fotograma sus bocanadas, lenguas, chorros y chispas, y `EffectsView`, que va la última, los ordena de lejos a cerca y los envía. Son planos que miran a la cámara con ruido que los deshace; el humo recibe la luz de su zona como lo demás, y el fuego se suma y no necesita luz. Nada de esto añade luces: cambiar su número recompila todos los materiales.
241.  **Un estampido se calcula muestra a muestra** (`blasts`) y no con osciladores: el golpe de presión dura menos de un milisegundo, y es lo que lo hace creíble. Lo demás lo pone la sala (`rooms`): el eco de cada una se genera una vez y se aplica con un `ConvolverNode`. De lejos llega tarde, sin agudos y casi todo eco, y todo pasa por un limitador.
242.  **Lo que hierve sale de `boilOf`** y lo comparten las burbujas, el vapor, la superficie y el sonido, para que cuenten lo mismo. Las burbujas se traen hacia quien mira en profundidad, solo si la pared es transparente: el líquido se dibuja entero y las taparía.
243.  **Fundirse deforma la malla, no la física** (`slump`): la pieza se parte en triángulos pequeños y se hunde según el calor latente que lleva absorbido; al perder la forma del todo la sustituye su colada, como antes. Se recalcula solo cuando cambia algo más de un 1 %.
244.  **La llama deja una mancha caliente** aparte de la pieza entera (`Heat.lick`): su temperatura sale de lo que da la llama contra lo que se va hacia dentro (`patchOf`, según conductividad y grosor), por los lados y al aire. La pieza entera recibe lo mismo que antes, y solo ella se funde: la mancha no pasa de donde funde el material. `HotSpots` la pinta volviendo a dibujar la malla, sumando luz solo cerca del punto.
245.  **Cortar es quitar celdas** (`kerf`): la cara más grande de una pieza de caras planas se divide en una rejilla, la llama se come las de su alcance según los J que le sobran, y lo que queda se vuelve a partir en rectángulos para los choques y en una malla cerrada para verlo. El trozo unido a algo sigue siendo la pieza; los demás son cuerpos sueltos sin ficha (`Cuts`). El acero no hace falta fundirlo: con oxígeno arde desde 900 °C.
246.  **Soldar con llama no toca el documento**: une los cuerpos como un gancho mientras dure el mecanismo. Así no se rehace nada a mitad de una simulación, ni queda en el laboratorio guardado.
247.  **La luz del humo se cuenta por esquinas** y no por píxel: hay 17 luces, y una bola de fuego son decenas de capas superpuestas. Pasa de unos 30 a 44 fps con ella delante, casi lo mismo que sin ella.
248.  **El maniquí es una nube de cubitos de gel** (`Gel`) de 2,5 cm sobre un cuerpo hecho de huesos redondeados (`figure`). Balas, ondas, golpes y fuego solo hacen una cosa: quitar gel, calentarlo o enturbiarlo. Lo que deja de estar unido se suelta solo, sin decidir de antemano por dónde se parte. La malla sale de restar lo perdido a la distancia a la piel, y para los choques basta una caja por parte del cuerpo.
249.  **Lo que le pasa al maniquí lo guarda `Dummies`, no su mecanismo ni el documento**, como los cortes: se puede herir aunque nada esté en marcha, y no se guarda. No usa el fuego ni el calor por piezas, porque arde y se funde por zonas; a cambio, avisa a `Fire` de lo que toca.
250.  **Un golpe es un cambio de velocidad en pocos pasos** que no viene de la gravedad ni de una onda. Los g son la media de 0,05 s, y atado a un vehículo solo sufren sus uniones; suelto, también se aplasta por donde da.
251.  **El maniquí es rígido hasta que hace falta.** De pie, once cuerpos unidos no se tendrían. Al notar un golpe, una onda o al inclinarse más de 14° (atado, solo con golpes) pasa a tener un cuerpo por parte, unido por el punto en el que se dobla; la cadera sigue siendo la pieza. Los topes y el rozamiento de cada unión los pone `Dummies.hold` antes de cada paso, con pares iguales y opuestos: Rapier no pone topes a una rótula. El par se calcula con los tres ejes a la vez y con la inercia de cada cuerpo en su centro, así nunca añade más giro del que quita; eje a eje, en un choque a 300 km/h cada paso empeoraba el anterior y todo salía disparado. El aire frena cada parte por separado. Las partes unidas no chocan entre sí. Al romperse, los trozos se cuentan siguiendo las uniones: una mano apoyada en el muslo no lo une a él.
252.  **La piel se dibuja con huesos**, uno por parte, y a 4,5 cm de una unión va con las dos: así se dobla sin abrirse ni rehacer la malla. Los daños siguen guardados en el cuerpo sin doblar.
253.  **`stuffOf` dice cómo se porta un maniquí de otro material:** a qué placa se parece ante una bala, cuántas veces más que el gel aguanta, y si se funde o arde. Es una comparación sencilla, no un cálculo de estructuras.
254.  **La pista de choques** (`crashTrack.ts`, `state/crash.ts`) usa piezas normales: un coche y un maniquí. `GameRuntime.startTow` tira del coche hasta la velocidad pedida y lo suelta en cuanto algo lo frena. Los acelerómetros (`Dummies.measure`) guardan 0,35 s de cabeza, pecho y cadera por cada golpe de más de 6 g, y `injury.ts` saca de ahí el índice HIC. A 60 pasos por segundo, el pico es la media de 17 ms: sirve para comparar, no como el dato de un ensayo real.
255.  **Cinturón, airbag y casco** (`Dummies.restrain`, `Dummies.cushion`, `dummyGear.ts`). Al chocar, un maniquí atado deja de ser parte del vehículo: `restrain` lo une a él con impulsos limitados a la fuerza de cada banda, que nunca le dan más velocidad de la que llevaba, y el asiento solo empuja. Las piernas y los brazos no chocan con el vehículo; el pecho y la cabeza, sí. El airbag solo frena lo que avanza hacia él. El casco retrasa la velocidad de la cabeza mientras quede espuma: ayuda en golpes flojos, y poco o nada cuando el golpe es largo o la aplasta entera.
256.  **La repetición** (`game/runtime/Replay.ts`) guarda 15 s de cómo queda todo tras cada paso, y solo lo que cambia: cuesta 0,04 ms por paso. Mientras se ve, `GameRuntime.advance` no hace nada y `poseOf`, `lumpPose`, `isGone`, `apparatusOf` y `takeBangs` contestan con lo guardado, así que las vistas no saben que es una repetición. `timeFlow.ts` frena el reloj de la escena, y con él todos los efectos. El gel se ve con los agujeros que tiene ahora; si se partió, entero hasta entonces.
257.  **Los coches se abollan** (`systems/vehicles/crumple.ts`, `game/runtime/Dents.ts`). Cada extremo de `VehicleModel.crumple` son seis franjas que buscan con rayos lo que tienen delante. Si pararlo pide más fuerza de la que aguanta el metal, dejan de chocar y ceden siempre con la misma fuerza, sin devolver nada; al acabar, el coche choca con su forma nueva y pesa lo mismo. A 60 pasos por segundo, un choque a 60 km/h dura unos cuatro pasos: por eso se calcula con lo que recorrerá en el paso, y no con lo que ya ha entrado. `dentLook.ts` arruga la chapa con la misma cuenta.
258.  **El túnel de viento** (`windTunnel.ts`, `AirLoads.ts`, `systems/flight/slice.ts`) junta dos cuentas. Lo que marca la balanza sale de la forma: dos rejillas de rayos, desde delante y desde detrás, dan el área y lo de frente que está cada cara, y `drag.ts` saca de ahí el coeficiente; las alas usan `wingLoad`, como al volar. El humo es una simulación del aire de Boltzmann en rejilla de un corte de 150 × 60 casillas: enseña dónde se despega y los remolinos, no cuánto empuja. Fuera del túnel, una pieza suelta se sigue frenando con el coeficiente único de `Mechanism`, 0,8.
259.  **La catapulta** (`systems/mechanics/trebuchet.ts`, `Catapult.ts`) no va en Rapier: el latigazo de la honda pide pasos mucho más cortos. Son cuatro masas unidas por barras que no ceden, a 6000 pasos por segundo, solo mientras lanza. La carga sí es una pieza normal: la catapulta le da en cada paso la velocidad que la lleva a su sitio en la honda, y al soltarse vuela con el aire y el peso de todo lo demás. El maniquí se dobla en la honda y sale entero a la misma velocidad (`Dummies.throwAt`). Al soltarse, en la honda queda la bolsa vacía, que sigue en la misma cuenta. Al acercarse por primera vez se arma sola, para que se vea la carga.
260.  **La catapulta suena por lo que se mueve** (`CatapultSound.tsx`, `engine/audio/wooden.ts`). El crujido y el silbido salen de la velocidad del brazo y de la honda en cada imagen, y los golpes, de lo que cambia en su postura: así la repetición a cámara lenta también la oye, más despacio. El golpe de la carga en el suelo llega con el retraso de los metros que haya.
261.  **Un cuerpo sobre raíles solo acepta velocidad a lo largo de ellos** (`DynamicBody.slideAlongZ`). Rapier bloquea los otros ejes frente a los choques, pero no frente a una velocidad puesta a mano: el cinturón de un maniquí levantaba y giraba la vagoneta hasta atascarla. Al lanzarla se suelta también lo que lleva encima sin sujetar.
262.  **Calvos y rapados** (`figure/heads.ts`) no vienen en el modelo: se sacan de los trozos de otras cabezas, la barba de una y el cráneo de la que lleva sombrero. El pelo al rape es un sombreado de puntos sobre el color de la piel.
263.  **«Grandes ensayos» es una zona más** (`annex.ts`, zona de luz `annex`). No tiene luces propias, porque cada `pointLight` se paga en todo lo que se dibuja: cuando quien mira está cerca, tres salas que desde allí no se ven le prestan las suyas, y lo mismo a las salas del sótano que están debajo de los laboratorios cuando quien mira baja. Sus muros tampoco van en `BARRIERS`: el shader solo comprueba que lámpara y punto estén los dos dentro o los dos fuera.
264.  **La torre de caída usa las reglas de siempre** (`DropTower.ts`): su tubo solo cambia lo que responde `vacuumAt`, y la pluma frena como cualquier pieza. El reloj sale un octavo de paso antes del primer movimiento, porque la física parte el paso en cuatro y cae en cada uno con la velocidad de su final. Al subir en el ascensor, quien juega va como en un asiento: la cabina solo tiene suelo sólido cuando está parada.
265.  **De una explosión solo protege lo que no se mueve** (`isShielded`): el rayo ya no ve los cuerpos dinámicos. Las partes del maniquí van sin etiqueta, y un brazo por delante tapaba a todo el cuerpo.
266.  **La prensa no usa el motor de física** (`Press.ts`, `crushing.ts`): baja el plato poco a poco y lee la fuerza de una ley por material (dúctil, frágil, con huecos, goma o estructura). Los sólidos rígidos de Rapier no se deforman, y 2000 t sobre uno darían un salto. Las piezas son de la prensa, no del mundo que se guarda; la vista las deforma moviendo sus vértices.
267.  **Las chispas de la bobina eligen el camino más corto** (`tesla.ts`, `TeslaCoil.ts`): su alcance sale de la potencia con la regla de diseño de estas bobinas (1,7 pulgadas por raíz de vatio), y el campo es el de una esfera cargada, cero en la jaula. Dar a quien juega solo avisa. El destello sube la luz ambiente de la zona, no añade una luz.
268.  **Los cañones eléctricos disparan con las cuentas de las armas** (`Cannons.ts`, `launchers.ts`): la velocidad de salida sale de descargar los condensadores en el circuito, y el vuelo y las dianas son de un `Gun` que no está en el mundo. El raíl empuja con ½·L′·I²; las bobinas, con lo que da el hierro saturado. Los dos reciben el proyectil a 25 m/s de un soplo de aire.
269.  **La cámara de niebla se pinta en un lienzo** (`radiation.ts`, `CloudView.tsx`): los rastros salen de los alcances de tabla (Geiger para las alfas, Katz y Penfold para las betas) y la textura se sube 24 veces por segundo, solo si hay alguien en el cuarto. El contador no cuenta rastros: su ritmo es el de la fuente, que da muchas más de las que se dibujan.
270.  **Nada se dibuja hasta que los shaders están listos** (`warmUp.ts`, `WarmRender.tsx`). Three.js los pide de uno en uno al dibujar, y cada uno paraba la página más de un segundo. Ahora se piden todos a la vez y la portada espera sin bloquearse. Las luces pequeñas van en un solo bucle del shader, que se salta las que no llegan: el de Three.js copia el cálculo entero por cada luz.
271.  **El número de luces no cambia nunca.** Una más obliga a preparar otra vez todos los shaders. Las farolas y el faro del coche están siempre en la escena, apagados y sin alcance; el fogonazo de un matraz va con las bombillas (`flashes` en `zoneLight.ts`). Una luz nueva no debe ponerse y quitarse: se apaga.
272.  **La resolución automática apunta a 60 fps**, no a lo más que haya visto: si iba lento desde el principio, lo daba por normal y no bajaba. La última que fue bien se guarda con las preferencias (`sharpness`).
273.  **La prensa se lleva las piezas del jugador** (`feedPress`, `crushLaws.ts`): las quita de la física y dibuja una copia que se deforma; con QUITAR, al reiniciar, o si cambian, vuelven enteras. Al quitarlas se dejan al lado: en la bancada las volvería a coger. Una pieza maciza cede con el límite de su material por su área; una hueca o varias juntas se miran como una espuma de Gibson y Ashby: 0,3 · σ · llenoˆ1,5.
274.  **A los cañones se llega por un pasillo** (`CELLAR.hall`), por delante de la segunda sala, que queda con dos ventanas: la cámara ignífuga ocupa el sitio de una puerta directa.
275.  **«Campos y partículas»** (`FIELDS`, `fields.ts`): otra nave, al norte, con la bobina de Tesla, la cámara de niebla y lo que venga de imanes, plasma y luz. «Grandes ensayos» queda para la fuerza bruta, y el sótano, para la balística. `outbuildingAt` da a cada sala de las naves de fuera un número, y el shader no deja que una luz pase de una a otra.
276.  **Las naves de fuera siguen sin luces propias** (`LOANS`): en «Campos y partículas» las prestan ocho, las de las salas, la segunda planta y el sótano. Las salas del oeste son una zona aparte, `darkrooms`, apagada mientras no se toque su interruptor.
277.  **«Grandes ensayos» mide 40 m de largo**: crece hacia el norte, y le presta también sus dos luces el sótano, que desde allí no se ve.
278.  **Las máquinas grandes comparten andamiaje** (`Rig`, `runtime/rigs`): un pupitre (`rigConsole`), un panel (`RigPanel`) y un avance por paso. Cada una solo pone su física, su escenario y su dibujo.
279.  **La bola de demolición** es un cuerpo de Rapier colgado de un punto. Los bloques del muro están fijos hasta que el golpe paga lo que cuesta arrancarlos: reparte el 70 % de su energía del más cercano al más lejano, y la bola pierde lo gastado. Lo que aguanta queda más débil, y lo que se queda sin apoyo, cae.
280.  **El puente se calcula barra a barra** (`systems/structures/frame.ts`): método de la rigidez, con barras que trabajan a lo largo y a flexión, y pandeo de Euler. Los tres diseños gastan los mismos 250 kg. Al ceder una barra se vuelve a resolver sin ella; si las demás no aguantan, cae como una cadena de nudos que pesan y barras que no se estiran.
281.  **El canal de olas resuelve las ecuaciones de Saint-Venant** (`systems/fluids/shallow.ts`) en 280 tramos: flujos HLL y reconstrucción de Audusse, que deja quieta el agua en reposo sobre una cuesta y admite tramos en seco. Sirve igual para la presa, el oleaje y la ola gigante. Lo que flota o se arranca no cambia la corriente.
282.  **En la centrifugadora, quien juega va en un asiento como el de un coche** (`runtime.seat`): la cabeza gira e inclina con la cabina. La vista se apaga según la sangre que queda en la cabeza (`gforce.ts`), que se vacía en unos segundos por encima de las g que aguanta cada uno. Al desmayarse, la máquina frena sola.
283.  **El ciclotrón sigue una partícula media vuelta a media vuelta** (`systems/quantum/cyclotron.ts`): en cada paso gana lo que valga el voltaje en ese momento, y su masa crece con la velocidad. Por eso con mucho imán y poco voltaje pierde el paso, como en los de verdad. La espiral que se ve es la calculada, mucho más despacio.
284.  **La pastilla superconductora recuerda a qué distancia se enfrió** (`rigs/Maglev.ts`): la sujeta una fuerza con tope, que baja con esa distancia y al calentarse. El mismo tope sostiene el peso y la sujeta en las curvas, y por eso se sale si va deprisa. La pista es una línea calculada (`trackAt`), sin cuerpos físicos.
285.  **El tokamak es un balance de energía, no una simulación del plasma** (`systems/quantum/tokamak.ts`): reactividad de Bosch y Hale sumada por capas, ley de confinamiento IPB98 y los límites de Greenwald y Troyon. Con las medidas de ITER y 50 MW devuelve unas 10 veces lo que entra, como su proyecto. El tamaño solo cambia el cálculo: lo que se ve es siempre el mismo.
286.  **El dibujo de los láseres es la fórmula de Fraunhofer, punto a punto** (`systems/optics/diffraction.ts`) y solo se repinta al cambiar algo. El brillo que se ve es la raíz del calculado, porque el ojo capta mucho mejor las partes flojas; la gráfica del panel enseña el de verdad.
287.  **El cañón de gas y sus blancos usan ecuaciones publicadas** (`systems/ballistics/gasGun.ts`): la velocidad sale de la dinámica del gas que persigue a la bala; el daño, de las de Cour-Palais (una chapa) y Christiansen (dos). El polvo que se ve es un dibujo: lo que pasa o no pasa lo deciden las ecuaciones.
288.  **El tubo de choque resuelve las ecuaciones de Euler en 500 tramos** (`systems/fluids/shockTube.ts`, flujos HLL), con dos gases distintos. Las pruebas comparan la velocidad de la onda y el rebote con las fórmulas exactas (3 y 6 % de margen). Los daños son umbrales de tablas de explosiones y no tienen en cuenta lo que dura el golpe.
289.  **La puerta del planetario es una hoja curva que corre por dentro de la pared** (`runtime/RoundDoor.ts`), con un botón a cada lado. Es la única, da a la calle, y es negra y mate para que dentro solo se vea el cielo. Empieza abierta, no se guarda con el laboratorio y, si al cerrarse encuentra a alguien, vuelve a abrirse.
290.  **Todo está dentro de un solo recinto** (`level/perimeter.ts`): una valla con una puerta, y pegada a ella una carretera que da la vuelta. Los edificios ya no tienen pasos vallados. La puerta a la carretera larga está 10 m más al sur; la carretera y sus medidas no se han movido. **Astronomía es un edificio** (`level/observatory.ts`) entre Grandes ensayos y el planetario; pide sus luces prestadas, como los otros. Las mesas de órbitas que un laboratorio ya tuviera en la segunda planta siguen allí.
291.  **Cada máquina tiene dos retos** (`rigs/goals.ts`): una condición que se mira mientras se está delante. Los conseguidos se guardan en el equipo, no en el laboratorio. Una prueba resuelve cada uno, así que ninguno es imposible, y comprueba que no venga hecho.
292.  **Cada máquina dice de dónde sale** (`docs/CIENCIA.md`): su ley, el dato publicado con el que se ha comprobado y lo que simplifica. Las pruebas comparan con ese dato, no con lo que daba el programa.
293.  **Cada máquina dice qué se puede ajustar en ella** (`Rig.settings`): mandos con su mínimo y su máximo, listas y botones. El panel (`ui/RigTuner.tsx`) solo los dibuja, a un lado y sin moverse del sitio, como la calculadora. Una prueba lleva cada mando a sus extremos con la máquina en marcha.
294.  **El edificio se dibuja dos veces** (`LevelView.tsx`): la primera, sin pintar, solo para saber qué queda delante. La luz es lo caro, y más de la mitad se calculaba en paredes que luego tapaba otra cosa. Además, `zoneLight.ts` no mira muros cuando la lámpara y el punto están en la misma sala, ni calcula la luz de una cara que mira hacia otro lado. La imagen sale igual.
295.  **El cañón de mano es el mismo que el fijo** (`HandGun.ts`): lleva dentro un `Gun`, al que solo se le dice dónde está la boca y hacia dónde mira. La boca va a un lado y apunta a lo que se mira, a la distancia a la que esté. Su bala se ve mucho más deprisa que la del banco, para no esperar.
296.  **Lo que se pinta en el suelo, cada cosa a su altura** (`exhibits.ts`, `AvatarView.tsx`): dos discos a menos de un centímetro parpadean vistos desde lejos, y la sombra de quien juega va por encima de todos. El círculo de pesar está en Astronomía, que por eso mide 9 m de alto: en la Luna se saltan más de seis. La masa de quien juega es una preferencia del equipo, no del laboratorio: la máquina avisa del cambio (`onMass`) y quien la monta la guarda.
297.  **El túnel de viento tiene su nave** (`TUNNEL_HALL`), que es una zona de luz más: no le entra la lluvia ni el viento de fuera, y se alumbra con luces prestadas, como las otras. Es casi el doble de largo, con casillas de 6,25 cm en vez de 5, para que simular el humo cueste lo mismo.
298.  **La mesa de órbitas grande va casi en el suelo** (`ORRERY_SPOT`): los astros giran a 0,28 radios por encima, así que con 3 m de radio y la altura de una mesa quedarían a la de los ojos y las órbitas se verían de canto. El mirador (`GALLERY`) las enseña desde arriba.
299.  **Lo que está en pausa se despierta cuando le llega algo** (`loosenPile`, `inflate`): si solo se ha puesto en marcha la mesa vibratoria o la bombona, lo que llevan encima aún no obedece a la física. Abrir una bombona a pie ya es usarla.
300.  **Los ensayos de lo duro van más despacio y se exageran** (`SLOWEST`, `SEEN`): el hormigón se parte al estirarse una centésima de milímetro. Los números no se tocan; lo que se exagera es el dibujo.
301.  **El agua que entra por una tubería se ve** (`WaterStream.ts`): cae en parábola desde la boca con la velocidad que da su caudal, se estrecha al acelerar y salpica donde llega; bajo el agua, es un chorro con burbujas. La tubería lleva franjas que corren con ella. Es solo dibujo: no cambia lo que se llena. **La cuba de reacción no se coge a pie**, porque llena pesa decenas de kilos: se usa en su sitio, con el mismo panel de ajustes que las máquinas (`state/tub.ts`). **El túnel de viento** llega como mucho a 1200 km/h: más cerca de Mach 1 el aire se atasca en un tubo de sección constante; desde Mach 0,8 el freno sube con la misma curva que la de las vagonetas (`machDrag`).
302.  **Quien se lanza con la catapulta** (`CatapultRider.ts`) no es un cuerpo de la física: en la honda va donde dice la cuenta de la catapulta, y en el aire se le suman la gravedad, el viento, lo que frena él dando vueltas y el mismo paracaídas de los coches. Pesa lo de la báscula. Un rayo hacia abajo y otro hacia delante dicen cuándo da en algo. No se hace daño: se baja donde cae, y el panel cuenta los g que ha sentido y de qué altura sería ese golpe.
303.  **Árboles y hierba no son formas del escenario** (`VegetationView.tsx`, `plantGeometry.ts`): el nivel solo dice dónde va cada árbol, y se dibujan en tres mallas repetidas, una por clase. La hierba es una alfombra de 44 m de lado que va con quien mira: al andar, las matas de atrás pasan delante, siempre al mismo sitio del mundo, y solo se dibujan las que caen en hierba de verdad (`groundCover.ts`). Se mecen en la tarjeta gráfica con el viento que haya. Con calidad baja no hay hierba.

## Hoja de ruta

Los hitos son los de `prompt.txt`. Dos elementos de la especificación no tienen hito asignado;
propuesta:

- **Exterior y mesas de trabajo**: pedido por el usuario y hecho entre los hitos 5 y 6.
- **Deshacer y rehacer**: hecho en el hito 2.
- **Guardar y cargar**: hecho en el hito 3. En el escritorio, como archivos en una carpeta, con el esquema ya
  probado en mcrfV12: escritura atómica, copia de la versión anterior, copias diarias y papelera.
