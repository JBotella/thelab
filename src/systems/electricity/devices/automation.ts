import { DEFAULT_PROGRAM, INPUTS, OUTPUTS, type Program } from '@/entities/program';
import { ProgramRunner } from '@/systems/automation/ProgramRunner';
import { Branch, type Nodes } from '@/systems/network/Network';
import { CONTACT, Device, type Strain } from './Device';

/** Contacto que abre y cierra lo que detecta un sensor. */
export class SensorContact extends Device {
  readonly branches: readonly [Branch];
  detecting = false;

  constructor([port]: readonly Nodes[]) {
    super();
    this.branches = [new Branch(port!)];
  }

  protected update(): void {
    this.main.set(this.detecting ? 1 / CONTACT : 0);
  }

  override read() {
    return { ...super.read(), signals: [this.detecting] };
  }
}

/** Voltios con los que arranca, y los que cuentan como una entrada encendida. */
const WAKES = 4;
const INPUT_ON = 2;
/** Ω de consumo propio, de cada entrada a tierra y de cada salida encendida. */
const OWN_LOAD = 1000;
const INPUT_LOAD = 10_000;
const OUTPUT_RESISTANCE = 0.005;
const MAX_VOLTAGE = 30;
const MAX_OUTPUT = 30;

export class Controller extends Device {
  readonly branches: readonly Branch[];
  program: Program = DEFAULT_PROGRAM;
  private readonly inputs: readonly Branch[];
  private readonly outputs: readonly Branch[];
  private readonly runner = new ProgramRunner();

  constructor([supply, ...pins]: readonly Nodes[]) {
    super();
    const branches = pins.map((port) => new Branch(port));
    this.inputs = branches.slice(0, INPUTS.length);
    this.outputs = branches.slice(INPUTS.length);
    this.branches = [new Branch(supply!), ...branches];
  }

  private get inputLevels(): boolean[] {
    return this.inputs.map(({ voltage }) => voltage > INPUT_ON);
  }

  protected update(): void {
    this.main.set(1 / OWN_LOAD);
    for (const input of this.inputs) input.set(1 / INPUT_LOAD);
    const { outputs } = this.runner;
    this.outputs.forEach((branch, i) => branch.set(outputs[i] ? 1 / OUTPUT_RESISTANCE : 0));
  }

  protected override advance(dt: number): void {
    if (this.main.voltage < WAKES) this.runner.reset();
    else this.runner.step(this.program, this.inputLevels, dt);
  }

  protected override strain(): Strain {
    const load = Math.max(
      Math.abs(this.main.voltage) / MAX_VOLTAGE,
      ...this.outputs.map(({ current }) => Math.abs(current) / MAX_OUTPUT),
    );
    return { load, limit: 1.2, time: 1.5 };
  }

  override read() {
    // Lo que consume incluye lo que entrega por las salidas.
    const current = this.outputs.reduce((sum, b) => sum + b.current, this.main.current);
    const on = this.fatigue.broken ? OUTPUTS.map(() => false) : this.runner.outputs;
    const signals = [...this.inputLevels, ...on];
    return { voltage: this.main.voltage, current, signals };
  }
}
