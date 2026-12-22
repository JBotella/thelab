/**
 * Los 118 elementos de la tabla periódica. La posición, el bloque y la configuración electrónica se
 * deducen del número atómico; aquí solo está lo que no se puede calcular.
 */

export type ElementCategory =
  | 'alkali'
  | 'alkaline-earth'
  | 'transition'
  | 'post-transition'
  | 'metalloid'
  | 'nonmetal'
  | 'halogen'
  | 'noble-gas'
  | 'lanthanide'
  | 'actinide';

/** Estado a 20 °C y presión normal. null: no se ha llegado a reunir bastante para saberlo. */
export type ElementState = 'solid' | 'liquid' | 'gas' | null;

export interface ChemicalElement {
  /** Número atómico: protones del núcleo. */
  readonly number: number;
  readonly symbol: string;
  readonly name: string;
  /** Masa atómica en u. Si es radiactivo y sin masa estándar, la del isótopo más estable. */
  readonly mass: number;
  /** La masa es la de su isótopo más estable, no la media de los que hay en la naturaleza. */
  readonly isotope: boolean;
  readonly category: ElementCategory;
  readonly state: ElementState;
  /** Escala de Pauling; null si no tiene, como los gases nobles ligeros, o no se conoce. */
  readonly electronegativity: number | null;
  /** Fila de la tabla, de 1 a 7. */
  readonly period: number;
  /** Columna, de 1 a 18; null para lantánidos y actínidos, que van aparte. */
  readonly group: number | null;
  readonly block: 's' | 'p' | 'd' | 'f';
  /** Abreviada, a partir del gas noble anterior: [Ar] 3d⁶ 4s². */
  readonly configuration: string;
  readonly radioactive: boolean;
  /** Solo se ha obtenido en laboratorios o reactores. */
  readonly synthetic: boolean;
  /** g/cm³, a 20 °C; los gases, a 0 °C. null: no se conoce. */
  readonly density: number | null;
  /** °C a presión normal. null: no se conoce, o no se funde (ver `sublimes`). */
  readonly melting: number | null;
  /** °C a presión normal: a la que hierve o, si se sublima, a la que pasa a gas. */
  readonly boiling: number | null;
  /** Pasa de sólido a gas sin fundirse. */
  readonly sublimes: boolean;
  /** Año en que se descubrió; null si se conoce desde la Antigüedad. */
  readonly discovered: number | null;
  /** Qué es y para qué se usa. */
  readonly description: string;
}

