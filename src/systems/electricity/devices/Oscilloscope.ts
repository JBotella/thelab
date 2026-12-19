import { Branch, type Nodes } from '@/systems/network/Network';
import { Device } from './Device';

/** Ω entre los bornes de cada canal: mide sin alterar el circuito. */
const IMPEDANCE = 1e7;
/** Muestras que guarda: de sobra para su tiempo máximo en pantalla. */
const MEMORY = 600;

/** Guarda la tensión de cada canal en todos los pasos. */
export class Oscilloscope extends Device {
  readonly branches: readonly Branch[];
  private readonly memory: readonly number[][];
  private rate = 60;

  constructor(ports: readonly Nodes[]) {
    super();
    this.branches = ports.map((port) => new Branch(port));
    this.memory = ports.map(() => []);
  }

  protected update(): void {
    for (const branch of this.branches) branch.set(1 / IMPEDANCE);
  }

  protected override advance(dt: number): void {
    this.rate = 1 / dt;
    this.memory.forEach((samples, i) => {
      samples.push(this.branches[i]!.voltage);
      if (samples.length > MEMORY) samples.shift();
    });
  }

  override read() {
    const seconds = this.control;
    const capacity = Math.round(seconds * this.rate);
    const channels = this.memory.map((samples) => samples.slice(-capacity));
    return { ...super.read(), waves: { seconds, capacity, channels } };
  }
}
