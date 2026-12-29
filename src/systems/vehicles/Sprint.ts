/** Trozo recto cronometrado, en m a lo largo de la carretera. */
export interface Course {
  readonly start: number;
  /** m desde la salida. */
  readonly split: number;
  readonly length: number;
  /** m a cada lado del centro que aún cuentan. */
  readonly halfWidth: number;
}

/** Paso por una línea. */
export interface Passing {
  /** s desde la salida. */
  readonly time: number;
  /** m/s */
  readonly speed: number;
}

export interface SprintReading {
  /** `ready`: aún no ha cruzado la salida. */
  readonly state: 'ready' | 'running' | 'done';
  /** s; al acabar, los de la meta. */
  readonly time: number;
  /** m desde la salida; negativos, los que faltan para llegar a ella. */
  readonly distance: number;
  /** m/s, lo más que ha corrido. */
  readonly top: number;
  /** Ha salido desde parado, y no lanzado. */
  readonly standing: boolean;
  /** s en llegar a 100 km/h; null si aún no, o si salió lanzado. */
  readonly hundred: number | null;
  readonly split: Passing | null;
  readonly finish: Passing | null;
}

/** m/s por debajo de los que está parado, y m antes de la salida en los que cuenta. */
const RESTED = 0.5;
const GRID = 15;
const HUNDRED = 100 / 3.6;
/** m en un paso que solo se recorren si alguien lo ha movido de sitio. */
const JUMP = 200;

const READY = {
  state: 'ready',
  time: 0,
  top: 0,
  standing: false,
  hundred: null,
  split: null,
  finish: null,
} as const;

/** Cronómetro de una recta: arranca y se para solo, al cruzar las líneas. */
export class Sprint {
  private run: Omit<SprintReading, 'distance'> = READY;
  private along: number | null = null;
  private speed = 0;
  private isRested = false;

  constructor(private readonly course: Course) {}

  get reading(): SprintReading | null {
    return this.along === null ? null : { ...this.run, distance: this.along };
  }

  reset(): void {
    this.run = READY;
    this.along = null;
    this.isRested = false;
  }

  /** `z`, a lo largo; `aside`, lo que se aparta del centro; `speed`, en m/s. */
  step(dt: number, z: number, aside: number, speed: number): void {
    const { start, split, length, halfWidth } = this.course;
    const to = z - start;
    const before = this.speed;
    if (this.along !== null && Math.abs(to - this.along) > JUMP) this.reset();
    const from = this.along;
    this.along = to;
    this.speed = speed;
    // Detrás de la salida se vuelve a empezar.
    if (to < 0) this.run = READY;
    if (from === null) return;
    if (this.run.state === 'ready') {
      if (to < 0) {
        if (speed < RESTED) this.isRested = to > -GRID;
        else if (to < -GRID) this.isRested = false;
      }
      if (from >= 0 || to < 0 || Math.abs(aside) > halfWidth) return;
      // La parte del paso que ya va después de la línea.
      const time = dt * (to / (to - from));
      this.run = { ...READY, state: 'running', time, top: speed, standing: this.isRested };
      return;
    }
    if (this.run.state === 'done') return;
    // Se ha salido: esta no vale.
    if (Math.abs(aside) > halfWidth) {
      this.run = READY;
      return;
    }
    const { run } = this;
    const passing = (line: number): Passing | null => {
      if (from >= line || to < line) return null;
      const share = (line - from) / (to - from);
      return { time: run.time + dt * share, speed: before + (speed - before) * share };
    };
    const reached = run.standing && run.hundred === null && speed >= HUNDRED;
    const share = speed > before ? Math.max(0, (HUNDRED - before) / (speed - before)) : 1;
    const finish = passing(length);
    this.run = {
      ...run,
      state: finish ? 'done' : 'running',
      time: finish ? finish.time : run.time + dt,
      top: Math.max(run.top, finish ? finish.speed : speed),
      hundred: reached ? run.time + dt * Math.min(1, share) : run.hundred,
      split: run.split ?? passing(split),
      finish,
    };
  }
}
