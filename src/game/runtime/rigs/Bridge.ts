import type { Vec3 } from '@/core/math';
import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { BRIDGE, watchesBridge } from '@/game/level/bridge';
import {
  barsOf,
  BRIDGE_MASS,
  BRIDGE_STUFFS,
  BRIDGES,
  loadsOf,
  PANELS,
  weightOf,
  type BridgeStuff,
} from '@/systems/structures/bridges';
import {
  solveFrame,
  strainOn,
  type Bar,
  type Failure,
  type Solution,
} from '@/systems/structures/frame';
import {
  action,
  after,
  choice,
  digits,
  range,
  toggle,
  unit,
  type Rig,
  type RigReading,
  type RigSetting,
} from './Rig';

const TONNE = 1000;
/** kg/s con los que empieza a cargarse, y parte de lo que ya lleva que se añade cada segundo. */
const RATE = { from: 900, grows: 0.12 } as const;
/** Lo que baja el tablero, dibujado más grande: a tamaño real no se vería. */
export const EXAGGERATES = 6;
/** Barras rotas a partir de las cuales ya no hay puente. */
const RUINED = 3;
/** Repasos por paso de las barras que no se estiran, al caer. */
const PASSES = 14;
const FAILS: Readonly<Record<Failure, string>> = {
  tension: 'se ha partido al tirar de ella',
  compression: 'se ha aplastado',
  bending: 'se ha doblado',
  buckling: 'se ha pandeado: era demasiado larga y fina para empujarla',
};

interface Point {
  x: number;
  y: number;
  px: number;
  py: number;
}
interface Link {
  readonly a: number;
  readonly b: number;
  readonly long: number;
}

/** Un puente de prueba: se carga hasta que cede una barra, y se ve cuál. */
export class Bridge implements Rig {
  design = BRIDGES[0]!;
  stuff: BridgeStuff = BRIDGE_STUFFS[0]!;
  /** kg de material. */
  mass = BRIDGE_MASS;
  isSpread = false;
  isLoading = false;
  /** kg que lleva encima. */
  load = 0;
  /** Lo que ha aguantado antes de ceder, y qué ha fallado. */
  broken: { readonly load: number; readonly bar: string; readonly by: Failure } | null = null;
  /** Barras rotas. */
  readonly gone = new Set<number>();
  bars: readonly Bar[] = [];
  /** De cada barra, la parte de lo que aguanta que usa: negativa si la empujan. */
  strains: number[] = [];
  /** Sube con cada puente nuevo. */
  built = 0;
  private own: Solution | null = null;
  private unit: Solution | null = null;
  private worst = { index: 0, used: 0, by: 'bending' as Failure };
  private points: Point[] | null = null;
  private links: Link[] = [];
  private samples: (readonly [number, number])[] = [];
  /** Lo que aguantó cada uno de los probados, para compararlos. */
  private readonly records = new Map<string, number>();

  constructor(private readonly physics: PhysicsWorld) {
    this.renew();
  }

  private get gravity(): number {
    return Math.hypot(...this.physics.gravity);
  }
  get hasFallen(): boolean {
    return this.points !== null;
  }
  private get key(): string {
    return `${this.design.name} de ${this.stuff.name}, ${digits(this.mass)} kg, ${this.isSpread ? 'carga repartida' : 'carga en el centro'}`;
  }

  private renew(): void {
    this.bars = barsOf(this.design, this.stuff, this.mass);
    this.gone.clear();
    this.load = 0;
    this.isLoading = false;
    this.broken = null;
    this.points = null;
    this.samples = [[0, 0]];
    this.built++;
    this.solve();
    this.measure();
  }

  /** Lo que hace cada kg de carga, y lo que hace su propio peso. false si no se sostiene. */
  private solve(): boolean {
    const { joints } = this.design;
    const left = this.bars.filter((_, i) => !this.gone.has(i));
    const back = (found: Solution): Solution => {
      let k = 0;
      const none = { axial: 0, bending: 0 };
      return {
        ...found,
        forces: this.bars.map((_, i) => (this.gone.has(i) ? none : found.forces[k++]!)),
      };
    };
    const weight = weightOf(joints, this.bars, this.stuff, this.gravity);
    const own = solveFrame(joints, left, this.stuff, weight);
    const unit = solveFrame(
      joints,
      left,
      this.stuff,
      loadsOf(joints, this.isSpread).map((n) => n * this.gravity),
    );
    if (!own || !unit) return false;
    this.own = back(own);
    this.unit = back(unit);
    return true;
  }

