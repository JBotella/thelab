import { clamp, lerp, type Vec3 } from '@/core/math';
import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { isBend, LAP, MAGLEV, trackAt, watchesMaglev } from '@/game/level/levitation';
import {
  action,
  choice,
  digits,
  nextIn,
  range,
  toggle,
  unit,
  type Rig,
  type RigReading,
  type RigSetting,
} from './Rig';

/** Con lo que se enfría: a cuántos K lo deja. */
const COOLANTS = [
  { name: 'Nitrógeno líquido', kelvin: 77 },
  { name: 'Hielo seco', kelvin: 195 },
  { name: 'Hidrógeno líquido', kelvin: 20 },
  { name: 'Helio líquido', kelvin: 4.2 },
] as const;
/** De qué es la pastilla, y K por debajo de los que es superconductora. */
const CERAMICS = [
  { name: 'YBCO', critical: 92 },
  { name: 'BSCCO', critical: 110 },
  { name: 'Diboruro de magnesio', critical: 39 },
  { name: 'Niobio', critical: 9.2 },
] as const;
/** K de la sala. */
const ROOM = 293;
/** Lo que agarra a esa parte de su temperatura crítica; 1, la de YBCO en nitrógeno. */
const gripAt = (share: number) => (1 - share ** 2) / (1 - (77 / 92) ** 2);
/** s que dura el nitrógeno que empapa la pastilla, y K que se calienta después cada segundo. */
const SOAKS = 30;
const WARMS = 0.42;
/** kg de la pastilla con su caja. */
const PUCK = 0.25;
/** m a los que se puede enfriar, sobre unos tacos que luego se quitan. */
const GAPS = [0.01, 0.018, 0.028] as const;
const LOADS = [0, 0.5, 1, 2] as const;
/** N que aguanta clavada a 1 cm, y m más lejos a los que aguanta un tercio. */
const HOLDS = 34;
const FADES = 0.011;
/** m que se mueve de su sitio antes de soltarse. */
const GIVES = 0.004;
/** m/s de cada empujón, y s que tarda en perder dos tercios: solo la frena el aire. */
const SHOVE = 0.9;
const COASTS = 70;

type State = 'on-track' | 'floating' | 'fallen';

/** Una pastilla superconductora: enfriada sobre la pista, se queda clavada a esa distancia. */
export class Maglev implements Rig {
  temperature: number = ROOM;
  coolant: (typeof COOLANTS)[number] = COOLANTS[0];
  ceramic: (typeof CERAMICS)[number] = CERAMICS[0];
  /** m a los que se enfría, kg encima, y m/s de cada empujón. */
  gap: number = GAPS[0];
  load = 0;
  private shove = SHOVE;
  isFlipped = false;
  state: State = 'on-track';
  /** m recorridos, y m/s. */
  along = 0;
  speed = 0;
  /** m de los imanes a la pastilla. */
  height = 0;
  private wet = 0;
  /** Lo que recuerda: la distancia a la que se enfrió. */
  private pinned: number | null = null;
  private before = { along: 0, height: 0 };
  /** Donde ha caído, si se ha salido. */
  private off: { x: number; y: number; z: number; vx: number; vy: number; vz: number } | null =
    null;
  private started = 0;
  private reason: string | null = null;
  /** Sube con cada chorro de nitrógeno. */
  pours = 0;

  constructor(private readonly physics: PhysicsWorld) {}

  private get gravity(): number {
    return Math.hypot(...this.physics.gravity);
  }
  private get mass(): number {
    return PUCK + this.load;
  }
  /** Vueltas desde que se enfrió. */
  get laps(): number {
    return (this.along - this.started) / LAP;
  }
  get isCold(): boolean {
    return this.temperature < this.ceramic.critical;
  }
  /** N que la sujetan, como mucho, ahora. */
  get holds(): number {
    if (!this.isCold || this.pinned === null) return 0;
    const cold = gripAt(this.temperature / this.ceramic.critical);
    return HOLDS * Math.exp(-(this.pinned - GAPS[0]) / FADES) * cold;
  }

