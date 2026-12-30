import type { HydraulicModel } from '@/entities/types';
import { Branch, GROUND, type Network, type Nodes } from '@/systems/network/Network';
import { Passage } from './Passage';

/** kg/m³ del agua. */
export const WATER = 1000;

type Model<K extends HydraulicModel['kind']> = Extract<HydraulicModel, { kind: K }>;

/** Lo que rodea a una pieza en un paso. */
export interface Conditions {
  readonly dt: number;
  /** m/s² */
  readonly gravity: number;
  /** Altura en el mundo de cada una de sus bocas, y la del fondo si es un depósito. */
  readonly heights: readonly number[];
  readonly base: number;
  /** Posición de su mando. */
  readonly control: number;
  /** Parte de su tensión nominal que recibe; null si no tiene cables. */
  readonly supply: number | null;
  /** m/s a los que ha subido, en el último paso, lo que lleva un cilindro; rad/s de una turbina. */
  readonly speed: number;
}

export interface HydraulicReading {
  /** m³/s */
  readonly flow: number;
  /** Pa por encima de la atmosférica. */
  readonly pressure: number;
  /** Solo los depósitos: m³ de agua y parte de su capacidad. */
  readonly volume?: number;
  readonly level?: number;
  /** Solo las turbinas: W que entrega en su eje. */
  readonly power?: number;
  /** Solo las centrales: W de corriente que puede dar. */
  readonly available?: number;
}

/**
 * Cómo empuja un cilindro: hacia `speed`, con `gain` N por cada m/s que le falte. En una turbina,
 * N·m por cada rad/s.
 */
export interface PistonCommand {
  readonly speed: number;
  readonly gain: number;
  /** N con los que empuja ahora. */
  readonly force: number;
}

export const NO_PUSH: PistonCommand = { speed: 0, gain: 0, force: 0 };

/** Pa por (m³/s)² de un estrechamiento, según su área y lo que estorba. */
export const lossOf = (area: number, coefficient: number) =>
  (coefficient * WATER) / (2 * area ** 2);

/** Comportamiento de una pieza dentro de la instalación. */
export abstract class HydraulicDevice {
  abstract readonly passages: readonly Passage[];
  /** Ramas que no son un paso de agua corriente. */
  readonly extra: readonly Branch[] = [];

  abstract prepare(conditions: Conditions): void;
  finish?(conditions: Conditions, network: Network): void;

  get flow(): number {
    return this.passages[0]!.flow;
  }
}

/**
 * Depósito abierto por arriba. Una boca cubierta da la presión del agua que tiene encima; por una
 * que no lo está solo puede caer agua hacia dentro.
 */
export class Tank extends HydraulicDevice {
  readonly passages: readonly Passage[];
  /** m de agua. Puede quedar algo por debajo de cero: lo que se ha tomado de más en un paso. */
  private depth: number;
  /** m que sube la superficie por lo que está metido en el agua. */
  private lifted = 0;

  constructor(
    private readonly model: Model<'tank'>,
    nodes: readonly number[],
  ) {
    super();
    this.passages = nodes.map((node) => new Passage([node, GROUND]));
    this.depth = model.height * model.fill;
  }

  override get flow(): number {
    return this.passages.reduce((sum, { flow }) => sum + flow, 0);
  }

  get level(): number {
    return Math.max(0, (this.depth + this.lifted) / this.model.height);
  }

  get volume(): number {
    return Math.max(0, this.depth) * this.model.area;
  }

  /** Echa agua por arriba, o la quita. La que no cabe se derrama. */
  pour(volume: number): void {
    const room = Math.max(this.model.height - this.lifted, 0);
    this.depth = Math.min(this.depth + volume / this.model.area, room);
  }

  /** m³ de agua que aparta lo que tiene dentro. */
  displace(volume: number): void {
    this.lifted = volume / this.model.area;
    this.pour(0);
  }

  prepare({ dt, gravity, base }: Conditions): void {
    const weight = WATER * gravity;
    const surface = this.depth + this.lifted;
    this.passages.forEach((passage, i) => {
      const mouth = this.model.levels[i]!;
      const covered = surface > mouth && this.depth > 0;
      passage.set({
        offset: weight * (base + (covered ? surface : mouth)),
        // Su propio nivel cambia durante el paso: contar con ello evita oscilaciones.
        linear: covered ? (weight * dt) / this.model.area : 0,
        oneWay: !covered,
      });
    });
  }

  override finish({ dt }: Conditions): void {
    this.pour(this.flow * dt);
  }
}

/** Agua de la red, siempre a la misma presión. */
export class Main extends HydraulicDevice {
  readonly passages: readonly [Passage];

  constructor(
    private readonly model: Model<'main'>,
    [node]: readonly number[],
  ) {
    super();
    this.passages = [new Passage([GROUND, node!])];
  }

