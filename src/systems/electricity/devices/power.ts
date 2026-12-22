import { Branch, type Nodes } from '@/systems/network/Network';
import { CONTACT, Device, type Model, type MotorCommand, type Strain } from './Device';

/** Por debajo de esta carga, la tensión de una batería cae hasta cero. */
const LOW_CHARGE = 0.1;
/** Parte de la tensión que pierde un transformador a plena carga. */
const TRANSFORMER_DROP = 0.05;

export class Resistor extends Device {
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

export class Switch extends Device {
  readonly branches: readonly [Branch];

  constructor([port]: readonly Nodes[]) {
    super();
    this.branches = [new Branch(port!)];
  }

  protected update(): void {
    this.main.set(this.control > 0 ? 1 / CONTACT : 0);
  }
}

export class Fuse extends Device {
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

export class Battery extends Device {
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
    this.full = model.capacity * 3600;
    this.charge = this.full * model.charge;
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

/** Parte de la tensión en vacío a la que una placa da su potencia máxima. */
const KNEE = 0.8;
/** W/m² con los que da su potencia nominal. */
const FULL_SUN = 1000;

/**
 * Placa solar: hasta cerca de su tensión en vacío, da la corriente que le deja la luz; de ahí en
 * adelante cae en línea recta. Lleva un diodo: de noche no gasta la batería.
 */
export class Solar extends Device {
  readonly branches: readonly [Branch];
  /** W/m² que le llegan. */
  light = 0;
  private state: 'current' | 'slope' | 'blocked' = 'slope';

  constructor(
    private readonly model: Model<'solar'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
  }

  /** A que da en cortocircuito con la luz que recibe. */
  private get available(): number {
    const { power, voltage } = this.model;
    return ((power / (voltage * KNEE)) * this.light) / FULL_SUN;
  }

  protected update(): void {
    const { voltage } = this.model;
    const { available } = this;
    if (this.state === 'blocked' || available < 1e-6) this.main.set(0);
    else if (this.state === 'current') this.main.set(0, available);
    else this.main.setSource(voltage, (voltage * (1 - KNEE)) / available);
  }

  override settle(): boolean {
    if (this.fatigue.broken) return false;
    const { voltage } = this.main;
    const open = this.model.voltage;
    const state =
      voltage > open * (1 + 1e-6) ? 'blocked' : voltage < open * KNEE ? 'current' : 'slope';
    if (state === this.state) return false;
    // Entre dos tramos siempre se pasa por el del medio: así no va y viene.
    this.state = this.state === 'slope' ? state : 'slope';
    this.update();
    return true;
  }

  override read() {
    return { ...super.read(), light: this.light };
  }
}

export class Supply extends Device {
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

/** Ω propios de un generador de alterna. */
const ALTERNATOR_RESISTANCE = 0.02;

export class Alternator extends Device {
  readonly branches: readonly [Branch];
  /** Radianes: se acumulan, para que al cambiar la frecuencia la onda no dé saltos. */
  private angle = 0;

  constructor(
    private readonly model: Model<'alternator'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
  }

  protected update(dt: number): void {
    this.angle = (this.angle + 2 * Math.PI * this.control * dt) % (2 * Math.PI);
    this.main.setSource(this.model.voltage * Math.sin(this.angle), ALTERNATOR_RESISTANCE);
  }

  protected override strain(): Strain {
    return { load: Math.abs(this.main.current) / this.model.limit, limit: 1.2, time: 1 };
  }
}

export class Transformer extends Device {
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
