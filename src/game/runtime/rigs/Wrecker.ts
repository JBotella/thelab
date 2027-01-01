import { clamp, distance, IDENTITY, lerp, type Transform, type Vec3 } from '@/core/math';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import type { BodyHandle, PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { watchesWrecker, WRECKER } from '@/game/level/wrecker';
import { getMaterial, type MaterialDefinition, type MaterialId } from '@/materials/catalog';
import {
  action,
  after,
  choice,
  digits,
  nextIn,
  range,
  unit,
  type Rig,
  type RigReading,
  type RigSetting,
} from './Rig';

/** De qué se hace el muro. `tough`: J que cuesta arrancar un bloque de los que le rodean. */
export interface WallKind {
  readonly name: string;
  readonly material: MaterialId;
  readonly density: number;
  readonly columns: number;
  readonly rows: number;
  /** m de grueso. */
  readonly thick: number;
  readonly tough: number;
  readonly color: string;
}
export const WALLS: readonly WallKind[] = [
  {
    ...{ name: 'Ladrillo', material: 'ceramic', density: 1800, color: '#b4553a' },
    ...{ columns: 6, rows: 9, thick: 0.24, tough: 150 },
  },
  {
    ...{ name: 'Hormigón armado', material: 'concrete', density: 2400, color: '#a9a7a0' },
    ...{ columns: 4, rows: 5, thick: 0.24, tough: 13000 },
  },
  {
    ...{ name: 'Tablones de madera', material: 'wood', density: 600, color: '#c99a66' },
    ...{ columns: 1, rows: 9, thick: 0.05, tough: 900 },
  },
  {
    ...{ name: 'Ladrillo sin cemento', material: 'ceramic', density: 1800, color: '#c4694a' },
    ...{ columns: 6, rows: 9, thick: 0.24, tough: 25 },
  },
  {
    ...{ name: 'Adobe', material: 'ceramic', density: 1600, color: '#b08a5a' },
    ...{ columns: 5, rows: 9, thick: 0.35, tough: 70 },
  },
  {
    ...{ name: 'Bloques de hormigón', material: 'concrete', density: 1200, color: '#bcbab2' },
    ...{ columns: 6, rows: 10, thick: 0.2, tough: 110 },
  },
  {
    ...{ name: 'Piedra', material: 'concrete', density: 2600, color: '#8b8a84' },
    ...{ columns: 5, rows: 7, thick: 0.5, tough: 500 },
  },
  {
    ...{ name: 'Hormigón sin armar', material: 'concrete', density: 2300, color: '#b3b1a9' },
    ...{ columns: 4, rows: 5, thick: 0.24, tough: 1200 },
  },
  {
    ...{ name: 'Hielo', material: 'ice', density: 917, color: '#c4e6f5' },
    ...{ columns: 5, rows: 7, thick: 0.3, tough: 60 },
  },
];
/** De qué puede ser la bola. Con uno ligero ha de ser más grande para pesar lo mismo. */
const STUFFS = ['steel', 'lead', 'gold', 'bronze', 'concrete', 'rubber', 'wood'].map(getMaterial);
/** m de radio de la mayor que cabe entre su sitio y el muro. */
const WIDEST = 0.49;
export const MASSES = [100, 500, 1000, 2000] as const;
export const HEIGHTS = [0.5, 1, 2, 3.5] as const;

/** Un bloque del muro: quieto hasta que se arranca. */
export interface Block {
  readonly home: Vec3;
  readonly size: Vec3;
  readonly row: number;
  readonly column: number;
  /** J que aún le faltan para soltarse. */
  left: number;
  fixed: BodyHandle | null;
  body: DynamicBody | null;
}

const { pivot: PIVOT, cable: CABLE, wall: WALL } = WRECKER;
/** Parte de la energía del golpe que llega a romper: el resto es rebote, ruido y calor. */
const SPENDS = 0.7;
/** m del golpe a los que arrancar un bloque cuesta el doble. */
const SPREAD = 0.9;
/** m hasta los que llega el golpe. */
const REACH = 1.3;
/** rad/s a los que el cabrestante sube la bola. */
const WINCH = 0.7;
/** J por kg que pierde, como poco, en un choque que se oye, y s entre uno y otro. */
const FELT = 0.03;
const APART = 0.1;
/** Cada bloque, un poco menor que su hueco: si no, al soltarse se empujarían. */
const SLACK = 0.985;

/** La bola de demolición y el muro que tiene delante. */
export class Wrecker implements Rig {
  mass = 1000;
  height = 2;
  stuff = STUFFS[0]!;
  private kind = WALLS[0]!;
  /** Veces lo que se agarran de normal los bloques. */
  private strength = 1;
  /** El muro, con las medidas que se le han puesto. */
  wall = WALLS[0]!;
  blocks: Block[] = [];
  /** Sube con cada muro nuevo. */
  built = 0;
  /** Veces que se ha soltado la bola y ha dado. */
  hits = 0;
  private hasHit = false;
  /** m/s del último golpe, y J que se ha quedado el muro en él. */
  last: { readonly speed: number; readonly spent: number; readonly energy: number } | null = null;
  /** Lo que se ha llevado el muro desde que se levantó, en J. */
  spent = 0;

  /** Choques de la bola, con lo que sea: el muro, un borde o un cascote. Y J que se ha dejado en el último. */
  knocks = 0;
  knock = 0;
  /** J por kg que llevaba en el paso anterior, y s que faltan para contar otro. */
  private kept: number | null = null;
  private quiet = 0;

  private ball: DynamicBody | null = null;
  /** Radianes del cable con la vertical mientras lo lleva el cabrestante. */
  private angle = 0;
  private before = 0;

  constructor(private readonly physics: PhysicsWorld) {
    this.angle = this.before = this.goal;
    this.raise();
  }

  /** m de radio: una bola de acero que pesa eso. */
  get radius(): number {
    return Math.cbrt((3 * this.mass) / (4 * Math.PI * this.stuff.physical.density));
  }
  /** Radianes hasta los que se sube. */
  private get goal(): number {
    return Math.acos(1 - this.height / CABLE);
  }
  get isSwinging(): boolean {
    return this.ball !== null;
  }
  get fallen(): number {
    return this.blocks.filter(({ body }) => body).length;
  }
  /** m/s² */
  private get gravity(): number {
    return Math.hypot(...this.physics.gravity);
  }

  private spot(angle: number): Vec3 {
    return [PIVOT[0] - Math.sin(angle) * CABLE, PIVOT[1] - Math.cos(angle) * CABLE, PIVOT[2]];
  }
  /** Centro de la bola, donde se dibuja. */
  ballAt(alpha: number): Vec3 {
    return this.ball?.poseAt(alpha).position ?? this.spot(lerp(this.before, this.angle, alpha));
  }
  poseOf({ home, body }: Block, alpha: number): Transform {
    return body?.poseAt(alpha) ?? { position: home, rotation: IDENTITY };
  }

  /** Levanta un muro nuevo. */
  private raise(): void {
    for (const { fixed, body } of this.blocks) {
      if (fixed !== null) this.physics.removeBody(fixed);
      if (body) this.physics.removeBody(body.handle);
    }
    const { columns, rows, thick, tough, material, density } = this.wall;
    const size: Vec3 = [thick, WALL.high / rows, WALL.wide / columns];
    const physical = { ...getMaterial(material).physical, density };
    this.blocks = [];
    for (let row = 0; row < rows; row++) {
      // Trabados: cada hilera, media pieza más allá. Las mitades de los extremos no se dibujan aparte.
      const shift = columns > 1 && row % 2 ? size[2] / 4 : columns > 1 ? -size[2] / 4 : 0;
      for (let column = 0; column < columns; column++) {
        const home: Vec3 = [
          WALL.x + thick / 2,
          size[1] * (row + 0.5) + 0.002,
          WALL.z + (column + 0.5 - columns / 2) * size[2] + shift,
        ];
        const fixed = this.physics.addStaticBody([this.partOf(home, size, physical)]);
        this.blocks.push({ home, size, row, column, left: tough, fixed, body: null });
      }
    }
    this.hits = this.spent = 0;
    this.last = null;
    this.built++;
  }

  private partOf(
    [x, y, z]: Vec3,
    [deep, high, wide]: Vec3,
    physical: MaterialDefinition['physical'],
  ) {
    const shape = {
      kind: 'box',
      width: deep * SLACK,
      height: high * SLACK,
      depth: wide * SLACK,
    } as const;
    return {
      transform: { position: [x, y, z] as Vec3, rotation: IDENTITY },
      shapes: [{ shape, position: [0, 0, 0] as Vec3, rotation: IDENTITY }],
      physical,
    };
  }

  private loosen(block: Block): void {
    if (block.fixed === null) return;
    this.physics.removeBody(block.fixed);
    block.fixed = null;
    const { material, density } = this.wall;
    const physical = { ...getMaterial(material).physical, density };
    block.body = this.physics.addDynamicBody([this.partOf(block.home, block.size, physical)]);
  }

  private release(): void {
    this.hasHit = false;
    this.kept = null;
    this.quiet = 0;
    const at = this.spot(this.angle);
    const shape = { kind: 'sphere', radius: this.radius } as const;
    this.ball = this.physics.addDynamicBody(
      [
        {
          transform: { position: at, rotation: IDENTITY },
          shapes: [{ shape, position: [0, 0, 0], rotation: IDENTITY }],
          physical: { ...this.stuff.physical, restitution: this.stuff.id === 'rubber' ? 0.6 : 0.1 },
        },
      ],
      true,
    );
    this.physics.addJoint({ kind: 'ball', a: this.ball.handle, b: null, anchor: PIVOT });
  }

  private catchBall(): void {
    if (!this.ball) return;
    const [x, y] = this.ball.center;
    this.angle = this.before = Math.atan2(PIVOT[0] - x, PIVOT[1] - y);
    this.physics.removeBody(this.ball.handle);
    this.ball = null;
  }

  step(dt: number): void {
    for (const { body } of this.blocks) body?.capture(dt);
    if (!this.ball) {
      this.before = this.angle;
      const way = this.goal - this.angle;
      this.angle += clamp(way, -WINCH * dt, WINCH * dt);
      return;
    }
    this.ball.capture(dt);
    this.listen(dt);
    const [x, y, z] = this.ball.center;
    const speed = this.ball.velocity[0];
    // Un paso antes de tocarlo: si no, el muro entero ya lo habría parado.
    const front = x + this.radius;
    if (speed < 0.3 || front > WALL.x + this.wall.thick || front + speed * dt * 1.5 < WALL.x)
      return;
    const near = this.blocks.filter(
      ({ fixed, home, size }) =>
        fixed !== null &&
        Math.abs(home[1] - y) < size[1] / 2 + this.radius * 0.8 &&
        Math.abs(home[2] - z) < size[2] / 2 + this.radius * 0.8,
    );
    if (near.length > 0) this.strike([WALL.x, y, z], speed);
  }

  /** Colgada y sin tocar nada, su energía no cambia: si de un paso a otro pierde, ha chocado. */
  private listen(dt: number): void {
    const { center, velocity } = this.ball!;
    const now = Math.hypot(...velocity) ** 2 / 2 + this.gravity * center[1];
    const lost = this.kept === null ? 0 : this.kept - now;
    this.kept = now;
    this.quiet -= dt;
    if (lost < FELT || this.quiet > 0) return;
    this.knocks++;
    this.knock = lost * this.mass;
    this.quiet = APART;
  }

  /** Reparte la energía del golpe entre los bloques, del más cercano al más lejano. */
  private strike(at: Vec3, speed: number): void {
    const ball = this.ball!;
    const energy = (this.mass * speed ** 2) / 2;
    let left = energy * SPENDS;
    const order = this.blocks
      .filter(({ fixed }) => fixed !== null)
      .map((block) => ({ block, away: this.awayFrom(block, at) }))
      .filter(({ away }) => away < REACH)
      .sort((a, b) => a.away - b.away);
    for (const { block, away } of order) {
      if (left <= 0) break;
      const share = 1 + (away / SPREAD) ** 2;
      const taken = Math.min(left, block.left * share);
      block.left -= taken / share;
      left -= taken;
      if (block.left <= 1e-6) this.loosen(block);
    }
    const spent = energy * SPENDS - Math.max(0, left);
    this.drop();
    this.spent += spent;
    // Si rebota y vuelve, es el mismo golpe.
    if (this.hasHit && this.last) this.last = { ...this.last, spent: this.last.spent + spent };
    else {
      this.hits++;
      this.last = { speed, spent, energy };
    }
    this.hasHit = true;
    // Lo que se ha llevado el muro, ya no lo lleva la bola.
    const slower = Math.sqrt(Math.max(0, 1 - spent / energy));
    const [vx, vy, vz] = ball.velocity;
    ball.addVelocity([vx * (slower - 1), vy * (slower - 1), vz * (slower - 1)], [0, 0, 0]);
  }

  /** m del golpe al bloque: a su parte más próxima, que un tablón es muy largo. */
  private awayFrom({ home, size }: Block, [, y, z]: Vec3): number {
    const gap = (at: number, center: number, whole: number) =>
      Math.max(0, Math.abs(at - center) - whole / 2);
    return distance([0, gap(y, home[1], size[1]), gap(z, home[2], size[2])], [0, 0, 0]);
  }

  /** Se sueltan los que se han quedado sin apoyo: necesitan debajo la mitad de su largo. */
  private drop(): void {
    for (const block of [...this.blocks].sort((a, b) => a.row - b.row)) {
      if (block.fixed === null || block.row === 0) continue;
      const held = this.blocks
        .filter(({ fixed, row }) => fixed !== null && row === block.row - 1)
        .reduce((sum, { home, size }) => {
          const over = (size[2] + block.size[2]) / 2 - Math.abs(home[2] - block.home[2]);
          return sum + Math.max(0, over);
        }, 0);
      if (held < block.size[2] * 0.49) this.loosen(block);
    }
  }

  act(command: string): string | null {
    switch (command) {
      case 'fire':
        if (this.ball) {
          this.catchBall();
          return 'El cabrestante sube la bola otra vez.';
        }
        if (Math.abs(this.angle - this.goal) > 0.01) return 'Espera: la bola aún está subiendo.';
        this.release();
        return null;
      case 'mass':
        this.catchBall();
        this.mass = Math.min(nextIn(MASSES, this.mass), this.heaviest);
        return `Bola de ${digits(this.mass)} kg.`;
      case 'height':
        this.catchBall();
        this.height = nextIn(HEIGHTS, this.height);
        return `Caerá desde ${digits(this.height, 1)} m.`;
      case 'wall':
        this.catchBall();
        this.build(after(WALLS, this.kind));
        return `Muro: ${this.wall.name.toLowerCase()}.`;
      default:
        this.catchBall();
        this.raise();
        return 'Muro nuevo.';
    }
  }

  /** kg de la bola más grande que cabe, de ese material. */
  private get heaviest(): number {
    return Math.floor((this.stuff.physical.density * 4 * Math.PI * WIDEST ** 3) / 30) * 10;
  }

  /** Otro muro: de ese tipo con sus medidas, o con las que se digan. */
  private build(
    kind: WallKind,
    size: Partial<Pick<WallKind, 'columns' | 'rows' | 'thick'>> = kind,
  ) {
    this.catchBall();
    const wall = { ...kind, ...size };
    // Arrancar un bloque cuesta según lo que mide la junta que lo rodea.
    const joint = ({ rows, columns, thick }: WallKind) =>
      (WALL.high / rows + WALL.wide / columns) * thick;
    this.kind = kind;
    this.wall = { ...wall, tough: (kind.tough * this.strength * joint(wall)) / joint(kind) };
    this.raise();
  }

  settings(): readonly RigSetting[] {
    const { kind, wall, heaviest } = this;
    const { columns, rows, thick } = wall;
    const now = { columns, rows, thick };
    return [
      action(this.ball ? 'Subir la bola' : 'Soltar la bola', 'fire'),
      action('Muro nuevo', 'renew'),
      range('Peso de la bola', this.mass, [20, heaviest, 10], unit('kg'), (mass) => {
        this.catchBall();
        this.mass = mass;
      }),
      range('Cae desde', this.height, [0.1, 3.5, 0.1], unit('m', 1), (height) => {
        this.catchBall();
        this.height = height;
      }),
      choice('Bola de', STUFFS, this.stuff.name, (stuff) => {
        this.catchBall();
        this.stuff = stuff;
        this.mass = Math.min(this.mass, this.heaviest);
      }),
      choice('Muro de', WALLS, kind.name, (next) => this.build(next)),
      range('Grosor del muro', thick, [0.03, 0.8, 0.01], unit('cm', 0, 100), (next) =>
        this.build(kind, { ...now, thick: next }),
      ),
      range('Hileras', rows, [3, 12, 1], digits, (next) =>
        this.build(kind, { ...now, rows: next }),
      ),
      range('Bloques en cada hilera', columns, [1, 8, 1], digits, (next) =>
        this.build(kind, { ...now, columns: next }),
      ),
      range(
        'Agarre entre los bloques',
        this.strength,
        [0.1, 5, 0.1],
        (times) => `${digits(times * 100)} %`,
        (next) => {
          this.strength = next;
          this.build(kind, now);
        },
        'El cemento, o el acero de dentro. 100 % es lo normal en ese tipo de muro.',
      ),
    ];
  }

  reset(): void {
    this.catchBall();
    this.raise();
  }

  watches(eye: Vec3): boolean {
    return watchesWrecker(eye);
  }

  read(): RigReading {
    const energy = this.mass * this.gravity * this.height;
    const kilojoules = (joules: number) => `${digits(joules / 1000, 1)} kJ`;
    const { last, fallen, blocks, wall } = this;
    return {
      title: `Bola de ${this.stuff.name.toLowerCase()} de ${digits(this.mass)} kg contra ${wall.name.toLowerCase()}`,
      rows: [
        ['Cae desde', `${digits(this.height, 1)} m`],
        ['Energía: peso × altura', kilojoules(energy)],
        ['Muro', `${digits(wall.thick * 100)} cm, ${digits(blocks.length)} bloques`],
        ...(last
          ? ([
              ['Último golpe', `${digits(last.speed * 3.6)} km/h`],
              ['Se lo queda el muro', kilojoules(last.spent)],
              ['Golpes', digits(this.hits)],
              ['Bloques arrancados', `${fallen} de ${blocks.length}`],
            ] as const)
          : []),
      ],
      ...(last && {
        verdict:
          fallen === 0
            ? 'Aguanta, pero ha quedado tocado.'
            : fallen > blocks.length * 0.6
              ? 'Muro derribado.'
              : 'Lo ha roto.',
      }),
      note: 'La energía depende del peso y de la altura; la velocidad, solo de la altura. Un muro que aguanta un golpe queda más débil para el siguiente.',
    };
  }
}
