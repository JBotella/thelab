# Qué hay de verdad en cada máquina

THE LAB es para aprender. Aquí está, para cada máquina grande, la ley que usa, el dato conocido con el
que se ha comprobado (cada uno, en una prueba automática) y lo que simplifica.

## Grandes ensayos

- **Prensa.** Curvas de tensión y deformación de cada material; las espumas y estructuras huecas, con
  Gibson-Ashby. _Simplifica:_ una máquina de varias piezas se aplasta como un solo bloque.
- **Bola de demolición.** Péndulo: llega a √(2·g·h). _Simplifica:_ lo que gasta cada bloque en soltarse
  es orientativo.
- **Puente.** Cálculo matricial de barras, con rotura por tracción, aplastamiento, flexión y pandeo de
  Euler. Los tres puentes pesan lo mismo.
- **Canal de olas.** Ecuaciones de Saint-Venant; la ola corre a √(g·h). _Simplifica:_ lo que flota no
  cambia la corriente, y las olas no rompen en espuma.
- **Centrifugadora.** a = ω²·r. Una persona sin entrenar se desmaya entre 4 y 6 g, y con traje y
  entrenamiento llega a unos 9; a más de 7 g tarda segundos. _Simplifica:_ la sangre es un solo depósito
  que se vacía y se llena.

## Campos y partículas

- **Ciclotrón.** Un protón en 1 T da 15,2 millones de vueltas por segundo. La masa crece con la
  velocidad, y por eso pierde el paso. _Simplifica:_ un solo paquete de partículas, sin enfoque.
- **Levitación.** YBCO, superconductor por debajo de 92 K, enfriado a 77. _Simplifica:_ la fuerza que lo
  sujeta es una curva ajustada a pastillas de este tamaño, no un cálculo del campo.
- **Reactor de plasma.** Reactividad de Bosch y Hale, confinamiento IPB98(y,2) y los límites de
  Greenwald y Troyon. Con las medidas de ITER y 50 MW sale su escenario de proyecto: unos 500 MW, diez
  veces lo que entra, y presión normalizada de 1,8. _Simplifica:_ un balance de energía, sin turbulencia.
- **Láseres.** Difracción de Fraunhofer e interferencia. Dos rendijas a 0,1 mm, a 4 m y en rojo dan una
  franja cada 25,3 mm. _Simplifica:_ el brillo de la pantalla es el que ve el ojo; el de verdad está en la
  gráfica.
- **Alta tensión y cámara de niebla.** Ver las decisiones de `ARCHITECTURE.md`.

## Sótano

- **Hipervelocidad.** Dinámica del gas que persigue a la bala; cráteres de Cour-Palais y escudos dobles
  de Christiansen, con los coeficientes del manual de la NASA. _Simplifica:_ el polvo que se ve es un
  dibujo; quien decide es la ecuación.
- **Ondas de choque.** Ecuaciones de Euler, comparadas con la solución exacta del tubo de choque. Umbrales:
  tímpano 35 kPa (la mitad de la gente, 100), pulmones 70 a 100, ventanas unos pocos kPa, muro de ladrillo 50. _Simplifica:_ no cuenta cuánto dura el golpe, que en la realidad importa mucho.

## Astronomía

- **Pozo de gravedad.** Gravitación de Newton, paso a paso: a 1 UA del Sol, 29,8 km/s dan la vuelta en un
  año y 42,1 no vuelven. La pared tiene la forma del potencial, 1/r. _Ojo:_ una canica en un embudo de
  verdad no sigue exactamente estas órbitas.
- **Eclipses.** Mes de 29,53 días e inclinación de 5,145°: salen de 4 a 7 eclipses al año. _Simplifica:_
  órbitas redondas, así que las fechas no son las reales, y la maqueta no está a escala.
- **Otros mundos.** Gravedad en la superficie de cada uno. _Simplifica:_ en todo el laboratorio quien juega
  cae al doble de rápido que en la realidad, porque con la gravedad real el salto se siente flotante; la
  proporción entre mundos sí es la verdadera.

## Fuentes

- [Manual del programa de límites balísticos de escudos, NASA](https://www.lpi.usra.edu/lpi/contribution_docs/LPI-001804.pdf):
  ecuaciones y datos del aluminio 6061-T6.
- [Base física de ITER, OIEA](https://www-pub.iaea.org/MTCD/Publications/PDF/csp_008c/pdf/iterp_05.pdf) y
  [Sips y otros, 2018](https://idus.us.es/bitstream/11441/100582/1/Sips_2018_Nucl._Fusion_58_126010.pdf).
- [Efectos de la onda expansiva, FM 8-9](https://nuke.fas.org/guide/usa/doctrine/dod/fm8-9/1ch4.htm) y
  [tabla de la National Academies Press](https://www.nap.edu/read/18253/chapter/54.xhtml).
- [Pérdida de conocimiento por aceleración, 888 casos](https://pmc.ncbi.nlm.nih.gov/articles/PMC3710154).
- [Límites de los eclipses, R. Fitzpatrick](https://farside.ph.utexas.edu/books/Syntaxis/Almagest/node47.html).
