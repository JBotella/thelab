import { unitOf } from './evaluate';
import { alike, type Dims } from './units';

export interface Magnitude {
  readonly name: string;
  /** Símbolo de cada unidad, como se escribe en la calculadora, y su nombre. La primera, la del SI. */
  readonly units: readonly (readonly [symbol: string, name: string])[];
}

export const MAGNITUDES: readonly Magnitude[] = [
  {
    name: 'Longitud',
    units: [
      ['m', 'metro'],
      ['km', 'kilómetro'],
      ['cm', 'centímetro'],
      ['mm', 'milímetro'],
      ['µm', 'micra'],
      ['nm', 'nanómetro'],
      ['Å', 'ángstrom'],
      ['in', 'pulgada'],
      ['ft', 'pie'],
      ['yd', 'yarda'],
      ['mi', 'milla'],
      ['nmi', 'milla náutica'],
      ['ua', 'unidad astronómica'],
      ['al', 'año luz'],
      ['pc', 'pársec'],
    ],
  },
  {
    name: 'Superficie',
    units: [
      ['m²', 'metro cuadrado'],
      ['cm²', 'centímetro cuadrado'],
      ['mm²', 'milímetro cuadrado'],
      ['km²', 'kilómetro cuadrado'],
      ['ha', 'hectárea'],
      ['in²', 'pulgada cuadrada'],
      ['ft²', 'pie cuadrado'],
    ],
  },
  {
    name: 'Volumen',
    units: [
      ['m³', 'metro cúbico'],
      ['L', 'litro'],
      ['mL', 'mililitro'],
      ['cm³', 'centímetro cúbico'],
      ['mm³', 'milímetro cúbico'],
      ['gal', 'galón de EE. UU.'],
      ['ft³', 'pie cúbico'],
      ['in³', 'pulgada cúbica'],
    ],
  },
  {
    name: 'Masa',
    units: [
      ['kg', 'kilogramo'],
      ['g', 'gramo'],
      ['mg', 'miligramo'],
      ['µg', 'microgramo'],
      ['t', 'tonelada'],
      ['lb', 'libra'],
      ['oz', 'onza'],
      ['u', 'masa atómica'],
    ],
  },
  {
    name: 'Tiempo',
    units: [
      ['s', 'segundo'],
      ['ms', 'milisegundo'],
      ['µs', 'microsegundo'],
      ['min', 'minuto'],
      ['h', 'hora'],
      ['día', 'día'],
      ['semana', 'semana'],
      ['año', 'año'],
    ],
  },
  {
    name: 'Temperatura',
    units: [
      ['K', 'kelvin'],
      ['°C', 'grado Celsius'],
      ['°F', 'grado Fahrenheit'],
    ],
  },
  {
    name: 'Velocidad',
    units: [
      ['m/s', 'metro por segundo'],
      ['km/h', 'kilómetro por hora'],
      ['mph', 'milla por hora'],
      ['kn', 'nudo'],
      ['ft/s', 'pie por segundo'],
      ['c', 'velocidad de la luz'],
    ],
  },
  {
    name: 'Aceleración',
    units: [
      ['m/s²', 'metro por segundo cuadrado'],
      ['g0', 'veces la gravedad de la Tierra'],
      ['cm/s²', 'gal'],
      ['ft/s²', 'pie por segundo cuadrado'],
    ],
  },
  {
    name: 'Fuerza',
    units: [
      ['N', 'newton'],
      ['kN', 'kilonewton'],
      ['mN', 'milinewton'],
      ['kgf', 'kilogramo fuerza'],
      ['lbf', 'libra fuerza'],
    ],
  },
  {
    name: 'Presión',
    units: [
      ['Pa', 'pascal'],
      ['hPa', 'hectopascal'],
      ['kPa', 'kilopascal'],
      ['MPa', 'megapascal'],
      ['GPa', 'gigapascal'],
      ['bar', 'bar'],
      ['atm', 'atmósfera'],
      ['mmHg', 'milímetro de mercurio'],
      ['psi', 'libra por pulgada cuadrada'],
    ],
  },
  {
    name: 'Energía o par',
    units: [
      ['J', 'julio, o newton metro'],
      ['kJ', 'kilojulio'],
      ['MJ', 'megajulio'],
      ['Wh', 'vatio hora'],
      ['kWh', 'kilovatio hora'],
      ['cal', 'caloría'],
      ['kcal', 'kilocaloría'],
      ['eV', 'electronvoltio'],
      ['BTU', 'BTU'],
      ['kgf m', 'kilogramo fuerza por metro'],
      ['tTNT', 'tonelada de TNT'],
    ],
  },
  {
    name: 'Potencia',
    units: [
      ['W', 'vatio'],
      ['mW', 'milivatio'],
      ['kW', 'kilovatio'],
      ['MW', 'megavatio'],
      ['CV', 'caballo de vapor'],
      ['hp', 'caballo inglés'],
      ['kcal/h', 'kilocaloría por hora'],
    ],
  },
  {
    name: 'Ángulo',
    units: [
      ['rad', 'radián'],
      ['°', 'grado'],
      ['mrad', 'milirradián'],
      ['vuelta', 'vuelta'],
    ],
  },
  {
    name: 'Giro y frecuencia',
    units: [
      ['Hz', 'hercio, o vuelta por segundo'],
      ['kHz', 'kilohercio'],
      ['MHz', 'megahercio'],
      ['GHz', 'gigahercio'],
      ['rpm', 'revolución por minuto'],
      ['rad/s', 'radián por segundo'],
      ['°/s', 'grado por segundo'],
    ],
  },
  {
    name: 'Densidad',
    units: [
      ['kg/m³', 'kilogramo por metro cúbico'],
      ['g/cm³', 'gramo por centímetro cúbico'],
      ['kg/L', 'kilogramo por litro'],
      ['g/L', 'gramo por litro'],
      ['lb/ft³', 'libra por pie cúbico'],
    ],
  },
  {
    name: 'Caudal',
    units: [
      ['m³/s', 'metro cúbico por segundo'],
      ['m³/h', 'metro cúbico por hora'],
      ['L/s', 'litro por segundo'],
      ['L/min', 'litro por minuto'],
      ['L/h', 'litro por hora'],
      ['gal/min', 'galón por minuto'],
    ],
  },
  {
    name: 'Tensión eléctrica',
    units: [
      ['V', 'voltio'],
      ['mV', 'milivoltio'],
      ['µV', 'microvoltio'],
      ['kV', 'kilovoltio'],
    ],
  },
  {
    name: 'Corriente',
    units: [
      ['A', 'amperio'],
      ['mA', 'miliamperio'],
      ['µA', 'microamperio'],
      ['kA', 'kiloamperio'],
    ],
  },
  {
    name: 'Resistencia',
    units: [
      ['Ω', 'ohmio'],
      ['mΩ', 'miliohmio'],
      ['kΩ', 'kiloohmio'],
      ['MΩ', 'megaohmio'],
    ],
  },
  {
    name: 'Carga eléctrica',
    units: [
      ['C', 'culombio'],
      ['µC', 'microculombio'],
      ['nC', 'nanoculombio'],
      ['mAh', 'miliamperio hora'],
      ['Ah', 'amperio hora'],
      ['qe', 'carga del electrón'],
    ],
  },
  {
    name: 'Capacidad eléctrica',
    units: [
      ['F', 'faradio'],
      ['mF', 'milifaradio'],
      ['µF', 'microfaradio'],
      ['nF', 'nanofaradio'],
      ['pF', 'picofaradio'],
    ],
  },
  {
    name: 'Inductancia',
    units: [
      ['H', 'henrio'],
      ['mH', 'milihenrio'],
      ['µH', 'microhenrio'],
    ],
  },
  {
    name: 'Campo magnético',
    units: [
      ['T', 'tesla'],
      ['mT', 'militesla'],
      ['µT', 'microtesla'],
      ['gauss', 'gauss'],
    ],
  },
  {
    name: 'Cantidad de sustancia',
    units: [
      ['mol', 'mol'],
      ['mmol', 'milimol'],
      ['kmol', 'kilomol'],
    ],
  },
  {
    name: 'Concentración',
    units: [
      ['mol/m³', 'mol por metro cúbico'],
      ['mol/L', 'mol por litro'],
      ['mmol/L', 'milimol por litro'],
    ],
  },
  {
    name: 'Calor específico',
    units: [
      ['J/(kg K)', 'julio por kilogramo y grado'],
      ['kJ/(kg K)', 'kilojulio por kilogramo y grado'],
      ['cal/(g K)', 'caloría por gramo y grado'],
    ],
  },
];

const dimsOf = new Map(MAGNITUDES.map(({ name, units }) => [name, unitOf(units[0]![0]).dims]));

/** Qué se está midiendo, si tiene nombre. */
export function magnitudeOf(own: Dims): Magnitude | null {
  // Un número suelto no es un ángulo.
  if (own.every((n) => n === 0)) return null;
  return MAGNITUDES.find(({ name }) => alike(dimsOf.get(name)!, own)) ?? null;
}
