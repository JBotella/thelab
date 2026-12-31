import {
  alike,
  CalcError,
  convert,
  findUnit,
  isAngle,
  isNumber,
  isPerAngle,
  power,
  scalar,
  symbolOf,
  times,
  type Quantity,
  type Unit,
} from './units';

export type AngleMode = 'deg' | 'rad';

export interface Constant {
  readonly id: string;
  readonly name: string;
  readonly symbol: string;
  readonly value: number;
  readonly unit: string;
}

/** CODATA 2018; las que no llevan incertidumbre, exactas. */
export const CONSTANTS: readonly Constant[] = [
  { id: 'pi', name: 'Pi', symbol: 'π', value: Math.PI, unit: '' },
  { id: 'e', name: 'Número e', symbol: 'e', value: Math.E, unit: '' },
  { id: 'g0', name: 'Gravedad en la Tierra', symbol: 'g₀', value: 9.80665, unit: 'm/s^2' },
  { id: 'c', name: 'Velocidad de la luz', symbol: 'c', value: 299792458, unit: 'm/s' },
  { id: 'G', name: 'Gravitación universal', symbol: 'G', value: 6.6743e-11, unit: 'N m^2/kg^2' },
  { id: 'hP', name: 'Planck', symbol: 'h', value: 6.62607015e-34, unit: 'J s' },
  { id: 'kB', name: 'Boltzmann', symbol: 'k', value: 1.380649e-23, unit: 'J/K' },
  { id: 'NA', name: 'Avogadro', symbol: 'N_A', value: 6.02214076e23, unit: '1/mol' },
  { id: 'R', name: 'Gases ideales', symbol: 'R', value: 8.31446261815324, unit: 'J/(mol K)' },
  { id: 'qe', name: 'Carga del electrón', symbol: 'e⁻', value: 1.602176634e-19, unit: 'C' },
  { id: 'me', name: 'Masa del electrón', symbol: 'mₑ', value: 9.1093837015e-31, unit: 'kg' },
  { id: 'mp', name: 'Masa del protón', symbol: 'mₚ', value: 1.67262192369e-27, unit: 'kg' },
  {
    id: 'eps0',
    name: 'Permitividad del vacío',
    symbol: 'ε₀',
    value: 8.8541878128e-12,
    unit: 'F/m',
  },
  {
    id: 'mu0',
    name: 'Permeabilidad del vacío',
    symbol: 'µ₀',
    value: 1.25663706212e-6,
    unit: 'H/m',
  },
  {
    id: 'sigma',
    name: 'Stefan-Boltzmann',
    symbol: 'σ',
    value: 5.670374419e-8,
    unit: 'W/(m^2 K^4)',
  },
  { id: 'faraday', name: 'Faraday', symbol: 'F', value: 96485.33212, unit: 'C/mol' },
];

type Token =
  | { readonly kind: 'number'; readonly value: number }
  | { readonly kind: 'name' | 'sign'; readonly text: string };