  prepare({ gravity, heights }: Conditions): void {
    this.passages[0].set({
      offset: -(this.model.pressure + WATER * gravity * heights[0]!),
      quadratic: lossOf(this.model.area, 1),
      oneWay: true,
    });
  }
}

/** Bomba centrífuga: cuanta más agua da, menos presión. Parada, deja pasar la que cae sola. */
export class Pump extends HydraulicDevice {
  readonly passages: readonly [Passage];

  constructor(
    private readonly model: Model<'pump'>,
    [from, to]: readonly number[],
  ) {
    super();
    this.passages = [new Passage([from!, to!])];
  }

  prepare({ supply }: Conditions): void {
    const { pressure, flow } = this.model;
    const speed = Math.min(supply ?? 1, 2);
    this.passages[0].set({
      offset: -pressure * speed ** 2,
      quadratic: pressure / flow ** 2,
      oneWay: true,
    });
  }
}

/** Parte de su tensión con la que se abre una válvula eléctrica. */
const VALVE_PULLS = 0.6;
/** Estorbo de una válvula del todo abierta. */
const VALVE_LOSS = 0.5;

export class Valve extends HydraulicDevice {
  readonly passages: readonly [Passage];

  constructor(
    private readonly model: Model<'valve'>,
    [from, to]: readonly number[],
  ) {
    super();
    this.passages = [new Passage([from!, to!])];
  }

  prepare({ control, supply }: Conditions): void {
    const opening = this.model.electric
      ? Number((supply ?? 0) >= VALVE_PULLS)
      : Math.max(0, control / 100);
    this.passages[0].set({
      open: opening > 0.001,
      quadratic: lossOf(this.model.area * Math.max(opening, 0.001), VALVE_LOSS),
    });
  }
}

export class CheckValve extends HydraulicDevice {
  readonly passages: readonly [Passage];

  constructor(
    private readonly model: Model<'check'>,
    [from, to]: readonly number[],
  ) {
    super();
    this.passages = [new Passage([from!, to!])];
  }

  prepare(): void {
    this.passages[0].set({ quadratic: lossOf(this.model.area, VALVE_LOSS), oneWay: true });
  }
}

/** Salida al aire. */
export class Spout extends HydraulicDevice {
  readonly passages: readonly [Passage];

  constructor(
    private readonly model: Model<'spout'>,
    [node]: readonly number[],
  ) {
    super();
    this.passages = [new Passage([node!, GROUND])];
  }

  prepare({ gravity, base }: Conditions): void {
    this.passages[0].set({
      offset: WATER * gravity * base,
      quadratic: lossOf(this.model.area, 1),
      oneWay: true,
    });
  }
}

/** m que cede un pistón por cada Pa: el agua y las tuberías se comprimen un poco. */
const SOFTNESS = 3e-9;

/** m/s que como mucho se le pide ganar a un cilindro en un paso. */
const MAX_SPEED_GAIN = 4;

/**
 * Cilindro de doble efecto. El pistón obliga a pasar el agua que desplaza al moverse, y la
 * diferencia de presión entre sus dos caras lo empuja.
 */
export class Piston extends HydraulicDevice {
  /** Una cámara sin tubería está abierta al aire. */
  readonly passages: readonly Passage[];
  override readonly extra: readonly [Branch];
  private speed = 0;
  /** Pa de diferencia entre sus dos caras. */
  private push = 0;
  command: PistonCommand = NO_PUSH;

  constructor(
    private readonly model: Model<'cylinder'>,
    private readonly nodes: Nodes,
    piped: readonly boolean[],
  ) {
    super();
    this.extra = [new Branch(nodes)];
    this.passages = nodes.filter((_, i) => !piped[i]).map((node) => new Passage([node, GROUND]));
  }

  get area(): number {
    return this.model.area;
  }

  override get flow(): number {
    return this.speed * this.model.area;
  }

  prepare({ dt, gravity, base, speed }: Conditions): void {
    this.speed = speed;
    const give = (SOFTNESS * this.model.area) / dt;
    this.extra[0].set(give, this.push * give - speed * this.model.area);
    // Las dos bocas se miden a la misma altura: el peso del agua de dentro no cuenta.
    for (const vent of this.passages) vent.set({ offset: WATER * gravity * base });
  }

  /**
   * Incluye lo que frena el resto de la instalación: así el empuje ya cuenta con que la presión
   * bajará si se mueve más deprisa, y no oscila.
   */
  override finish(_: Conditions, network: Network): void {
    const { area } = this.model;
    const resistance = network.resistanceBetween(this.nodes);
    this.push = this.extra[0].voltage;
    const force = this.push * area;
    // Con poca resistencia, el objetivo sería una velocidad enorme, que la física recorta al
    // acercarse a los topes. La misma fuerza se expresa con una velocidad moderada.
    const gain = Math.max(area ** 2 * resistance, Math.abs(force) / MAX_SPEED_GAIN);
    this.command = { speed: this.speed + force / gain, gain, force };
  }
}