  /** Cuánto usa cada barra de lo que aguanta. */
  private measure(): void {
    const { joints } = this.design;
    this.worst = { index: 0, used: 0, by: 'bending' };
    this.strains = this.bars.map((bar, index) => {
      if (this.gone.has(index)) return 0;
      const [a, b] = [this.own!.forces[index]!, this.unit!.forces[index]!];
      const force = {
        axial: a.axial + b.axial * this.load,
        bending: a.bending + b.bending * this.load,
      };
      const { used, by } = strainOn(joints, bar, force, this.stuff);
      if (used > this.worst.used) this.worst = { index, used, by };
      return force.axial < 0 ? -used : used;
    });
  }

  /** m que ha bajado el centro del tablero. */
  get sag(): number {
    const middle = PANELS / 2;
    return -(this.own!.moves[middle]![1] + this.unit!.moves[middle]![1] * this.load);
  }

  /** Dónde se dibuja un nudo. */
  jointAt(index: number): readonly [number, number] {
    const point = this.points?.[index];
    if (point) return [BRIDGE.x + point.x, BRIDGE.y + point.y];
    const { x, y } = this.design.joints[index]!;
    const [a, b] = [this.own!.moves[index]!, this.unit!.moves[index]!];
    const move = (axis: 0 | 1) => (a[axis] + b[axis] * this.load) * EXAGGERATES;
    return [BRIDGE.x + x + move(0), BRIDGE.y + y + move(1)];
  }

  /** kg que cuelgan de cada nudo del tablero. */
  loadAt(index: number): number {
    return (loadsOf(this.design.joints, this.isSpread)[index] ?? 0) * this.load;
  }
  /** m de una pesa de acero: larga, ancha y alta. */
  weightSize(index: number): Vec3 {
    const wide = this.isSpread ? 0.9 : 1.7;
    const deep = this.isSpread ? 1.3 : 1.6;
    return [wide, this.loadAt(index) / (7850 * wide * deep), deep];
  }

  step(dt: number): void {
    if (this.points) {
      this.fall(dt);
      return;
    }
    if (!this.isLoading) return;
    this.load += (RATE.from + this.load * RATE.grows) * dt;
    this.measure();
    if (this.load - this.samples.at(-1)![1] * TONNE > this.load * 0.01)
      this.samples.push([this.sag * 1000, this.load / TONNE]);
    if (this.worst.used >= 1) this.fail();
  }

  /** Cede una barra. Si las demás no aguantan lo que llevaba, van detrás. */
  private fail(): void {
    const { joints } = this.design;
    const [first] = [this.bars[this.worst.index]!];
    this.broken = { load: this.load, bar: first.name, by: this.worst.by };
    this.records.set(this.key, Math.max(this.load, this.records.get(this.key) ?? 0));
    this.isLoading = false;
    const moved = joints.map((_, i) => this.jointAt(i));
    while (this.worst.used >= 1) {
      this.gone.add(this.worst.index);
      if (this.gone.size >= RUINED || !this.solve()) break;
      this.measure();
    }
    // Con una barra menos aún se sostiene: se queda torcido, pero en pie.
    if (this.worst.used < 1) return;
    this.points = moved.map(([x, y]) => {
      const [px, py] = [x - BRIDGE.x, y - BRIDGE.y];
      return { x: px, y: py, px, py };
    });
    const long = (a: number, b: number) =>
      Math.hypot(joints[a]!.x - joints[b]!.x, joints[a]!.y - joints[b]!.y);
    const kept = this.bars.filter((_, i) => !this.gone.has(i));
    this.links = kept.map(({ a, b }) => ({ a, b, long: long(a, b) }));
    // Las barras seguidas no se pliegan en sus nudos, salvo por donde se ha roto.
    for (const one of kept)
      for (const other of kept)
        if (one.b === other.a && one.name === other.name)
          this.links.push({ a: one.a, b: other.b, long: long(one.a, other.b) });
  }

