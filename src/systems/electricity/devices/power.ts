import { Branch, type Nodes } from '@/systems/network/Network';
import { CONTACT, Device, type Model, type MotorCommand, type Strain } from './Device';

/** Por debajo de esta carga, la tensión de una batería cae hasta cero. */
const LOW_CHARGE = 0.1;
/** Parte de la tensión que pierde un transformador a plena carga. */
const TRANSFORMER_DROP = 0.05;

export class Resistor extends Device {
  readonly branches: readonly [Branch];
  /** Un horno que ya está a su temperatura deja de gastar. */
  demanded = true;

  constructor(
    private readonly model: Model<'resistor'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
  }

  protected update(): void {
    this.main.set(this.demanded ? 1 / this.model.resistance : 0);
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

  /** Wh que guarda, y los que le caben. */
  get energy(): number {
    return (this.charge * this.model.voltage) / 3600;
  }

  get capacity(): number {
    return (this.full * this.model.voltage) / 3600;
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
 * Placa solar, aerogenerador o central: hasta cerca de su tensión en vacío, da la corriente que puede; de ahí en
 * adelante cae en línea recta. Lleva un diodo: de noche, o sin viento, no gasta la batería.
 */
abstract class Harvester extends Device {
  readonly branches: readonly [Branch];
  private state: 'current' | 'slope' | 'blocked' = 'slope';

  constructor(
    protected readonly model: Model<'solar' | 'turbine'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
  }

  /** W que puede dar ahora. */
  protected abstract get watts(): number;

  /** A que da en cortocircuito. */
  private get available(): number {
    return this.watts / (this.model.voltage * KNEE);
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
}

export class Solar extends Harvester {
  /** W/m² que le llegan. */
  light = 0;

  protected get watts(): number {
    return (this.model.power * this.light) / FULL_SUN;
  }

  override read() {
    return { ...super.read(), light: this.light };
  }
}

/** El regulador de un aerogenerador o de una central: da la corriente que le dejan el viento, el agua o el vapor. */
export class WindSource extends Harvester {
  watts = 0;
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

/** Parte de su tensión que lleva a un regulador a pedir lo mismo, y veces que la aguanta. */
const BROWNOUT = 0.5;
const OVERVOLTAGE = 1.5;

export class Regulator extends Device {
  readonly branches: readonly [Branch];
  /** W que se le piden. */
  asked = 0;
  /** V que le llegan, sin los saltos de un paso a otro. */
  private supplied: number;

  constructor(
    private readonly model: Model<'regulator'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
    this.supplied = model.voltage;
  }

  /** Parte de su tensión que recibe, de 0 a 1. */
  get share(): number {
    return this.fatigue.broken ? 0 : Math.min(1, this.supplied / this.model.voltage);
  }

  protected update(): void {
    this.main.set(this.asked / Math.max(this.supplied, this.model.voltage * BROWNOUT) ** 2);
  }

  protected override advance(): void {
    this.supplied += (Math.abs(this.main.voltage) - this.supplied) * 0.3;
  }

  protected override strain(): Strain {
    const load = Math.abs(this.main.voltage) / this.model.voltage;
    return { load, limit: OVERVOLTAGE, time: 0.3 };
  }
}

/** V·s/rad, que equivale a N·m/A: une la parte eléctrica del motor con la mecánica. */
const motorConstant = ({ voltage, speed }: Model<'motor'>) => voltage / speed;

/** N·m con los que rozan las escobillas de un rotor casero. */
const BRUSHES = 2e-4;
/** V·s/rad por debajo de los que un rotor no hace nada, y rad/s a los que ya se desharía. */
const WEAK = 1e-4;
const TOP_SPIN = 1500;

/** V por debajo de los que un regulador no funciona. */
const MIN_SUPPLY = 1;

export class MotorDevice extends Device {
  readonly branches: readonly [Branch];
  /** Ω. Parado y a su tensión nominal, da su par máximo. */
  readonly resistance: number;
  /** T que cruzan su bobina, si no lleva imanes propios. */
  flux = 0;
  /** rad/s de su eje. */
  private spin = 0;
  /** Ω del resto del circuito, vistos desde sus bornes. */
  outside = Infinity;
  /** En un coche: la parte de su par que se le pide. null si va conectado sin regulador. */
  private effort: number | null = null;
  /** V de la batería, sin los saltos de un paso a otro. */
  private supplied = 0;

  constructor(
    private readonly model: Model<'motor'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
    this.resistance =
      model.winding?.resistance ?? Math.abs((motorConstant(model) * model.voltage) / model.torque);
  }

  /** V·s/rad. Con escobillas, la bobina da de media 2/π de lo que da cuando está de frente. */
  private get constant(): number {
    const { winding } = this.model;
    if (!winding) return motorConstant(this.model);
    return (2 / Math.PI) * winding.turns * winding.area * this.flux;
  }

  /** Si no mueve nada, `null`: gira libre. */
  setSpin(spin: number | null): void {
    this.spin = spin ?? this.freeSpin;
  }

  private get freeSpin(): number {
    const { constant } = this;
    if (!this.model.winding) return this.main.voltage / constant;
    // Sin campo bastante, no vence ni el roce de las escobillas.
    const spare = Math.abs(this.main.voltage) - (BRUSHES * this.resistance) / Math.abs(constant);
    if (Math.abs(constant) < WEAK || spare <= 0) return 0;
    return (
      Math.sign(this.main.voltage) *
      Math.min(spare / Math.abs(constant), TOP_SPIN) *
      Math.sign(constant)
    );
  }

  /**
   * Con un regulador, que toma de la batería justo la potencia que hace falta para dar una parte
   * `effort` del par máximo; negativa, frena y la recarga. Devuelve los N·m que da.
   */
  drive(effort: number, spin: number): number {
    this.effort = effort;
    this.spin = spin;
    return motorConstant(this.model) * this.driven;
  }

  /** A que pasan por el motor con el regulador. */
  private get driven(): number {
    if (this.fatigue.broken || this.supplied < MIN_SUPPLY) return 0;
    const back = Math.abs(motorConstant(this.model) * this.spin);
    const wanted = ((this.effort ?? 0) * this.model.voltage) / this.resistance;
    // Ni más tensión de la que hay, ni frenar más allá de donde más se recupera: con más
    // corriente, la energía se quedaría en calor dentro del motor.
    const most = Math.max(0, (this.supplied - back) / this.resistance);
    return Math.min(most, Math.max(wanted, -back / (2 * this.resistance)));
  }

  protected update(): void {
    if (this.effort !== null) {
      const { voltage } = this.main;
      this.supplied += (Math.abs(voltage) - this.supplied) / 2;
      const current = this.driven;
      const back = Math.abs(motorConstant(this.model) * this.spin);
      const power = (back + current * this.resistance) * current;
      this.main.set(0, Math.abs(voltage) < MIN_SUPPLY ? 0 : -power / voltage);
      return;
    }
    this.main.setSource(this.constant * this.spin, this.resistance);
  }

  protected override strain(): Strain {
    // El regulador lo protege.
    const load = this.effort === null ? Math.abs(this.main.voltage / this.model.voltage) : 0;
    return { load, limit: 2.5, time: 2 };
  }

  /**
   * Incluye la resistencia del resto del circuito: así el motor físico ya cuenta con que su
   * tensión bajará al pedir más corriente, y no oscila.
   */
  get command(): MotorCommand {
    if (this.fatigue.broken || !Number.isFinite(this.outside)) return { speed: 0, gain: 0 };
    const { constant } = this;
    if (Math.abs(constant) < WEAK) return { speed: 0, gain: 0 };
    const supplied = this.main.voltage + this.main.current * this.outside;
    return { speed: supplied / constant, gain: constant ** 2 / (this.resistance + this.outside) };
  }
}
