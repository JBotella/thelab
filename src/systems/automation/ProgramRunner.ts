import { INPUTS, OUTPUTS, type Program, type Rule, type Signal } from '@/entities/program';

interface OutputState {
  on: boolean;
  /** Se cumplía en el paso anterior. */
  met: boolean;
  /** Segundos que lleva cumpliéndose, o sin cumplirse. */
  time: number;
}

const fresh = (): OutputState => ({ on: false, met: false, time: 0 });

/** Ejecuta el programa de un microcontrolador, paso a paso. */
export class ProgramRunner {
  private states = OUTPUTS.map(fresh);

  get outputs(): boolean[] {
    return this.states.map(({ on }) => on);
  }

  /** Como al quitarle la corriente. */
  reset(): void {
    this.states = OUTPUTS.map(fresh);
  }

  step(program: Program, inputs: readonly boolean[], dt: number): void {
    // Todas las reglas ven las salidas del paso anterior: su orden no importa.
    const signals = new Map<Signal, boolean>([
      ...INPUTS.map((signal, i) => [signal, inputs[i] ?? false] as const),
      ...OUTPUTS.map((signal, i) => [signal, this.states[i]!.on] as const),
    ]);
    this.states = this.states.map((state, i) => {
      const rule = program[i];
      if (!rule) return fresh();
      const met = isMet(rule, signals);
      const time = met === state.met ? state.time + dt : 0;
      return { on: decide(rule, { on: state.on, met, time }, met && !state.met), met, time };
    });
  }
}

function isMet({ conditions, match }: Rule, signals: ReadonlyMap<Signal, boolean>): boolean {
  if (conditions.length === 0) return true;
  const holds = ({ signal, on }: (typeof conditions)[number]) => signals.get(signal) === on;
  return match === 'all' ? conditions.every(holds) : conditions.some(holds);
}

function decide({ mode, seconds }: Rule, { on, met, time }: OutputState, begins: boolean): boolean {
  switch (mode) {
    case 'off':
      return false;
    case 'follow':
      return met;
    case 'blink':
      return met && Math.floor(time / seconds) % 2 === 0;
    case 'toggle':
      return begins ? !on : on;
    case 'delay':
      return met && time >= seconds;
    case 'hold':
      return met || (on && time < seconds);
  }
}