  step(dt: number): void {
    this.before = { along: this.along, height: this.height };
    if (this.wet > 0) this.wet -= dt;
    else if (this.temperature < ROOM)
      this.temperature = Math.min(ROOM, this.temperature + WARMS * (this.isCold ? 1 : 8) * dt);
    if (this.off) {
      this.tumble(dt);
      return;
    }
    if (this.state !== 'floating') return;
    const { holds } = this;
    const weight = this.mass * this.gravity;
    if (holds <= weight) {
      this.drop(
        this.isCold ? 'Pesa más de lo que aguanta.' : 'Se ha calentado: ya no es superconductora.',
      );
      return;
    }
    // Clavada como con un muelle: el peso la mueve un poco, hacia abajo siempre.
    const sag = (weight / holds) * GIVES * (this.isFlipped ? 1 : -1);
    this.height += (this.pinned! + sag - this.height) * (1 - Math.exp(-dt * 12));
    this.speed *= Math.exp(-dt / COASTS);
    this.along += this.speed * dt;
    // En las curvas hay que tirar de ella hacia dentro, con lo que le sobra de sostener el peso.
    const turning = (this.mass * this.speed ** 2) / MAGLEV.radius;
    if (isBend(this.along) && turning > Math.sqrt(holds ** 2 - weight ** 2)) {
      const { x, z, heading } = trackAt(this.along);
      this.off = {
        ...{ x, z, y: this.worldHeight(this.height) },
        ...{ vx: Math.cos(heading) * this.speed, vy: 0.3, vz: -Math.sin(heading) * this.speed },
      };
      this.state = 'fallen';
      this.reason = `Se ha salido en la curva, a ${digits(this.speed, 1)} m/s.`;
      this.speed = 0;
    }
  }

  /** Altura de la pastilla a esa distancia de los imanes, encima o debajo. */
  private worldHeight(height: number): number {
    return this.isFlipped ? MAGLEV.y - MAGLEV.thick - height : MAGLEV.y + height;
  }

  private drop(reason: string): void {
    this.reason = reason;
    this.pinned = null;
    if (!this.isFlipped) {
      this.state = 'on-track';
      this.height = 0;
      this.speed = 0;
      return;
    }
    const { x, z, heading } = trackAt(this.along);
    this.off = {
      ...{ x, z, y: this.worldHeight(this.height) },
      ...{ vx: Math.cos(heading) * this.speed, vy: 0, vz: -Math.sin(heading) * this.speed },
    };
    this.state = 'fallen';
    this.speed = 0;
  }

  /** Fuera de la pista, cae y se para en el suelo. */
  private tumble(dt: number): void {
    const off = this.off!;
    if (off.y <= 0.03 && Math.hypot(off.vx, off.vz) < 0.02) return;
    off.vy -= this.gravity * dt;
    off.x = clamp(off.x + off.vx * dt, 8.5, 16.8);
    off.z = clamp(off.z + off.vz * dt, -52.8, -43.4);
    off.y += off.vy * dt;
    if (off.y > 0.03) return;
    off.y = 0.03;
    off.vy = Math.abs(off.vy) > 0.8 ? -off.vy * 0.25 : 0;
    const drag = Math.exp(-dt * 5);
    off.vx *= drag;
    off.vz *= drag;
  }

  /** Dónde se dibuja el centro de su cara de los imanes, y hacia dónde mira. */
  poseAt(alpha: number): { readonly at: Vec3; readonly heading: number } {
    if (this.off) return { at: [this.off.x, this.off.y, this.off.z], heading: 0 };
    const { x, z, heading } = trackAt(lerp(this.before.along, this.along, alpha));
    const height = lerp(this.before.height, this.height, alpha);
    return { at: [x, this.worldHeight(height), z], heading };
  }