// Por orden de número atómico. Símbolo | nombre | masa (entre corchetes: la del isótopo más estable)
// | electronegatividad.
const TABLE = `
H|Hidrógeno|1.008|2.20
He|Helio|4.0026|
Li|Litio|6.94|0.98
Be|Berilio|9.0122|1.57
B|Boro|10.81|2.04
C|Carbono|12.011|2.55
N|Nitrógeno|14.007|3.04
O|Oxígeno|15.999|3.44
F|Flúor|18.998|3.98
Ne|Neón|20.180|
Na|Sodio|22.990|0.93
Mg|Magnesio|24.305|1.31
Al|Aluminio|26.982|1.61
Si|Silicio|28.085|1.90
P|Fósforo|30.974|2.19
S|Azufre|32.06|2.58
Cl|Cloro|35.45|3.16
Ar|Argón|39.948|
K|Potasio|39.098|0.82
Ca|Calcio|40.078|1.00
Sc|Escandio|44.956|1.36
Ti|Titanio|47.867|1.54
V|Vanadio|50.942|1.63
Cr|Cromo|51.996|1.66
Mn|Manganeso|54.938|1.55
Fe|Hierro|55.845|1.83
Co|Cobalto|58.933|1.88
Ni|Níquel|58.693|1.91
Cu|Cobre|63.546|1.90
Zn|Cinc|65.38|1.65
Ga|Galio|69.723|1.81
Ge|Germanio|72.630|2.01
As|Arsénico|74.922|2.18
Se|Selenio|78.971|2.55
Br|Bromo|79.904|2.96
Kr|Kriptón|83.798|3.00
Rb|Rubidio|85.468|0.82
Sr|Estroncio|87.62|0.95
Y|Itrio|88.906|1.22
Zr|Circonio|91.224|1.33
Nb|Niobio|92.906|1.6
Mo|Molibdeno|95.95|2.16
Tc|Tecnecio|[98]|1.9
Ru|Rutenio|101.07|2.2
Rh|Rodio|102.91|2.28
Pd|Paladio|106.42|2.20
Ag|Plata|107.87|1.93
Cd|Cadmio|112.41|1.69
In|Indio|114.82|1.78
Sn|Estaño|118.71|1.96
Sb|Antimonio|121.76|2.05
Te|Telurio|127.60|2.1
I|Yodo|126.90|2.66
Xe|Xenón|131.29|2.6
Cs|Cesio|132.91|0.79
Ba|Bario|137.33|0.89
La|Lantano|138.91|1.10
Ce|Cerio|140.12|1.12
Pr|Praseodimio|140.91|1.13
Nd|Neodimio|144.24|1.14
Pm|Prometio|[145]|1.13
Sm|Samario|150.36|1.17
Eu|Europio|151.96|1.2
Gd|Gadolinio|157.25|1.2
Tb|Terbio|158.93|1.1
Dy|Disprosio|162.50|1.22
Ho|Holmio|164.93|1.23
Er|Erbio|167.26|1.24
Tm|Tulio|168.93|1.25
Yb|Iterbio|173.05|1.1
Lu|Lutecio|174.97|1.27
Hf|Hafnio|178.49|1.3
Ta|Tantalio|180.95|1.5
W|Wolframio|183.84|2.36
Re|Renio|186.21|1.9
Os|Osmio|190.23|2.2
Ir|Iridio|192.22|2.20
Pt|Platino|195.08|2.28
Au|Oro|196.97|2.54
Hg|Mercurio|200.59|2.00
Tl|Talio|204.38|1.62
Pb|Plomo|207.2|2.33
Bi|Bismuto|208.98|2.02
Po|Polonio|[209]|2.0
At|Astato|[210]|2.2
Rn|Radón|[222]|2.2
Fr|Francio|[223]|0.7
Ra|Radio|[226]|0.9
Ac|Actinio|[227]|1.1
Th|Torio|232.04|1.3
Pa|Protactinio|231.04|1.5
U|Uranio|238.03|1.38
Np|Neptunio|[237]|1.36
Pu|Plutonio|[244]|1.28
Am|Americio|[243]|1.13
Cm|Curio|[247]|1.28
Bk|Berkelio|[247]|1.3
Cf|Californio|[251]|1.3
Es|Einstenio|[252]|1.3
Fm|Fermio|[257]|1.3
Md|Mendelevio|[258]|1.3
No|Nobelio|[259]|1.3
Lr|Laurencio|[266]|
Rf|Rutherfordio|[267]|
Db|Dubnio|[268]|
Sg|Seaborgio|[269]|
Bh|Bohrio|[270]|
Hs|Hasio|[269]|
Mt|Meitnerio|[278]|
Ds|Darmstatio|[281]|
Rg|Roentgenio|[282]|
Cn|Copernicio|[285]|
Nh|Nihonio|[286]|
Fl|Flerovio|[289]|
Mc|Moscovio|[290]|
Lv|Livermorio|[293]|
Ts|Teneso|[294]|
Og|Oganesón|[294]|
`;