const NUMBER = /^(?:\d+(?:[.,]\d*)*|[.,]\d+)(?:[eE][+-]?\d+)?/;
const NAME = /^(?:[°º][CF]?(?![\p{L}])|[\p{L}Ωµ][\p{L}Ωµ]*\d*)/u;
const RAISED = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** Con coma o con punto; con los dos, el punto separa los miles. */
function readNumber(text: string): number {
  const commas = text.split(',').length - 1;
  const dots = text.split('.').length - 1;
  const plain = commas > 0 && dots > 0 ? text.replaceAll('.', '') : text;
  const isThousands = commas === 0 && dots > 1;
  const value = Number((isThousands ? text.replaceAll('.', '') : plain).replace(',', '.'));
  const isWell = /^\d{1,3}(\.\d{3})+(,\d*)?([eE][+-]?\d+)?$/.test(text);
  if (commas > 1 || (dots > 0 && commas > 0 && !isWell) || (isThousands && !isWell))
    throw new CalcError(`«${text}» no es un número.`);
  return value;
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let rest = source;
  while ((rest = rest.trimStart())) {
    const number = NUMBER.exec(rest)?.[0];
    const name = number ? undefined : NAME.exec(rest)?.[0];
    const powers = /^[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/.exec(rest)?.[0];
    if (number) tokens.push({ kind: 'number', value: readNumber(number) });
    else if (name) tokens.push({ kind: 'name', text: name });
    else if (powers) {
      const digits = [...powers].map((one) => (one === '⁻' ? '-' : RAISED.indexOf(one))).join('');
      if (!/^-?\d+$/.test(digits)) throw new CalcError(`No entiendo «${powers}».`);
      tokens.push({ kind: 'sign', text: '^' });
      if (digits.startsWith('-')) tokens.push({ kind: 'sign', text: '-' });
      tokens.push({ kind: 'number', value: Math.abs(Number(digits)) });
    } else if (/^(?:->|→)/.test(rest)) tokens.push({ kind: 'name', text: 'en' });
    else if (/^[-+*/^()!%;√·×÷−]/.test(rest)) {
      const same: Readonly<Record<string, string>> = { '·': '*', '×': '*', '÷': '/', '−': '-' };
      tokens.push({ kind: 'sign', text: same[rest[0]!] ?? rest[0]! });
    } else throw new CalcError(`No entiendo «${rest[0]}».`);
    rest = rest.slice(
      (number ?? name ?? powers ?? (rest.startsWith('->') ? '->' : rest[0]!)).length,
    );
  }
  return tokens;
}

const plainOf = (name: string, one: Quantity): number => {
  if (!isNumber(one))
    throw new CalcError(
      `${name}() necesita un número sin unidades, y le llega ${symbolOf(one.dims)}.`,
    );
  return one.value;
};
const angleOf = (value: number, mode: AngleMode): Quantity => ({
  value: mode === 'deg' ? (value * Math.PI) / 180 : value,
  dims: findUnit('rad')!.dims,
});
const RIGHT = Math.PI / 2;

/** Seno, coseno y tangente; en los ángulos rectos, el valor justo. */
function wave(name: 'sin' | 'cos' | 'tan', one: Quantity, mode: AngleMode): Quantity {
  if (isPerAngle(one))
    throw new CalcError(
      'El ángulo ha quedado dividiendo: pon la cuenta entre paréntesis, (pi/6) rad.',
    );
  const angle = isAngle(one) ? one.value : angleOf(plainOf(name, one), mode).value;
  const quarters = angle / RIGHT;
  const near = Math.round(quarters);
  if (Math.abs(quarters - near) > 1e-12 * Math.max(1, Math.abs(quarters)))
    return scalar(Math[name](angle));
  const turn = ((near % 4) + 4) % 4;
  if (name === 'tan' && turn % 2 === 1)
    throw new CalcError('La tangente de 90° no existe: crece sin límite.');
  const exact = { sin: [0, 1, 0, -1], cos: [1, 0, -1, 0], tan: [0, 0, 0, 0] }[name];
  return scalar(exact[turn]!);
}

const inRange = (name: string, ok: boolean, need: string) => {
  if (!ok) throw new CalcError(`${name}() solo vale con números ${need}.`);
};
const back = (name: 'asin' | 'acos') => (one: Quantity) => {
  const x = plainOf(name, one);
  inRange(name, Math.abs(x) <= 1, 'entre -1 y 1');
  return angleOf(Math[name](x), 'rad');
};
const logOf = (name: string, log: (x: number) => number) => (one: Quantity) => {
  const x = plainOf(name, one);
  inRange(name, x > 0, 'mayores que 0');
  return scalar(log(x));
};
const simple = (name: string, apply: (x: number) => number) => (one: Quantity) =>
  scalar(apply(plainOf(name, one)));
/** Conserva la unidad. */
const keeping = (apply: (x: number) => number) => (one: Quantity) => ({
  ...one,
  isPlain: false,
  value: apply(one.value),
});
const root = (one: Quantity) => {
  if (one.value < 0) throw new CalcError('Un número negativo no tiene raíz cuadrada real.');
  return power(one, 0.5);
};
const rounded = (name: string, apply: (x: number) => number) => (one: Quantity) => {
  if (one.dims.some((n) => n !== 0))
    throw new CalcError(`${name}() necesita un número sin unidades: depende de en cuál se mida.`);
  return scalar(apply(one.value));
};

type Call = (one: Quantity, mode: AngleMode) => Quantity;
const CALLS: Readonly<Record<string, Call>> = {
  sin: (one, mode) => wave('sin', one, mode),
  sen: (one, mode) => wave('sin', one, mode),
  cos: (one, mode) => wave('cos', one, mode),
  tan: (one, mode) => wave('tan', one, mode),
  tg: (one, mode) => wave('tan', one, mode),
  asin: back('asin'),
  asen: back('asin'),
  arcsen: back('asin'),
  acos: back('acos'),
  arccos: back('acos'),
  atan: (one) => angleOf(Math.atan(plainOf('atan', one)), 'rad'),
  arctan: (one) => angleOf(Math.atan(plainOf('atan', one)), 'rad'),
  sinh: simple('sinh', Math.sinh),
  senh: simple('senh', Math.sinh),
  cosh: simple('cosh', Math.cosh),
  tanh: simple('tanh', Math.tanh),
  ln: logOf('ln', Math.log),
  log: logOf('log', Math.log10),
  log2: logOf('log2', Math.log2),
  exp: simple('exp', Math.exp),
  raiz: root,
  raíz: root,
  sqrt: root,
  cbrt: (one) => ({ ...power({ ...one, value: 1 }, 1 / 3), value: Math.cbrt(one.value) }),
  abs: keeping(Math.abs),
  redondea: rounded('redondea', Math.round),
};
const CALLS_OF_TWO: Readonly<Record<string, (a: Quantity, b: Quantity) => Quantity>> = {
  mod: (a, b) => {
    if (!alike(a.dims, b.dims)) throw new CalcError('mod() necesita dos cantidades de lo mismo.');
    if (b.value === 0) throw new CalcError('No se puede dividir entre cero.');
    return { value: a.value - b.value * Math.floor(a.value / b.value), dims: a.dims };
  },
  raizn: (a, b) => {
    const n = plainOf('raizn', b);
    if (n === 0) throw new CalcError('No hay raíz de índice 0.');
    if (a.value < 0 && Math.abs(n % 2) !== 1)
      throw new CalcError('Un número negativo no tiene esa raíz real.');
    const size = Math.abs(a.value) ** (1 / n);
    return { ...power({ ...a, value: 1 }, 1 / n), value: a.value < 0 ? -size : size };
  },
};
export const FUNCTIONS: readonly string[] = [...Object.keys(CALLS), ...Object.keys(CALLS_OF_TWO)];

function factorial(one: Quantity): Quantity {
  const n = plainOf('Factorial', one);
  if (!Number.isInteger(n) || n < 0) throw new CalcError('El factorial es de números enteros.');
  if (n > 170) throw new CalcError('Ese factorial es demasiado grande.');
  let result = 1;
  for (let i = 2; i <= n; i++) result *= i;
  return scalar(result);
}

export interface Settings {
  readonly mode: AngleMode;
  /** Lo que vale «ans». */
  readonly answer: Quantity | null;
}

export interface Outcome {
  readonly quantity: Quantity;
  /** Si se ha pedido en una unidad: cuál, y lo que vale en ella. */
  readonly asked: { readonly symbol: string; readonly value: number } | null;
}

/**
 * Cuentas con unidades. Por orden: potencias; lo que va pegado, como «2 h» o «3 pi»; multiplicar y
 * dividir; sumar y restar. Así «10 km / 2 h» son 5 km/h.
 */
class Reader {
  private at = 0;
  constructor(
    private readonly tokens: readonly Token[],
    private readonly settings: Settings,
  ) {}

  read(): Quantity {
    const result = this.sum();
    const left = this.tokens[this.at];
    if (left)
      throw new CalcError(
        left.kind === 'sign' && left.text === ')'
          ? 'Sobra un paréntesis.'
          : `No entiendo «${this.nameOf(left)}» ahí.`,
      );
    return result;
  }

  private nameOf(token: Token): string {
    return token.kind === 'number' ? String(token.value).replace('.', ',') : token.text;
  }

  private sign(...texts: readonly string[]): string | null {
    const token = this.tokens[this.at];
    if (token?.kind !== 'sign' || !texts.includes(token.text)) return null;
    this.at++;
    return token.text;
  }

  private sum(): Quantity {
    let total = this.product();
    for (let sign; (sign = this.sign('+', '-'));) {
      const next = this.product();
      if (!alike(total.dims, next.dims))
        throw new CalcError(
          `No se pueden ${sign === '+' ? 'sumar' : 'restar'} ${symbolOf(total.dims) || 'un número'} y ${symbolOf(next.dims) || 'un número'}.`,
        );
      // Radianes con vueltas: a la unidad de lo primero.
      const value = convert(next, { value: 1, dims: total.dims });
      total = { value: sign === '+' ? total.value + value : total.value - value, dims: total.dims };
    }
    return total;
  }

  private product(): Quantity {
    let total = this.signed();
    for (let sign; (sign = this.sign('*', '/'));) {
      const next = this.signed();
      if (sign === '/' && next.value === 0) throw new CalcError('No se puede dividir entre cero.');
      total = times(total, next, sign === '*' ? 1 : -1);
    }
    return total;
  }

  private signed(): Quantity {
    const sign = this.sign('+', '-');
    if (!sign) return this.joined();
    const next = this.signed();
    return sign === '-' ? { ...next, value: -next.value } : next;
  }

  /** Lo que se multiplica sin decirlo. */
  private joined(): Quantity {
    const first = this.tokens[this.at];
    let total = this.raised();
    let isPlain = first?.kind === 'number';
    for (;;) {
      const token = this.tokens[this.at];
      const goesOn =
        token && (token.kind === 'name' || (token.kind === 'sign' && '(√'.includes(token.text)));
      if (!goesOn) break;
      if (token.kind !== 'name' || !findUnit(token.text)) isPlain = false;
      total = times(total, this.raised());
    }
    // «3000 vueltas/min» y «10 rad/s» también son un número con su unidad.
    while (isPlain && this.tokens[this.at]?.kind === 'sign') {
      const [slash, unit] = [this.tokens[this.at]!, this.tokens[this.at + 1]];
      if (slash.kind !== 'sign' || slash.text !== '/' || unit?.kind !== 'name') break;
      if (!findUnit(unit.text)) break;
      this.at++;
      total = times(total, this.raised(), -1);
    }
    return isPlain ? { ...total, isPlain } : total;
  }

  private raised(): Quantity {
    let base = this.after(this.atom());
    if (this.sign('^')) {
      const by = this.exponent();
      if (!isNumber(by)) throw new CalcError('El exponente tiene que ser un número sin unidades.');
      if (base.value < 0 && !Number.isInteger(by.value))
        throw new CalcError('Un número negativo no se puede elevar a un número con decimales.');
      if (base.value === 0 && by.value < 0) throw new CalcError('No se puede dividir entre cero.');
      base = power(base, by.value);
      base = this.after(base);
    }
    return base;
  }

  /** Hacia la derecha: 2^3^2 es 2^9. */
  private exponent(): Quantity {
    const sign = this.sign('+', '-');
    const next = sign ? this.exponent() : this.raised();
    return sign === '-' ? { ...next, value: -next.value } : next;
  }

  private after(one: Quantity): Quantity {
    let result = one;
    for (let sign; (sign = this.sign('!', '%'));)
      result = sign === '!' ? factorial(result) : times(result, scalar(0.01));
    return result;
  }

  private group(): Quantity {
    const inside = this.sum();
    if (!this.sign(')')) {
      // El último paréntesis se puede dejar sin cerrar, como en una de mano.
      if (this.at < this.tokens.length) throw new CalcError('Falta cerrar un paréntesis.');
    }
    return { ...inside, isPlain: false };
  }

  private atom(): Quantity {
    const token = this.tokens[this.at];
    if (!token) throw new CalcError('Falta algo al final.');
    this.at++;
    if (token.kind === 'number') return this.measured(token.value);
    if (token.kind === 'sign') {
      if (token.text === '(') return this.group();
      if (token.text === '√') return root(this.raised());
      throw new CalcError(`Falta algo antes de «${token.text}».`);
    }
    return this.named(token.text);
  }

  /** Una temperatura en °C o °F es la que marca un termómetro, y no un salto de grados. */
  private measured(value: number): Quantity {
    const next = this.tokens[this.at];
    const unit = next?.kind === 'name' ? findUnit(next.text) : undefined;
    if (unit?.offset === undefined) return scalar(value);
    const after = this.tokens[this.at + 1];
    if (after?.kind === 'sign' && after.text === '^') return scalar(value);
    this.at++;
    const isNegative = this.isNegated(this.at - 3);
    // «-10 °C» es una temperatura bajo cero, no diez grados cambiados de signo.
    const kelvin = (isNegative ? -value : value) * unit.value + unit.offset;
    if (kelvin < -1e-9) throw new CalcError('No hay nada más frío que −273,15 °C.');
    return { value: isNegative ? -kelvin : kelvin, dims: unit.dims };
  }

  /** Si el signo de ese sitio es un menos que va con lo que sigue, y no una resta. */
  private isNegated(at: number): boolean {
    const token = this.tokens[at];
    if (token?.kind !== 'sign' || token.text !== '-') return false;
    const before = this.tokens[at - 1];
    return !before || (before.kind === 'sign' && !')!%'.includes(before.text));
  }

  private named(name: string): Quantity {
    const { mode, answer } = this.settings;
    const [one, two] = [
      Object.hasOwn(CALLS, name) ? CALLS[name] : undefined,
      Object.hasOwn(CALLS_OF_TWO, name) ? CALLS_OF_TWO[name] : undefined,
    ];
    if (one) {
      if (this.sign('(')) return one(this.group(), mode);
      if (this.at >= this.tokens.length)
        throw new CalcError(`${name} ¿de qué? Escribe ${name}(…).`);
      return one(this.raised(), mode);
    }
    if (two) {
      if (!this.sign('(')) throw new CalcError(`Escribe ${name}(… ; …).`);
      const first = this.sum();
      if (!this.sign(';'))
        throw new CalcError(`${name}() necesita dos valores, separados por «;».`);
      return two(first, this.group());
    }
    if (name.toLowerCase() === 'ans') {
      if (!answer) throw new CalcError('Todavía no hay ningún resultado anterior.');
      return { ...answer, isPlain: false };
    }
    const constant = CONSTANTS.find(({ id, symbol }) => id === name || symbol === name);
    // «h» es una hora, y no la constante de Planck: las unidades van antes que los símbolos.
    const unit = findUnit(name);
    if (constant && (constant.id === name || !unit))
      return constant.unit
        ? times(scalar(constant.value), unitOf(constant.unit))
        : scalar(constant.value);
    if (unit) return { value: unit.value, dims: unit.dims };
    // «m2» y «cm3», como se escriben deprisa.
    const quick = /^(\D+)([23])$/.exec(name);
    const base = quick && findUnit(quick[1]!);
    if (base) return power({ value: base.value, dims: base.dims }, Number(quick[2]));
    throw new CalcError(`No conozco «${name}».`);
  }
}

/** Una unidad escrita como se escribe: «km/h», «J/(kg K)». */
export function unitOf(text: string): Unit {
  const alone = findUnit(text.trim());
  if (alone) return alone;
  const tokens = tokenize(text);
  if (tokens.length === 0) throw new CalcError('¿En qué unidad?');
  const { value, dims } = new Reader(tokens, { mode: 'rad', answer: null }).read();
  return { value, dims };
}

export function evaluate(source: string, settings: Settings): Outcome {
  const tokens = tokenize(source);
  if (tokens.length === 0) throw new CalcError('Escribe una cuenta.');
  const isTo = (token: Token) => token.kind === 'name' && token.text === 'en';
  const at = tokens.findIndex(isTo);
  const quantity = new Reader(at === -1 ? tokens : tokens.slice(0, at), settings).read();
  if (!Number.isFinite(quantity.value)) throw new CalcError('El resultado es demasiado grande.');
  if (at === -1) return { quantity, asked: null };
  const symbol = source.slice(source.search(/(?:\sen\s|\sen$|->|→)/) + 1).replace(/^(?:en|>)/, '');
  const unit = unitOf(symbol.trim());
  return { quantity, asked: { symbol: symbol.trim(), value: convert(quantity, unit) } };
}