  act(command: string): string | null {
    switch (command) {
      case 'cool': {
        this.pours++;
        this.wet = SOAKS;
        const keeps = this.state === 'floating';
        this.temperature = this.coolant.kelvin;
        if (!this.isCold) {
          this.rest();
          const { name, kelvin } = this.coolant;
          return `${name}: la deja a ${digits(kelvin - 273.15)} °C, y el ${this.ceramic.name} necesita bajar de ${digits(this.ceramic.critical - 273.15)}. No levita.`;
        }
        if (keeps) return 'Más frío: sigue clavada donde estaba.';
        this.off = null;
        this.reason = null;
        this.state = 'floating';
        this.pinned = this.gap;
        this.height = this.gap;
        this.before = { along: this.along, height: this.gap };
        this.started = this.along;
        return `Enfriada a ${digits(this.gap * 1000)} mm de los imanes: se queda clavada ahí.`;
      }
      case 'push':
        if (this.state !== 'floating')
          return 'Enfríala primero: ahora solo es una pieza de cerámica.';
        this.speed += this.shove;
        return null;
      case 'gap':
        this.gap = nextIn(GAPS, this.gap);
        this.rest();
        return `Se enfriará a ${digits(this.gap * 1000)} mm de los imanes.`;
      case 'load':
        this.load = nextIn(LOADS, this.load);
        return this.load === 0 ? 'Sin peso.' : `Con ${digits(this.load, 1)} kg encima.`;
      default:
        this.isFlipped = !this.isFlipped;
        this.rest();
        return this.isFlipped
          ? 'Por debajo de la pista: enfríala para que cuelgue.'
          : 'Por encima de la pista.';
    }
  }

  /** Otra vez en la pista, sin enfriar. */
  private rest(): void {
    this.off = null;
    this.pinned = this.reason = null;
    this.state = 'on-track';
    this.speed = 0;
    this.height = 0.002;
    this.temperature = Math.max(this.temperature, this.ceramic.critical + 1);
    this.wet = 0;
  }

  settings(): readonly RigSetting[] {
    const then = (change: () => void) => {
      change();
      this.rest();
      this.temperature = ROOM;
    };
    return [
      action('Enfriar', 'cool'),
      action('Empujar', 'push'),
      choice('Pastilla de', CERAMICS, this.ceramic.name, (one) => then(() => (this.ceramic = one))),
      choice(
        'Enfriar con',
        COOLANTS,
        this.coolant.name,
        (one) => then(() => (this.coolant = one)),
        'Cada pastilla solo es superconductora por debajo de su temperatura.',
      ),
      range('Separada de los imanes', this.gap, [0.005, 0.04, 0.001], unit('mm', 0, 1000), (gap) =>
        then(() => (this.gap = gap)),
      ),
      range('Peso encima', this.load, [0, 12, 0.1], unit('kg', 1), (load) => (this.load = load)),
      range('Cada empujón', this.shove, [0.1, 3, 0.1], unit('m/s', 1), (by) => (this.shove = by)),
      toggle('Por debajo de la pista', this.isFlipped, (on) => then(() => (this.isFlipped = on))),
    ];
  }

  reset(): void {
    this.rest();
    this.along = this.started = 0;
    this.temperature = ROOM;
  }

  watches(eye: Vec3): boolean {
    return watchesMaglev(eye);
  }

  read(): RigReading {
    const isFloating = this.state === 'floating';
    return {
      title: isFloating ? 'Flota' : this.state === 'fallen' ? 'Se ha caído' : 'Sin levitar',
      rows: [
        ['Temperatura', `${digits(this.temperature - 273.15)} °C`],
        [
          'Superconductora',
          this.isCold ? 'sí' : `no: bajar de ${digits(this.ceramic.critical - 273.15)} °C`,
        ],
        ...(isFloating
          ? ([
              ['Separada de los imanes', `${digits(this.height * 1000, 1)} mm`],
              ['Aguanta', `${digits(this.holds / 9.81, 1)} kg, y lleva ${digits(this.mass, 2)}`],
              ['Velocidad', `${digits(this.speed, 2)} m/s`],
              ['Vueltas', digits(this.laps, 1)],
            ] as const)
          : [['Se enfriará a', `${digits(this.gap * 1000)} mm`] as const]),
      ],
      ...(this.reason && { verdict: this.reason }),
      note: 'No la sostiene un empujón: el campo del imán se le queda clavado dentro, y no se deja acercar ni alejar. Por eso también cuelga boca abajo.',
    };
  }
}
