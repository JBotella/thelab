import type { ElectricalModel } from '@/entities/types';

/** Ω de un contacto cerrado. */
export const CONTACT = 1e-3;
/** Por debajo de esta carga, la tensión de una batería cae hasta cero. */
const LOW_CHARGE = 0.1;
/** Parte de la tensión que pierde un transformador a plena carga. */
const TRANSFORMER_DROP = 0.05;

/** Lo que se mide en dos bornes. */
export interface Measure {
  /** V entre el primer borne y el segundo. */
  readonly voltage: number;
  /** A que entran por el primero: negativa si la pieza alimenta al circuito. */
  readonly current: number;
}

export interface ElectricalReading extends Measure {
  /** De 0 a 1; solo las baterías. */
  readonly charge?: number;
  /** Solo los transformadores: lo que toman, siendo lo demás lo que entregan. */
  readonly input?: Measure;
  /** Ha dejado de funcionar, o lo ha hecho alguno de sus cables. */
  readonly broken: boolean;
}

/** Cómo empuja un motor: hacia `speed`, con `gain` N·m por cada rad/s que le falte. */
export interface MotorCommand {
  readonly speed: number;
  readonly gain: number;
}

/** Nudos del circuito a los que van dos bornes. */
export type Nodes = readonly [number, number];

/** Camino para la corriente: una conductancia y una fuente de corriente en paralelo. */
export class Branch {
  /** S */
  conductance = 0;
  /** A que introduce por el primer nudo. */
  injected = 0;
  /** Voltios que le suma cada voltio de `input`. */
  ratio = 0;
  /** Resultado de la última solución. */
  voltage = 0;
  inputVoltage = 0;
  current = 0;

  constructor(
    readonly nodes: Nodes,
    readonly input: Nodes = nodes,
  ) {}

  set(conductance: number, injected = 0, ratio = 0): void {
    this.conductance = conductance;
    this.injected = injected;
    this.ratio = ratio;
  }

  /** Fuente de tensión con su resistencia. */
  setSource(voltage: number, resistance: number): void {
    this.set(1 / resistance, voltage / resistance);
  }
}

/** Esfuerzo de un componente: se estropea si su media de los últimos `time` s pasa de `limit`. */
interface Strain {
  readonly load: number;
  readonly limit: number;
  readonly time: number;
}

/** Calentamiento por exceso de carga, con su inercia: aguanta un pico breve, no uno sostenido. */
export class Fatigue {
  private heat = 0;
  broken = false;

  /** Devuelve si acaba de romperse. */
  apply({ load, limit, time }: Strain, dt: number): boolean {
    if (this.broken) return false;
    this.heat += (load - this.heat) * (1 - Math.exp(-dt / time));
    this.broken = this.heat > limit;
    return this.broken;
  }

  repair(): void {
    this.heat = 0;
    this.broken = false;
  }
}

/** Comportamiento de una pieza dentro del circuito. */
export abstract class Device {
  abstract readonly branches: readonly Branch[];
  /** Posición de su mando. */
  control = 0;
  readonly fatigue = new Fatigue();

  /** Pone sus ramas al día antes de cada paso. */
  protected abstract update(dt: number): void;

  /** Tras cada solución: `true` si con ella cambia de estado y hay que resolver otra vez. */
  settle(): boolean {
    return false;
  }

  /** Con la solución definitiva del paso. */
  protected advance?(dt: number): void;

  protected strain(): Strain | null {
    return null;
  }

  prepare(dt: number): void {
    if (this.fatigue.broken) for (const branch of this.branches) branch.set(0);
    else this.update(dt);
  }

  /** Termina el paso. Devuelve si la pieza acaba de estropearse. */
  finish(dt: number): boolean {
    if (this.fatigue.broken) return false;
    this.advance?.(dt);
    const strain = this.strain();
    return strain !== null && this.fatigue.apply(strain, dt);
  }

  read(): Omit<ElectricalReading, 'broken'> {
    const { voltage, current } = this.main;
    return { voltage, current };
  }

  protected get main(): Branch {
    return this.branches[0]!;
  }

  protected get power(): number {
    return this.main.voltage * this.main.current;
  }
}

type Model<K extends ElectricalModel['kind']> = Extract<ElectricalModel, { kind: K }>;

class Resistor extends Device {
  readonly branches: readonly [Branch];

  constructor(
    private readonly model: Model<'resistor'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
  }

  protected update(): void {
    this.main.set(1 / this.model.resistance);
  }

  protected override strain(): Strain {
    return { load: this.power / this.model.power, limit: 2, time: 1 };
  }
}

class Switch extends Device {
  readonly branches: readonly [Branch];

  constructor([port]: readonly Nodes[]) {
    super();
    this.branches = [new Branch(port!)];
  }

  protected update(): void {
    this.main.set(this.control > 0 ? 1 / CONTACT : 0);
  }
}

class Fuse extends Device {
  readonly branches: readonly [Branch];