// Por orden de número atómico. Densidad en g/cm³ a 20 °C (los gases, a 0 °C) | fusión en °C (s: se
// sublima) | ebullición o sublimación en °C | año del descubrimiento (vacío: desde la Antigüedad).
// Vacío: no se conoce, porque nunca se ha reunido bastante.
const PROPERTIES = `
0.0000899|-259.16|-252.88|1766
0.0001785||-268.93|1868
0.534|180.5|1330|1817
1.85|1287|2469|1798
2.34|2076|3927|1808
2.267|s|3642|
0.0012506|-210|-195.79|1772
0.001429|-218.79|-182.96|1774
0.001696|-219.67|-188.11|1886
0.0008999|-248.59|-246.05|1898
0.968|97.79|882.94|1807
1.738|650|1091|1755
2.7|660.32|2470|1825
2.329|1414|3265|1824
1.823|44.15|280.5|1669
2.07|115.21|444.6|
0.003214|-101.5|-34.04|1774
0.0017837|-189.34|-185.85|1894
0.862|63.5|759|1807
1.55|842|1484|1808
2.985|1541|2836|1879
4.506|1668|3287|1791
6|1910|3407|1801
7.19|1907|2671|1797
7.21|1246|2061|1774
7.874|1538|2862|
8.9|1495|2927|1735
8.908|1455|2730|1751
8.96|1084.62|2562|
7.14|419.53|907|1746
5.91|29.76|2400|1875
5.323|938.25|2833|1886
5.727|s|615|1250
4.81|221|685|1817
3.1028|-7.2|58.8|1826
0.003749|-157.37|-153.42|1898
1.532|39.3|688|1861
2.64|777|1377|1790
4.472|1526|3345|1794
6.52|1855|4409|1789
8.57|2477|4744|1801
10.28|2623|4639|1778
11|2157|4265|1937
12.45|2334|4150|1844
12.41|1964|3695|1804
12.023|1554.9|2963|1802
10.49|961.78|2162|
8.65|321.07|767|1817
7.31|156.6|2072|1863
7.265|231.93|2602|
6.697|630.63|1587|
6.24|449.51|988|1782
4.933|113.7|184.3|1811
0.005894|-111.75|-108.1|1898
1.93|28.44|671|1860
3.51|727|1897|1772
6.162|920|3464|1839
6.77|795|3443|1803
6.77|935|3520|1885
7.01|1024|3074|1885
7.26|1042|3000|1945
7.52|1072|1794|1879
5.264|826|1529|1901
7.9|1312|3273|1880
8.23|1356|3230|1843
8.54|1407|2562|1886
8.79|1461|2600|1878
9.066|1529|2868|1843
9.32|1545|1950|1879
6.9|824|1196|1878
9.841|1652|3402|1907
13.31|2233|4603|1923
16.69|3017|5458|1802
19.25|3422|5555|1783
21.02|3186|5596|1925
22.59|3033|5012|1803
22.56|2446|4428|1803
21.45|1768.3|3825|1748
19.3|1064.18|2856|
13.534|-38.83|356.73|
11.85|304|1473|1861
11.34|327.46|1749|
9.78|271.4|1564|1753
9.196|254|962|1898
|||1940
0.00973|-71|-61.7|1899
|||1939
5.5|700|1737|1898
10|1227|3227|1899
11.7|1750|4788|1829
15.37|1568|4027|1913
19.1|1132.2|4131|1789
20.45|639|4174|1940
19.816|639.4|3228|1940
12|1176|2607|1944
13.51|1340|3110|1944
14.78|986||1949
15.1|900||1950
8.84|860||1952
|||1952
|||1955
|||1966
|||1961
|||1969
|||1970
|||1974
|||1981
|||1984
|||1982
|||1994
|||1994
|||1996
|||2004
|||1999
|||2003
|||2000
|||2010
|||2002
`;

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

const CATEGORIES: Readonly<Record<Exclude<ElementCategory, 'transition'>, readonly number[]>> = {
  alkali: [3, 11, 19, 37, 55, 87],
  'alkaline-earth': [4, 12, 20, 38, 56, 88],
  'post-transition': [13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116],
  metalloid: [5, 14, 32, 33, 51, 52],
  nonmetal: [1, 6, 7, 8, 15, 16, 34],
  halogen: [9, 17, 35, 53, 85, 117],
  'noble-gas': [2, 10, 18, 36, 54, 86, 118],
  lanthanide: range(57, 71),
  actinide: range(89, 103),
};

const GASES = [1, 2, 7, 8, 9, 10, 17, 18, 36, 54, 86];
const LIQUIDS = [35, 80];
/** Tan inestables que nunca se ha reunido bastante para verlos. */
const UNKNOWN_STATE = range(100, 118);
const SYNTHETIC = [43, 61, ...range(95, 118)];
const STABLE_LIMIT = 83;

/** Primer número atómico de cada periodo, y el que acaba con el gas noble. */
const PERIOD_ENDS = [2, 10, 18, 36, 54, 86, 118];

/** Orden en que se llenan los orbitales: regla de Madelung. */
const ORBITALS = [
  '1s',
  '2s',
  '2p',
  '3s',
  '3p',
  '4s',
  '3d',
  '4p',
  '5s',
  '4d',
  '5p',
  '6s',
  '4f',
  '5d',
  '6p',
  '7s',
  '5f',
  '6d',
  '7p',
];
const CAPACITY: Readonly<Record<string, number>> = { s: 2, p: 6, d: 10, f: 14 };

