import type { Guides } from './types';

export const gases: Guides = {
  'gas.belljar': {
    what: 'Una campana de vidrio de la que una bomba saca el aire. Dentro se ve lo que pasa sin atmósfera, como en el espacio.',
    steps: [
      'Pon algo dentro: con la herramienta de mover, tecla G, lo llevas a su interior.',
      'Enciende la bomba con E, o en el inspector. La pantalla del pie dice la presión que queda.',
      'Al apagarla entra el aire otra vez. Con «Al empezar: sin aire», ya está vacía.',
    ],
    idea: 'El aire pesa, y nos aprieta con 101 kPa: como un kilo en cada centímetro cuadrado. No lo notamos porque aprieta por todos lados.',
    experiment:
      'Mete un vaso con agua a 20 °C y enciende la bomba: hierve sin calentarla, y además se enfría.',
  },
  'gas.syringe': {
    what: 'Una jeringa con la punta tapada: el aire de dentro no puede salir. Sirve para ver qué hace un gas cuando lo aprietas.',
    steps: [
      'Mueve el émbolo con la rueda del ratón, o en el inspector.',
      'Su pantalla dice la presión, el volumen, la temperatura y con cuánta fuerza empuja.',
      'Espera unos segundos después de moverlo, para que el gas vuelva a la temperatura de la sala.',
    ],
    idea: 'A la misma temperatura, la mitad de sitio es el doble de presión: P · V no cambia. Es la ley de Boyle, de 1662.',
    experiment:
      'Aprieta de golpe del 100 al 10 %: el gas se calienta más de 100 grados durante un momento. Así enciende el gasoil un motor diésel.',
  },
  'gas.bottle': {
    what: 'Guarda muchísimo gas en poco sitio, a gran presión. Es la que hincha los globos en las ferias.',
    steps: [
      'Pon un globo deshinchado justo encima de su boca.',
      'Apunta a la bombona y abre la llave con la rueda: el gas entra en el globo más cercano. Sin globo, se pierde en el aire.',
      'Si el globo se llena de más, revienta: cierra a tiempo.',
    ],
    idea: 'P · V = n · R · T: con el mismo gas a 150 bar cabe en una bombona lo que a la presión del aire llenaría ciento cincuenta.',
    experiment:
      'Hincha un globo con helio y otro con CO₂: el primero se escapa hacia el techo y el segundo cae al suelo.',
  },
  'gas.steam': {
    what: 'El fuego hierve agua, el vapor empuja un pistón y el pistón gira un eje. Movió los trenes, los barcos y las fábricas del siglo XIX.',
    steps: [
      'Monta en su eje lo que quieras mover: una rueda, una polea o unas aspas.',
      'Ponla en marcha y espera a que suba la presión. El quemador se regula con la rueda.',
      'La válvula suelta vapor si se pasa de presión. Cuando se acaba el agua, se para.',
    ],
    idea: 'Convierte calor en movimiento, pero solo una parte: la mayoría se va con el vapor. Las pequeñas aprovechan menos del 5 %.',
    experiment:
      'Ponla en marcha y apaga el quemador: sigue girando un buen rato, hasta que se enfría la caldera. El calor estaba guardado en el agua.',
  },
  'gas.particles': {
    what: 'Un gas por dentro. Cada bolita es una molécula, y se mueven miles de veces más despacio que las de verdad para que puedas verlas.',
    steps: [
      'Cambia la temperatura con la rueda, o en el inspector, y mira cómo cambian de velocidad.',
      'La pantalla cuenta cuántas van a cada velocidad, y calcula la presión por los golpes en las paredes.',
      'Compara gases: a la misma temperatura, el helio va casi tres veces más deprisa que el aire.',
    ],
    idea: 'La temperatura es lo deprisa que se mueven las moléculas, y la presión, sus golpes contra las paredes. A −273 °C estarían quietas.',
    experiment:
      'Sube de 20 a 313 °C, que es el doble en kelvin: la presión de los golpes también se hace el doble.',
  },
};