  constructor(
    private readonly model: Model<'fuse'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
  }

  protected update(): void {
    this.main.set(1 / CONTACT);
  }

  // Se funde por calor, que crece con el cuadrado de la corriente.
  protected override strain(): Strain {
    return { load: (this.main.current / this.model.rating) ** 2, limit: 1.3, time: 0.5 };
  }
}

class Battery extends Device {
  readonly branches: readonly [Branch];
  /** Culombios. */
  private readonly full: number;
  private charge: number;

  constructor(
    private readonly model: Model<'battery'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
    this.full = this.charge = model.capacity * 3600;
  }

  protected update(): void {
    const level = Math.min(1, this.charge / this.full / LOW_CHARGE);
    this.main.setSource(this.model.voltage * level, this.model.resistance);
  }

  protected override advance(dt: number): void {
    this.charge = Math.min(this.full, Math.max(0, this.charge + this.main.current * dt));
  }

  override read() {
    return { ...super.read(), charge: this.charge / this.full };
  }
}

class Supply extends Device {
  readonly branches: readonly [Branch];
  /** Ha llegado a su corriente máxima: ya no manda la tensión. */
  private limited = false;

  constructor(
    private readonly model: Model<'supply'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
  }

  private get voltage(): number {
    return this.model.voltage ?? this.control;
  }

  protected update(): void {
    if (this.limited) this.main.set(0, this.model.limit);
    else this.main.setSource(this.voltage, CONTACT);
  }

  override settle(): boolean {
    if (this.fatigue.broken) return false;
    const limited = this.limited
      ? this.main.voltage < this.voltage
      : -this.main.current > this.model.limit;
    if (limited === this.limited) return false;
    this.limited = limited;
    this.update();
    return true;
  }

  protected override strain(): Strain | null {
    return this.model.trips ? { load: Number(this.limited), limit: 0.5, time: 3 } : null;
  }
}

class Transformer extends Device {
  readonly branches: readonly [Branch];

  constructor(
    private readonly model: Model<'transformer'>,
    [input, output]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(output!, input!)];
  }

  protected update(): void {
    const { input, power } = this.model;
    const resistance = (TRANSFORMER_DROP * Math.max(this.control, 1) ** 2) / power;
    this.main.set(1 / resistance, 0, this.control / input);
  }

  protected override strain(): Strain {
    return { load: Math.abs(this.power) / this.model.power, limit: 3, time: 8 };
  }

  override read() {
    const { inputVoltage, ratio, current } = this.main;
    return { ...super.read(), input: { voltage: inputVoltage, current: -ratio * current } };
  }
}

/** V·s/rad, que equivale a N·m/A: une la parte eléctrica del motor con la mecánica. */
const motorConstant = ({ voltage, speed }: Model<'motor'>) => voltage / speed;

export class MotorDevice extends Device {
  readonly branches: readonly [Branch];
  /** Ω. Parado y a su tensión nominal, da su par máximo. */
  readonly resistance: number;
  /** rad/s de su eje. */
  private spin = 0;
  /** Ω del resto del circuito, vistos desde sus bornes. */
  outside = Infinity;

  constructor(
    private readonly model: Model<'motor'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
    this.resistance = Math.abs((motorConstant(model) * model.voltage) / model.torque);
  }

  /** Si no mueve nada, `null`: gira libre. */
  setSpin(spin: number | null): void {
    this.spin = spin ?? this.main.voltage / motorConstant(this.model);
  }

  protected update(): void {
    this.main.setSource(motorConstant(this.model) * this.spin, this.resistance);
  }

  protected override strain(): Strain {
    return { load: Math.abs(this.main.voltage / this.model.voltage), limit: 2.5, time: 2 };
  }

  /**
   * Incluye la resistencia del resto del circuito: así el motor físico ya cuenta con que su
   * tensión bajará al pedir más corriente, y no oscila.
   */
  get command(): MotorCommand {
    if (this.fatigue.broken || !Number.isFinite(this.outside)) return { speed: 0, gain: 0 };
    const constant = motorConstant(this.model);
    const supplied = this.main.voltage + this.main.current * this.outside;
    return { speed: supplied / constant, gain: constant ** 2 / (this.resistance + this.outside) };
  }
}

/** `null` si la pieza no puede funcionar con sus parámetros. */
export function createDevice(model: ElectricalModel, ports: readonly Nodes[]): Device | null {
  switch (model.kind) {
    case 'resistor':
      return new Resistor(model, ports);
    case 'switch':
      return new Switch(ports);
    case 'fuse':
      return new Fuse(model, ports);
    case 'battery':
      return new Battery(model, ports);
    case 'supply':
      return new Supply(model, ports);
    case 'transformer':
      return new Transformer(model, ports);
    case 'motor':
      return Math.abs(model.speed) > 1e-3 && model.torque > 0
        ? new MotorDevice(model, ports)
        : null;
  }
}