/** Los que no siguen la regla de Madelung, tal como se miden. */
const EXCEPTIONS: Readonly<Record<number, string>> = {
  24: '[Ar] 3d⁵ 4s¹',
  29: '[Ar] 3d¹⁰ 4s¹',
  41: '[Kr] 4d⁴ 5s¹',
  42: '[Kr] 4d⁵ 5s¹',
  44: '[Kr] 4d⁷ 5s¹',
  45: '[Kr] 4d⁸ 5s¹',
  46: '[Kr] 4d¹⁰',
  47: '[Kr] 4d¹⁰ 5s¹',
  57: '[Xe] 5d¹ 6s²',
  58: '[Xe] 4f¹ 5d¹ 6s²',
  64: '[Xe] 4f⁷ 5d¹ 6s²',
  78: '[Xe] 4f¹⁴ 5d⁹ 6s¹',
  79: '[Xe] 4f¹⁴ 5d¹⁰ 6s¹',
  89: '[Rn] 6d¹ 7s²',
  90: '[Rn] 6d² 7s²',
  91: '[Rn] 5f² 6d¹ 7s²',
  92: '[Rn] 5f³ 6d¹ 7s²',
  93: '[Rn] 5f⁴ 6d¹ 7s²',
  96: '[Rn] 5f⁷ 6d¹ 7s²',
  103: '[Rn] 5f¹⁴ 7s² 7p¹',
};

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const superscript = (value: number) =>
  [...String(value)].map((digit) => SUPERSCRIPT[Number(digit)]).join('');

/** Gases nobles por los que empieza la configuración abreviada. */
const CORES: readonly [number, string][] = [
  [86, 'Rn'],
  [54, 'Xe'],
  [36, 'Kr'],
  [18, 'Ar'],
  [10, 'Ne'],
  [2, 'He'],
];

/** Orden de los orbitales al escribirlos: por capa y, dentro de ella, s, p, d, f. */
const written = (orbital: string) => Number(orbital[0]) * 10 + 'spdf'.indexOf(orbital[1]!);

function configurationOf(number: number): string {
  const exception = EXCEPTIONS[number];
  if (exception) return exception;
  const [core, coreSymbol] = CORES.find(([z]) => z < number) ?? [0, ''];
  const filled: [string, number][] = [];
  let left = number;
  for (const orbital of ORBITALS) {
    if (left === 0) break;
    const electrons = Math.min(CAPACITY[orbital[1]!]!, left);
    filled.push([orbital, electrons]);
    left -= electrons;
  }
  // Lo que ya está en el gas noble no se escribe.
  let skipped = core;
  const outer = filled.filter(([, electrons]) => {
    if (skipped === 0) return true;
    skipped -= electrons;
    return false;
  });
  const shells = outer
    .sort(([a], [b]) => written(a) - written(b))
    .map(([orbital, electrons]) => `${orbital}${superscript(electrons)}`);
  return [coreSymbol && `[${coreSymbol}]`, ...shells].filter(Boolean).join(' ');
}

function placeOf(number: number): Pick<ChemicalElement, 'period' | 'group' | 'block'> {
  const period = PERIOD_ENDS.findIndex((end) => number <= end) + 1;
  const start = (PERIOD_ENDS[period - 2] ?? 0) + 1;
  const index = number - start;
  const end = PERIOD_ENDS[period - 1]!;
  if (period === 1) return { period, group: number === 1 ? 1 : 18, block: 's' };
  if (index < 2) return { period, group: index + 1, block: 's' };
  const fromEnd = end - number;
  if (fromEnd < 6) return { period, group: 18 - fromEnd, block: 'p' };
  if (period >= 6) {
    // 15 lantánidos o actínidos: del La al Lu y del Ac al Lr.
    if (index < 17) return { period, group: null, block: 'f' };
    // Los 15 de la fila de abajo no ocupan columna: el Hf va en la 4.
    return { period, group: index - 13, block: 'd' };
  }
  return { period, group: index + 1, block: 'd' };
}