  /** Cae: los nudos pesan, y las barras enteras no se estiran. */
  private fall(dt: number): void {
    const points = this.points!;
    const { joints } = this.design;
    for (const point of points) {
      const [vx, vy] = [(point.x - point.px) * 0.995, (point.y - point.py) * 0.995];
      point.px = point.x;
      point.py = point.y;
      point.x += vx;
      point.y += vy - this.gravity * dt * dt;
    }
    for (let pass = 0; pass < PASSES; pass++) {
      for (const { a, b, long } of this.links) {
        const [one, other] = [points[a]!, points[b]!];
        const [dx, dy] = [other.x - one.x, other.y - one.y];
        const now = Math.hypot(dx, dy) || 1e-6;
        const by = ((now - long) / now) * 0.5;
        one.x += dx * by;
        one.y += dy * by;
        other.x -= dx * by;
        other.y -= dy * by;
      }
      points.forEach((point, i) => {
        const fixed = joints[i]!.fixed;
        if (fixed) {
          // Los extremos se quedan en su estribo: al romperse, tiran de él hacia dentro.
          point.y = Math.max(point.y, 0);
          if (fixed[0]) point.x = joints[i]!.x;
          return;
        }
        const under = i <= PANELS ? this.weightSize(i)[1] + 0.15 : 0;
        const floor = -BRIDGE.y + 0.06 + under;
        if (point.y < floor) {
          point.y = floor;
          point.px = point.x;
        }
      });
    }
  }

  act(command: string): string | null {
    switch (command) {
      case 'load':
        if (this.broken) return 'Ya ha cedido: pon otro nuevo.';
        this.isLoading = !this.isLoading;
        return this.isLoading ? null : `Parado en ${digits(this.load / TONNE, 1)} t.`;
      case 'design':
        this.design = after(BRIDGES, this.design);
        this.renew();
        return `Puente: ${this.design.name.toLowerCase()}.`;
      case 'stuff':
        this.stuff = after(BRIDGE_STUFFS, this.stuff);
        this.renew();
        return `De ${this.stuff.name}: los mismos ${digits(this.mass)} kg.`;
      case 'spread':
        this.isSpread = !this.isSpread;
        this.renew();
        return this.isSpread ? 'La carga, repartida por el tablero.' : 'La carga, en el centro.';
      default:
        this.renew();
        return 'Puente nuevo.';
    }
  }

  settings(): readonly RigSetting[] {
    const then = (change: () => void) => {
      change();
      this.renew();
    };
    return [
      action(this.isLoading ? 'Parar' : 'Cargar', 'load'),
      action('Puente nuevo', 'renew'),
      choice('Forma', BRIDGES, this.design.name, (one) => then(() => (this.design = one))),
      choice('Material', BRIDGE_STUFFS, this.stuff.name, (one) => then(() => (this.stuff = one))),
      range(
        'Cuánto material',
        this.mass,
        [30, 1000, 10],
        unit('kg'),
        (mass) => then(() => (this.mass = mass)),
        'Se reparte entre todas las barras: con más, son más gruesas.',
      ),
      toggle('Carga repartida', this.isSpread, (on) => then(() => (this.isSpread = on))),
    ];
  }

  reset(): void {
    this.renew();
  }

  watches(eye: Vec3): boolean {
    return watchesBridge(eye);
  }

  read(): RigReading {
    const { broken, worst, load } = this;
    const best = [...this.records].sort((a, b) => b[1] - a[1]).slice(0, 3);
    return {
      title: `${this.design.name} de ${this.stuff.name}, ${digits(this.mass)} kg`,
      rows: [
        [this.isSpread ? 'Carga repartida' : 'Carga en el centro', `${digits(load / TONNE, 1)} t`],
        ...(this.broken
          ? []
          : ([
              ['Baja en el centro', `${digits(this.sag * 1000, 1)} mm`],
              ['La que más trabaja', `${digits(worst.used * 100)} %`],
            ] as const)),
        ...best.map(([name, held]) => [name, `${digits(held / TONNE, 1)} t`] as const),
      ],
      chart: {
        label: 'Carga según lo que baja el centro',
        x: 'mm',
        y: 't',
        lines: [this.samples],
      },
      ...(broken && {
        verdict: `Ha cedido con ${digits(broken.load / TONNE, 1)} t. ${broken.bar} ${FAILS[broken.by]}.`,
      }),
      note: broken
        ? 'Prueba otra forma con el mismo peso de material.'
        : `En rojo, lo que se estira; en azul, lo que se comprime. Lo que baja se ve ${EXAGGERATES} veces mayor.`,
    };
  }
}
