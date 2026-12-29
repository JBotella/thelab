import { clamp, lerp } from '@/core/math';
import { Branch, type Nodes } from '@/systems/network/Network';
import { CONTACT, Device, type Model, type Strain } from './Device';

/** Parte de su tensión que un diodo pierde de más a su corriente nominal. */
const DIODE_SLOPE = 0.05;

export class Diode extends Device {
  readonly branches: readonly [Branch];
  private readonly resistance: number;
  private conducting = false;

  constructor(
    private readonly model: Model<'diode'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
    this.resistance = model.resistance ?? (DIODE_SLOPE * model.forward) / model.rating;
  }

  protected update(): void {
    if (this.conducting) this.main.setSource(this.model.forward, this.resistance);
    else this.main.set(0);
  }

  override settle(): boolean {
    if (this.fatigue.broken) return false;
    const { voltage, current } = this.main;
    const conducting = this.conducting ? current >= 0 : voltage > this.model.forward;
    if (conducting === this.conducting) return false;
    this.conducting = conducting;
    this.update();
    return true;
  }

  protected override strain(): Strain {
    return { load: this.main.current / this.model.rating, limit: 1.5, time: 0.5 };
  }
}

/** Ω en serie con un condensador: limita el golpe de corriente al conectarlo. */
const CAPACITOR_LOSS = 0.01;

export class Capacitor extends Device {
  readonly branches: readonly [Branch];
  /** V entre sus placas. */
  private stored = 0;

  constructor(
    private readonly model: Model<'capacitor'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
  }

  // Método de Euler implícito: estable aunque se cargue mucho más rápido que un paso.
  protected update(dt: number): void {
    this.main.setSource(this.stored, CAPACITOR_LOSS + dt / this.model.capacitance);
  }

  protected override advance(dt: number): void {
    this.stored += (this.main.current * dt) / this.model.capacitance;
  }

  protected override strain(): Strain {
    return { load: Math.abs(this.main.voltage) / this.model.voltage, limit: 1.3, time: 0.5 };
  }
}

export class Inductor extends Device {
  readonly branches: readonly [Branch];
  /** A que pasan por ella: no pueden cambiar de golpe. */
  private flowing = 0;

  constructor(
    private readonly model: Model<'inductor'>,
    [port]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(port!)];
  }

  // Euler implícito, como el condensador.
  protected update(dt: number): void {
    const opposition = this.model.inductance / dt;
    this.main.setSource(-opposition * this.flowing, this.model.resistance + opposition);
  }

  protected override advance(): void {
    this.flowing = this.main.current;
  }

  protected override strain(): Strain {
    return { load: Math.abs(this.main.current) / this.model.rating, limit: 1.5, time: 1 };
  }
}

/** Voltios de la puerta con los que un transistor empieza a conducir y conduce del todo. */
const GATE_OPENS = 2;
const GATE_FULL = 4;
const GATE_LIMIT = 25;
/** Ω entre la puerta y el surtidor: sin conectar, la puerta queda a cero. */
const GATE_RESISTANCE = 1e6;
/** Órdenes de magnitud entre conducir del todo y casi nada. */
const CHANNEL_RANGE = 9;

export class Transistor extends Device {
  readonly branches: readonly [Branch, Branch];
  /** 0 cortado, 1 conduciendo del todo. */
  private opening = 0;

  constructor(
    private readonly model: Model<'transistor'>,
    [channel, gate]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(channel!), new Branch(gate!)];
  }

  protected update(): void {
    const { opening } = this;
    const conductance = opening > 0 ? 10 ** lerp(-CHANNEL_RANGE, 0, opening) / CONTACT : 0;
    this.branches[0].set(conductance);
    this.branches[1].set(1 / GATE_RESISTANCE);
  }

  // Su conductancia depende de la tensión que él mismo provoca: se busca el equilibrio.
  override settle(): boolean {
    if (this.fatigue.broken) return false;
    const gate = this.branches[1].voltage;
    const target = clamp((gate - GATE_OPENS) / (GATE_FULL - GATE_OPENS), 0, 1);
    if (Math.abs(target - this.opening) < 1e-3) return false;
    const fully = target === 0 || target === 1;
    this.opening = fully ? target : lerp(this.opening, target, 0.6);
    this.update();
    return true;
  }

  protected override strain(): Strain {
    const load = Math.max(
      Math.abs(this.main.current) / this.model.rating,
      Math.abs(this.branches[1].voltage) / GATE_LIMIT,
    );
    return { load, limit: 1.5, time: 0.5 };
  }
}

/** Parte de su tensión nominal con la que un relé se activa, y con la que se suelta. */
const RELAY_PULLS = 0.7;
const RELAY_DROPS = 0.35;

export class Relay extends Device {
  readonly branches: readonly [Branch, Branch, Branch];
  private active = false;

  constructor(
    private readonly model: Model<'relay'>,
    [coil, open, closed]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(coil!), new Branch(open!), new Branch(closed!)];
  }

  protected update(): void {
    const [coil, open, closed] = this.branches;
    coil.set(this.model.power / this.model.voltage ** 2);
    open.set(this.active ? 1 / CONTACT : 0);
    closed.set(this.active ? 0 : 1 / CONTACT);
  }

  // Una vez por paso, no por solución: un relé que se corta a sí mismo zumba, no se bloquea.
  protected override advance(): void {
    const level = Math.abs(this.main.voltage) / this.model.voltage;
    this.active = level > (this.active ? RELAY_DROPS : RELAY_PULLS);
  }

  protected override strain(): Strain {
    return { load: this.power / this.model.power, limit: 4, time: 1 };
  }
}

export class Potentiometer extends Device {
  readonly branches: readonly [Branch, Branch];

  constructor(
    private readonly model: Model<'potentiometer'>,
    [first, second]: readonly Nodes[],
  ) {
    super();
    this.branches = [new Branch(first!), new Branch(second!)];
  }

  protected update(): void {
    const { resistance } = this.model;
    const part = (share: number) => 1 / Math.max(resistance * share, CONTACT);
    this.branches[0].set(part(1 - this.control / 100));
    this.branches[1].set(part(this.control / 100));
  }

  protected override strain(): Strain {
    const dissipated = this.branches.reduce((sum, b) => sum + b.voltage * b.current, 0);
    return { load: dissipated / this.model.power, limit: 2, time: 1 };
  }
}