/** Lo que se cuenta de los que más se ven; los demás, por su familia. */
const DESCRIPTIONS: Readonly<Record<string, string>> = {
  H: 'El más ligero y el más abundante del universo: el 75 % de la materia de las estrellas. Con el oxígeno forma el agua, y todos los ácidos lo sueltan al disolverse.',
  He: 'Gas que no reacciona con nada y pesa menos que el aire: llena globos y dirigibles. Líquido, enfría los imanes de las resonancias magnéticas.',
  Li: 'El metal más ligero: flota en el agua. Está en las baterías de los móviles y los coches eléctricos.',
  C: 'La base de toda la vida. Según cómo se unan sus átomos es grafito, blando y negro, o diamante, lo más duro que hay. En el laboratorio aparece como CO₂ al echar ácido a la caliza.',
  N: 'El 78 % del aire. Las plantas lo necesitan, y por eso está en los abonos. Líquido, a -196 °C, congela casi cualquier cosa al instante.',
  O: 'El 21 % del aire y lo que respiramos. Sin él no hay fuego. Es el elemento más abundante de la corteza terrestre.',
  F: 'El más reactivo de todos: ataca hasta al vidrio. En pequeñas cantidades protege los dientes en las pastas.',
  Ne: 'Gas noble que brilla en rojo anaranjado dentro de un tubo con corriente: los rótulos de neón.',
  Na: 'Metal blando que se corta con un cuchillo y reacciona con el agua con violencia. Con el cloro forma la sal de mesa, y el hidróxido de sodio es una base fuerte.',
  Mg: 'Metal ligero que arde con una luz blanca cegadora. Está en la clorofila y en las aleaciones de bicicletas y coches.',
  Al: 'El metal más abundante de la corteza. Ligero y que no se oxida por dentro: latas, aviones y ventanas.',
  Si: 'Con el oxígeno forma la arena y el cuarzo. Muy puro, es el semiconductor de los chips y las placas solares.',
  P: 'Imprescindible en el ADN y en los huesos. El fósforo rojo está en la tira de las cajas de cerillas.',
  S: 'Sólido amarillo que huele a huevo podrido al quemarse. Con él se hace el ácido sulfúrico, el producto químico que más se fabrica.',
  Cl: 'Gas verde amarillento y tóxico. Desinfecta el agua de las piscinas, y en el ácido clorhídrico y en la sal va unido a otros.',
  Ar: 'El 1 % del aire. No reacciona: llena las bombillas para que el filamento no se queme, y protege las soldaduras.',
  K: 'Metal que reacciona con el agua aún más que el sodio. Lo necesitan los nervios y los músculos; los plátanos tienen mucho.',
  Ca: 'Forma los huesos, los dientes, las conchas y la caliza. El mármol es carbonato de calcio, que el ácido disuelve.',
  Ti: 'Tan fuerte como el acero y casi la mitad de ligero. No se corroe: prótesis, aviones y bicicletas.',
  Cr: 'Metal brillante y duro. Cromar algo es cubrirlo de él para que no se oxide, y el acero inoxidable lo lleva.',
  Mn: 'Endurece el acero y está en las pilas alcalinas.',
  Fe: 'El metal que más se usa: con un poco de carbono es acero. Es lo que hay en el centro de la Tierra, y lleva el oxígeno en la sangre.',
  Co: 'Da el azul del vidrio y la cerámica, y está en los imanes y las baterías.',
  Ni: 'Resiste la corrosión: monedas, acero inoxidable y baterías recargables.',
  Cu: 'Conduce la electricidad casi tan bien como la plata y es mucho más barato: los cables. Con el tiempo se cubre de una capa verde.',
  Zn: 'Protege el hierro de la oxidación: el acero galvanizado. Con el cobre forma el latón.',
  Ga: 'Metal que se funde en la mano, a 30 °C. Está en los LED y en los láseres.',
  Ge: 'Semiconductor con el que se hicieron los primeros transistores.',
  As: 'Famoso veneno. Muy puro, se usa en semiconductores.',
  Br: 'Uno de los dos elementos líquidos a temperatura ambiente, rojo oscuro y de olor fuerte.',
  Kr: 'Gas noble de los flashes de fotografía y algunas lámparas.',
  Sr: 'Da el color rojo a los fuegos artificiales.',
  Zr: 'Resiste el calor y la corrosión: las vainas del combustible de los reactores nucleares.',
  Mo: 'Endurece el acero de las herramientas.',
  Tc: 'El primero que se fabricó artificialmente. Se usa en medicina para ver los órganos por dentro.',
  Ag: 'El metal que mejor conduce el calor y la electricidad. Joyas, espejos y contactos eléctricos.',
  Sn: 'Recubre las latas de conserva. Con el cobre forma el bronce, y con el plomo, las soldaduras de la electrónica.',
  I: 'Sólido violeta que pasa directamente a gas. Desinfecta heridas, y el tiroides lo necesita.',
  Xe: 'Gas noble de los faros de los coches y los motores iónicos de las naves espaciales.',
  Cs: 'Sus átomos vibran con tanta regularidad que definen el segundo: los relojes atómicos.',
  Ba: 'Da el verde a los fuegos artificiales. Sus sales permiten ver el estómago en las radiografías.',
  Nd: 'Con hierro y boro forma los imanes permanentes más fuertes: motores, altavoces y discos duros.',
  W: 'El metal que se funde a más temperatura, 3422 °C: los filamentos de las bombillas.',
  Pt: 'No se oxida y acelera reacciones: los catalizadores de los coches, joyas y electrodos.',
  Au: 'No se oxida nunca: por eso brilla igual al cabo de miles de años. Joyas, monedas y contactos de los chips.',
  Hg: 'El único metal líquido a temperatura ambiente. Se usaba en termómetros, pero es tóxico.',
  Pb: 'Pesado y blando. Protege de los rayos X y está en las baterías de los coches. Es tóxico.',
  Bi: 'El más pesado de los que casi no son radiactivos. Forma cristales de colores en escalera.',
  Po: 'Muy radiactivo. Lo descubrió Marie Curie y le dio el nombre de su país, Polonia.',
  Rn: 'Gas radiactivo que sale del granito. Se acumula en sótanos mal ventilados.',
  Ra: 'Lo descubrieron Marie y Pierre Curie. Brilla en la oscuridad por su radiactividad.',
  U: 'El combustible de las centrales nucleares: al romperse sus núcleos dan mucha energía.',
  Pu: 'Se fabrica en los reactores a partir del uranio. Da energía a sondas espaciales como las Voyager.',
  Am: 'Está en muchos detectores de humo.',
  Og: 'El último de la tabla. Solo se han hecho unos pocos átomos, que duran menos de un milisegundo.',
};

