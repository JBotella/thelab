import { BOARD_LINES, BOARD_SOURCES } from '@/entities/electricity/switchboard';
import { Branch, type Nodes } from '@/systems/network/Network';
import { CONTACT, Device, type Model, type Strain } from './Device';
import type { Battery } from './power';

/** Carga por debajo de la que corta cada salida: la primera es la última en apagarse. */
const RESERVES = [0.05, 0.2, 0.2] as const;
/** Lo que ha de subir para volver a darla: si no, se encendería y apagaría sin parar. */
const RECOVERS = 0.1;
/** Carga con la que una salida de sobrantes empieza, y con la que para. */
const PLENTY = [0.9, 0.8] as const;
/** Entradas que se pierden si no se gastan: el sol y el viento. */
const FREE = 2;

/** Lo que pasa por un cuadro, en W. */
export interface BoardFlows {
  /** Por cada entrada, en el orden de `BOARD_LINES`. */
  readonly sources: readonly number[];
  readonly loads: readonly number[];
  /** Salidas que tienen corriente. */
  readonly on: readonly boolean[];
  /** La salida 3 espera a que sobre. */
  readonly waiting: boolean;
  /** Wh que guardan sus baterías y los que caben; null si no hay ninguna. */
  readonly stored: { readonly now: number; readonly full: number } | null;
}

/**
 * Cuadro eléctrico: une las fuentes, la batería y lo que gasta. Las entradas llevan un diodo, para
 * que nada se alimente de la batería por ellas, y cada salida se corta si queda poca carga.
 */
export class Switchboard extends Device {
  readonly branches: readonly Branch[];
  /** Las que están unidas a sus bornes de batería. */
  batteries: readonly Battery[] = [];
  private readonly inputs: readonly Branch[];
  private readonly outputs: readonly Branch[];
  private readonly returns: readonly Branch[];
  /** Las entradas que dan corriente. */
  private readonly flowing = Array.from({ length: BOARD_SOURCES }, () => true);
  private on: boolean[] | null = null;
  private waiting = false;

  constructor(
    private readonly model: Model<'switchboard'>,
    ports: readonly Nodes[],
  ) {
    super();
    this.branches = ports.map((port) => new Branch(port));
    const joined = this.branches.slice(BOARD_LINES.length);
    const lines = BOARD_LINES.length - 1;
    this.inputs = joined.slice(0, BOARD_SOURCES);
    this.outputs = joined.slice(BOARD_SOURCES, lines);
    this.returns = joined.slice(lines);
  }

  private get stored() {
    if (this.batteries.length === 0) return null;
    const sum = (of: (battery: Battery) => number) =>
      this.batteries.reduce((total, battery) => total + of(battery), 0);
    return { now: sum(({ energy }) => energy), full: sum(({ capacity }) => capacity) };
  }

  /** Salidas con corriente, según lo que queda. */
  private ration(): boolean[] {
    const { stored } = this;
    if (!stored) return RESERVES.map(() => true);
    const level = stored.now / stored.full;
    return RESERVES.map((reserve, i) =>
      this.on?.[i] === false ? level > reserve + RECOVERS : level > reserve,
    );
  }

  /**
   * Con la batería casi llena y más sol o viento del que piden las otras dos. El agua y el vapor no
   * cuentan: gastarlos para guardar energía sería perderla.
   */
  private hasSurplus(): boolean {
    const { stored } = this;
    if (!stored) return false;
    const isOn = this.on?.[2] === true;
    if (stored.now / stored.full < PLENTY[isOn ? 1 : 0]) return false;
    const total = (branches: readonly Branch[]) =>
      branches.reduce((sum, { current }) => sum + Math.max(0, current), 0);
    return total(this.inputs.slice(0, FREE)) > total(this.outputs.slice(0, 2));
  }

  protected update(): void {
    const on = this.ration();
    this.waiting = this.model.surplus && !this.hasSurplus();
    if (this.waiting) on[2] = false;
    this.on = on;
    this.inputs.forEach((input, i) => input.set(this.flowing[i] ? 1 / CONTACT : 0));
    this.outputs.forEach((output, i) => output.set(this.on![i] ? 1 / CONTACT : 0));
    for (const branch of this.returns) branch.set(1 / CONTACT);
  }

  override settle(): boolean {
    if (this.fatigue.broken) return false;
    let changed = false;
    this.inputs.forEach((input, i) => {
      const flows = this.flowing[i] ? input.current > -1e-5 : input.voltage > 1e-5;
      if (flows === this.flowing[i]) return;
      this.flowing[i] = flows;
      input.set(flows ? 1 / CONTACT : 0);
      changed = true;
    });
    return changed;
  }

  protected override strain(): Strain {
    const most = Math.max(...this.outputs.map(({ current }) => Math.abs(current)));
    return { load: (most / this.model.rating) ** 2, limit: 1.3, time: 0.5 };
  }

  override read() {
    const { voltage } = this.main;
    const watts = ({ current }: Branch) => Math.max(0, voltage * current);
    const board: BoardFlows = {
      sources: this.inputs.map(watts),
      loads: this.outputs.map(watts),
      on: this.on ?? RESERVES.map(() => true),
      waiting: this.waiting,
      stored: this.stored,
    };
    return { voltage, current: 0, board };
  }
}
