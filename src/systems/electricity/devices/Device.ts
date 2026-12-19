import type { ElectricalModel } from '@/entities/types';

/** Ω de un contacto cerrado. */
export const CONTACT = 1e-3;

export type Model<K extends ElectricalModel['kind']> = Extract<ElectricalModel, { kind: K }>;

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
  /** Encendidas o apagadas: un sensor, lo que detecta; un microcontrolador, sus `SIGNALS`. */
  readonly signals?: readonly boolean[];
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
export interface Strain {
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