const FAMILY: Readonly<Record<ElementCategory, string>> = {
  alkali: 'Metal alcalino: blando, brillante al cortarlo y muy reactivo con el agua.',
  'alkaline-earth': 'Metal alcalinotérreo: reactivo, aunque menos que los alcalinos.',
  transition: 'Metal de transición: duro, buen conductor y con compuestos de muchos colores.',
  'post-transition':
    'Metal blando y que se funde a poca temperatura comparado con los de transición.',
  metalloid: 'Semimetal: se parece a los metales en unas cosas y a los no metales en otras.',
  nonmetal: 'No metal: no conduce bien el calor ni la electricidad.',
  halogen: 'Halógeno: muy reactivo; con los metales forma sales.',
  'noble-gas': 'Gas noble: casi no reacciona con nada.',
  lanthanide: 'Lantánido, una de las «tierras raras»: está en imanes, pantallas y láseres.',
  actinide: 'Actínido: radiactivo.',
};

export const CATEGORY_NAMES: Readonly<Record<ElementCategory, string>> = {
  alkali: 'Metal alcalino',
  'alkaline-earth': 'Metal alcalinotérreo',
  transition: 'Metal de transición',
  'post-transition': 'Otro metal',
  metalloid: 'Semimetal',
  nonmetal: 'No metal',
  halogen: 'Halógeno',
  'noble-gas': 'Gas noble',
  lanthanide: 'Lantánido',
  actinide: 'Actínido',
};

export const CATEGORY_COLORS: Readonly<Record<ElementCategory, string>> = {
  alkali: '#e8584a',
  'alkaline-earth': '#f29a3a',
  transition: '#e9c84a',
  'post-transition': '#8fc7a4',
  metalloid: '#4fb3a6',
  nonmetal: '#5d9fe0',
  halogen: '#9b8ce6',
  'noble-gas': '#c77dd6',
  lanthanide: '#e88fb4',
  actinide: '#d8708c',
};

