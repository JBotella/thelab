import { describe, expect, it } from 'vitest';
import { CONSTANTS, evaluate, unitOf, type AngleMode } from './evaluate';
import { formatNumber, formatOutcome } from './format';
import { magnitudeOf, MAGNITUDES } from './magnitudes';
import { convert, type Quantity } from './units';

const run = (text: string, mode: AngleMode = 'deg', answer: Quantity | null = null) =>
  evaluate(text, { mode, answer });
const value = (text: string, mode?: AngleMode) => {
  const { quantity, asked } = run(text, mode);
  return asked?.value ?? quantity.value;
};
const show = (text: string, mode: AngleMode = 'deg') => formatOutcome(run(text, mode), mode);

describe('cuentas', () => {
  it.each([
    ['2+3*4', 14],
    ['(2+3)*4', 20],
    ['-2^2', -4],
    ['2^3^2', 512],
    ['2^-3', 0.125],
    ['1/2 pi', 1 / (2 * Math.PI)],
    ['2(3+4)', 14],
    ['3,5 + 1.5', 5],
    ['1.234.567,5', 1234567.5],
    ['1,5e-3', 0.0015],
    ['1·10^3', 1000],
    ['5!', 120],
    ['20% * 50', 10],
    ['√16 + 3²', 13],
    ['2⁻¹', 0.5],
    ['raiz(2)^2', 2],
    ['raizn(-27;3)', -3],
    ['mod(17;5)', 2],
    ['log(1000) + ln(e)', 4],
    ['log2(8)', 3],
    ['7 − 2 × 3 ÷ 2', 4],
    ['8 - 3 - 2', 3],
    ['100/10/2', 5],
    ['abs(-3)', 3],
    ['sin(30', 0.5],
  ])('%s', (text, expected) => expect(value(text)).toBeCloseTo(expected, 10));

  it('grados o radianes, y con el símbolo manda el símbolo', () => {
    expect(value('sen(30)')).toBeCloseTo(0.5);
    expect(value('sin(pi/6)', 'rad')).toBeCloseTo(0.5);
    expect(value('sin(30°)', 'rad')).toBeCloseTo(0.5);
    expect(value('sin((pi/6) rad)')).toBeCloseTo(0.5);
    expect(value('sin(180)')).toBe(0);
    expect(value('cos(90)')).toBe(0);
    expect(show('asin(0,5)')).toBe('30°');
    expect(show('asin(1)', 'rad')).toBe('1,570796327 rad');
    expect(value('sin(asin(0,3))')).toBeCloseTo(0.3);
  });

  it.each([
    ['1/0', /cero/],
    ['raiz(-1)', /negativo/],
    ['tan(90)', /tangente/],
    ['ln(0)', /mayores que 0/],
    ['asin(2)', /entre -1 y 1/],
    ['2+', /Falta algo/],
    ['2)', /Sobra/],
    ['2 patatas', /No conozco «patatas»/],
    ['3 m + 2 s', /No se pueden sumar m y s/],
    ['sin(3 m)', /sin unidades/],
    ['3 m en kg', /magnitudes distintas/],
    ['sin(pi/6 rad)', /paréntesis/],
    ['1.23.4', /no es un número/],
    ['3,5!', /enteros/],
    ['10^400', /demasiado grande/],
    ['ans+1', /anterior/],
    ['-300 °C', /más frío/],
    ['toString', /No conozco/],
    ['', /Escribe/],
  ])('«%s» explica qué pasa', (text, reason) => expect(() => run(text)).toThrow(reason));
});

