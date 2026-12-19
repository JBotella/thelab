import { Branch, type Nodes } from '@/systems/network/Network';

/** Pa por m³/s que frenan siempre algo: sin ellos, un caudal nulo no tendría solución. */
const MIN_RESISTANCE = 1000;
/** Caudal y presión por debajo de los que no hay diferencia, en m³/s y Pa. */
const STILL = 1e-8;
const EVEN = 0.01;

export interface PassageState {
  /** Pa que hacen falta entre sus extremos para que empiece a pasar; negativos si empuja. */
  readonly offset?: number;
  /** Pa por cada m³/s. */
  readonly linear?: number;
  /** Pa por cada (m³/s)². */
  readonly quadratic?: number;
  /** Solo del primer extremo al segundo. */
  readonly oneWay?: boolean;
  readonly open?: boolean;
}

/**
 * Paso para el agua. La presión que pierde crece con el cuadrado del caudal, así que se busca por
 * aproximaciones: en cada una se sustituye por la recta que mejor se le ajusta (Newton).
 */
export class Passage {
  readonly branch: Branch;
  /** m³/s del primer extremo al segundo. */
  flow = 0;
  private blocked = false;
  private state: Required<PassageState> = {
    offset: 0,
    linear: 0,
    quadratic: 0,
    oneWay: false,
    open: true,
  };

  constructor(nodes: Nodes) {
    this.branch = new Branch(nodes);
  }

  /** Uno igual, para hacer pruebas sin tocar este. */
  clone(): Passage {
    const copy = new Passage(this.branch.nodes);
    copy.flow = this.flow;
    copy.blocked = this.blocked;
    copy.state = this.state;
    copy.linearize();
    return copy;
  }

  set({ offset = 0, linear = 0, quadratic = 0, oneWay = false, open = true }: PassageState): void {
    this.state = { offset, linear: linear + MIN_RESISTANCE, quadratic, oneWay, open };
    if (!open) this.flow = 0;
    if (!oneWay) this.blocked = false;
    this.linearize();
  }

  /** Tras cada solución: `true` si todavía no se ha llegado al equilibrio. */
  settle(): boolean {
    const { open, oneWay, offset } = this.state;
    if (!open) return false;
    const { voltage, current } = this.branch;
    if (this.blocked) {
      if (voltage <= offset + EVEN) return false;
      this.blocked = false;
    } else if (oneWay && current < -STILL) {
      this.blocked = true;
      this.flow = 0;
    } else {
      const change = Math.abs(current - this.flow);
      this.flow = current;
      if (change <= STILL + 1e-4 * Math.abs(current)) return false;
    }
    this.linearize();
    return true;
  }

  private linearize(): void {
    const { offset, linear, quadratic, open } = this.state;
    if (!open || this.blocked) return this.branch.set(0);
    const { flow } = this;
    const slope = linear + 2 * quadratic * Math.abs(flow);
    const drop = offset + linear * flow + quadratic * flow * Math.abs(flow);
    this.branch.set(1 / slope, drop / slope - flow);
  }
}