/** Parte de la boca por la que el agua se escapa entre los álabes sin empujarlos. */
const SLIP = 0.03;
/** rad/s que como mucho se le pide ganar a una turbina en un paso. */
const MAX_SPIN_GAIN = 40;

/**
 * Turbina: el agua que pasa hace girar el eje, y la presión que pierde lo empuja. Es un pistón que
 * da vueltas, con un hueco por el que siempre se escapa algo. Si el eje la arrastra, bombea.
 */
export class Turbine extends HydraulicDevice {
  readonly passages: readonly Passage[];
  override readonly extra: readonly [Branch];
  private readonly slip: Passage;
  private spin = 0;
  /** Pa entre la entrada y la salida. */
  private drop = 0;
  command: PistonCommand = NO_PUSH;

  constructor(
    private readonly model: Model<'turbine'>,
    private readonly nodes: Nodes,
    piped: readonly boolean[],
  ) {
    super();
    this.extra = [new Branch(nodes)];
    this.slip = new Passage(nodes);
    // Una boca sin tubería da al aire.
    const vents = nodes.filter((_, i) => !piped[i]).map((node) => new Passage([node, GROUND]));
    this.passages = [this.slip, ...vents];
  }

  override get flow(): number {
    return this.spin * this.model.displacement + this.slip.flow;
  }

  /** W */
  get power(): number {
    return this.command.force * this.spin;
  }

  prepare({ dt, gravity, base, speed }: Conditions): void {
    const { displacement, area } = this.model;
    this.spin = speed;
    const give = (SOFTNESS * displacement) / dt;
    this.extra[0].set(give, this.drop * give - speed * displacement);
    this.slip.set({ quadratic: lossOf(area * SLIP, 1) });
    for (const vent of this.passages.slice(1)) {
      vent.set({ offset: WATER * gravity * base, quadratic: lossOf(area, 1) });
    }
  }

  override finish(_: Conditions, network: Network): void {
    const { displacement } = this.model;
    const resistance = network.resistanceBetween(this.nodes);
    this.drop = this.extra[0].voltage;
    const force = this.drop * displacement;
    const gain = Math.max(displacement ** 2 * resistance, Math.abs(force) / MAX_SPIN_GAIN, 1e-9);
    this.command = { speed: this.spin + force / gain, gain, force };
  }
}

/**
 * Rueda Pelton: el agua sale a chorro por una tobera y le da a sus cucharas. Lo que pasa depende
 * solo de la presión y de lo abierta que esté, no de la corriente que se le pida.
 */
export class Hydro extends HydraulicDevice {
  readonly passages: readonly Passage[];
  private resistance = Infinity;

  constructor(
    private readonly model: Model<'hydro'>,
    nodes: Nodes,
    piped: readonly boolean[],
  ) {
    super();
    const vents = nodes.filter((_, i) => !piped[i]).map((node) => new Passage([node, GROUND]));
    this.passages = [new Passage(nodes), ...vents];
  }

  /** W de corriente que puede dar. */
  get power(): number {
    const { efficiency, power } = this.model;
    const flow = Math.max(0, this.flow);
    if (flow === 0) return 0;
    return Math.min(power, efficiency * this.resistance * flow ** 3);
  }

  prepare({ gravity, base, control }: Conditions): void {
    const opening = Math.max(0, control / 100);
    this.resistance = this.model.resistance / Math.max(opening, 0.001) ** 2;
    this.passages[0]!.set({
      open: opening > 0.001,
      quadratic: this.resistance,
      oneWay: true,
    });
    for (const vent of this.passages.slice(1)) {
      vent.set({ offset: WATER * gravity * base, quadratic: this.model.resistance * 0.01 });
    }
  }
}

export function createHydraulicDevice(
  model: HydraulicModel,
  nodes: readonly number[],
  piped: readonly boolean[],
): HydraulicDevice {
  switch (model.kind) {
    case 'tank':
      return new Tank(model, nodes);
    case 'main':
      return new Main(model, nodes);
    case 'pump':
      return new Pump(model, nodes);
    case 'valve':
      return new Valve(model, nodes);
    case 'check':
      return new CheckValve(model, nodes);
    case 'spout':
      return new Spout(model, nodes);
    case 'turbine':
      return new Turbine(model, [nodes[0]!, nodes[1]!], piped);
    case 'hydro':
      return new Hydro(model, [nodes[0]!, nodes[1]!], piped);
    case 'cylinder':
      return new Piston(model, [nodes[0]!, nodes[1]!], piped);
  }
}