describe('unidades', () => {
  it.each([
    ['100 km/h en m/s', 100 / 3.6],
    ['10 km / 2 h en km/h', 5],
    ['5 kg * 9,81 m/s² en N', 49.05],
    ['12 V / 4 Ω en A', 3],
    ['230 V * 10 A en kW', 2.3],
    ['1 atm en mmHg', 101325 / 133.322387415],
    ['1 CV en W', 735.49875],
    ['1 kWh en MJ', 3.6],
    ['20 °C en K', 293.15],
    ['20 °C en °F', 68],
    ['-40 °F en °C', -40],
    ['-10 °C en K', 263.15],
    ['100 °C - 20 °C en K', 80],
    ['2 kg * 4186 J/(kg °C) * 10 K en kJ', 83.72],
    ['1 min en s', 60],
    ['1 mm² en m²', 1e-6],
    ['1 L en cm³', 1000],
    ['raiz(9 m²) en cm', 300],
    ['1 día en h', 24],
    ['3000 rpm en Hz', 50],
    ['50 Hz en rpm', 3000],
    ['50 Hz en rad/s', 100 * Math.PI],
    ['10 rad/s en Hz', 10 / (2 * Math.PI)],
    ['2*1500 rpm en Hz', 50],
    ['1 vuelta en °', 360],
    ['180° en rad', Math.PI],
    ['10 N m * 3000 rpm en W', 1000 * Math.PI],
    ['3000 rpm * 0,1 m en m/s', 10 * Math.PI],
    ['1/(20 ms) en 1/s', 50],
    ['1 mi -> km', 1.609344],
    ['2 m2 en cm2', 20000],
    ['c en km/s', 299792.458],
    ['me c^2 en MeV', 0.51099895],
    ['1 mol * R * 273,15 K / (1 atm) en L', 22.41396954],
  ])('%s', (text, expected) => expect(value(text) / expected).toBeCloseTo(1, 7));

  it('no se equivoca en 2π sin avisar', () => {
    expect(() => run('2 pi * 50 Hz en rad/s')).toThrow(/hercio/);
  });

  it('el resultado sale en su unidad, y se sabe qué magnitud es', () => {
    expect(show('3 kg * 2 m/s²')).toBe('6 N');
    expect(show('6 N * 2 m')).toBe('12 J');
    expect(show('3 kg * 2 m/s')).toBe('6 kg·m/s');
    expect(show('10 m / 2 s')).toBe('5 m/s');
    expect(show('1/(20 ms)')).toBe('50 1/s');
    expect(show('100 km/h en m/s')).toBe('27,77777778 m/s');
    expect(magnitudeOf(run('12 V * 2 A').quantity.dims)?.name).toBe('Potencia');
    expect(magnitudeOf(run('2').quantity.dims)).toBeNull();
  });

  it('usa el resultado anterior con su unidad', () => {
    const { quantity } = run('3 m');
    expect(run('ans * 2 en cm', 'deg', quantity).asked?.value).toBeCloseTo(600);
  });
});

describe('conversor', () => {
  it.each(MAGNITUDES.map((one) => [one.name, one] as const))('%s: ida y vuelta', (name, one) => {
    const base = unitOf(one.units[0]![0]);
    for (const [symbol] of one.units) {
      const unit = unitOf(symbol);
      const there = { value: 7 * unit.value + (unit.offset ?? 0), dims: unit.dims, isPlain: true };
      expect(convert(there, unit), symbol).toBeCloseTo(7, 9);
      const middle = convert(there, base);
      const back = { value: middle * base.value, dims: base.dims, isPlain: true };
      expect(convert(back, unit), symbol).toBeCloseTo(7, 9);
    }
    expect(magnitudeOf(base.dims)?.name).toBe(name);
  });
  it('las constantes tienen unidades que existen', () => {
    for (const { id, value: size } of CONSTANTS) expect(value(id)).toBeCloseTo(size, 6);
  });
});

it('los números se leen bien', () => {
  expect(formatNumber(0.1 + 0.2)).toBe('0,3');
  expect(formatNumber(1234567.5)).toBe('1\u202f234\u202f567,5');
  expect(formatNumber(1234.5)).toBe('1234,5');
  expect(formatNumber(-6.02214076e23)).toBe('−6,02214076·10²³');
  expect(formatNumber(1.5e-7)).toBe('1,5·10⁻⁷');
});