export const STATE_NAMES: Readonly<Record<NonNullable<ElementState>, string>> = {
  solid: 'Sólido',
  liquid: 'Líquido',
  gas: 'Gas',
};

const categoryOf = (number: number): ElementCategory =>
  (Object.entries(CATEGORIES).find(([, members]) => members.includes(number))?.[0] ??
    'transition') as ElementCategory;

const stateOf = (number: number): ElementState => {
  if (UNKNOWN_STATE.includes(number)) return null;
  if (GASES.includes(number)) return 'gas';
  return LIQUIDS.includes(number) ? 'liquid' : 'solid';
};

const PROPERTY_ROWS = PROPERTIES.trim().split('\n');
const numberOr = (text: string | undefined) => (text ? Number(text) : null);

export const ELEMENTS: readonly ChemicalElement[] = TABLE.trim()
  .split('\n')
  .map((line, i) => {
    const [symbol, name, mass, electronegativity] = line.split('|') as [
      string,
      string,
      string,
      string,
    ];
    const number = i + 1;
    const category = categoryOf(number);
    const isotope = mass.startsWith('[');
    const [density, melting, boiling, discovered] = PROPERTY_ROWS[i]!.split('|');
    return {
      number,
      symbol,
      name,
      mass: Number(isotope ? mass.slice(1, -1) : mass),
      isotope,
      category,
      state: stateOf(number),
      electronegativity: electronegativity ? Number(electronegativity) : null,
      ...placeOf(number),
      configuration: configurationOf(number),
      radioactive: number === 43 || number === 61 || number > STABLE_LIMIT,
      synthetic: SYNTHETIC.includes(number),
      density: numberOr(density),
      melting: melting === 's' ? null : numberOr(melting),
      boiling: numberOr(boiling),
      sublimes: melting === 's',
      discovered: numberOr(discovered),
      description: DESCRIPTIONS[symbol] ?? FAMILY[category],
    };
  });

export const elementOf = (number: number): ChemicalElement | undefined => ELEMENTS[number - 1];

/** Neutrones de su isótopo más común, o del más estable si es radiactivo: masa redondeada − Z. */
export const neutronsOf = ({ number, mass }: ChemicalElement) => Math.round(mass) - number;

/** Electrones en cada orbital, contando también el gas noble del principio. */
export function electronCount(configuration: string): number {
  const core = configuration.match(/^\[(\w+)\]/)?.[1];
  const base = core ? CORES.find(([, symbol]) => symbol === core)![0] : 0;
  const shells = configuration
    .replace(/^\[\w+\]\s*/, '')
    .split(' ')
    .filter(Boolean);
  return shells.reduce((sum, shell) => {
    const digits = [...shell.slice(2)].map((char) => SUPERSCRIPT.indexOf(char)).join('');
    return sum + Number(digits);
  }, base);
}

/**
 * Ensayo a la llama: el color que da una sal del elemento en la llama de un mechero. Sus electrones,
 * excitados por el calor, devuelven la energía como luz de colores que solo él emite.
 */
export const FLAME_COLORS: Readonly<
  Record<string, { readonly color: string; readonly name: string }>
> = {
  Li: { color: '#e0143c', name: 'rojo carmín' },
  Na: { color: '#ffb81c', name: 'amarillo anaranjado' },
  K: { color: '#c58bff', name: 'lila' },
  Rb: { color: '#d0407a', name: 'rojo violáceo' },
  Cs: { color: '#7f7cff', name: 'azul violáceo' },
  Ca: { color: '#ff6a1a', name: 'rojo anaranjado' },
  Sr: { color: '#ff1f2a', name: 'rojo intenso' },
  Ba: { color: '#a8ff5a', name: 'verde manzana' },
  Cu: { color: '#1fd8b0', name: 'verde azulado' },
  B: { color: '#46ff46', name: 'verde brillante' },
  In: { color: '#4c5cff', name: 'azul índigo' },
  Tl: { color: '#36ff6a', name: 'verde puro' },
  Pb: { color: '#b4c8e8', name: 'azul pálido' },
};
