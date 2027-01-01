import type { Transform, Vec3 } from '@/core/math';
import type { ApparatusModel } from '@/entities/apparatus';
import type { Ammo } from '@/entities/ballistics/data';
import type { ConnectionId } from '@/entities/connections';
import type { SimulationRules } from '@/entities/simulation';
import type { EntityId, EntityRecord, GasKind } from '@/entities/types';
import type { ElectricalReading } from '@/systems/electricity/devices';

/** Algo que se lee en un aparato. */
export interface Quantity {
  /** Única en su aparato; se guarda en el cuaderno. */
  readonly key: string;
  readonly label: string;
  /** null: ahora no puede medirse. */
  readonly value: number | null;
  readonly unit: string;
  /** Cifras significativas que tiene sentido enseñar; 3 si no se dice. */
  readonly digits?: number;
}

/** Una gráfica que dibuja el propio aparato. */
export interface Curve {
  readonly x: string;
  readonly y: string;
  readonly points: readonly (readonly [number, number])[];
}

export interface ApparatusReading {
  /** La primera es la que sale en grande. */
  readonly quantities: readonly Quantity[];
  /** Por qué no mide, o qué está pasando. */
  readonly status?: string;
  readonly curve?: Curve;
  readonly balance?: Balance;
}

/** Las cuentas de un cuadro eléctrico. Potencias en W. */
export interface Balance {
  /** Lo que entra por cada una: sol, viento, agua y vapor. */
  readonly sources: readonly number[];
  readonly loads: readonly number[];
  readonly on: readonly boolean[];
  /** La salida 3 espera a que sobre. */
  readonly waiting: boolean;
  /** De 0 a 1, y s que faltan para que se llene o se vacíe; null si no hay batería, o no cambia. */
  readonly level: number | null;
  readonly left: number | null;
  /** Lo que entra en la batería; negativo, lo que sale. */
  readonly charging: number;
  /** Lo producido y lo gastado, de lo más antiguo a lo más nuevo, y s que caben. */
  readonly history: readonly (readonly [number, number])[];
  readonly span: number;
  readonly slots: number;
}

/** Lo que un rayo encuentra: la pieza (null, el escenario o alguien) y su velocidad en ese punto. */
export interface Crossing {
  readonly id: EntityId | null;
  readonly point: Vec3;
  readonly distance: number;
  readonly velocity: Vec3;
}

/** Algo en el camino de un rayo que lo cruza todo; `id`, null si es una pared. */
export interface Obstacle {
  readonly id: EntityId | null;
  /** m desde donde empieza el rayo hasta que entra, y m que cruza. */
  readonly near: number;
  readonly metres: number;
  readonly density: number;
  /** Hacia dónde mira la cara por la que entra, y la de salir si la hay. */
  readonly faces: readonly [Vec3, Vec3?];
}

/** Lo que le ha pasado a un maniquí de gel. */
export interface DummyReading {
  readonly shots: number;
  /** J que se ha quedado, y mm que ha entrado la última bala. */
  readonly absorbed: number;
  readonly depth: number | null;
  /** kPa del mayor pico que le ha llegado. */
  readonly peak: number;
  /** Lo que lo aprieta la aceleración, ahora y como mucho, en g; y m/s que perdió en el peor golpe. */
  readonly force: number;
  readonly hardest: number;
  readonly knock: number;
  /** De 0 a 1, lo que le queda; °C de lo más caliente, y las partes que tiene enteras. */
  readonly share: number;
  readonly hottest: number;
  readonly burning: boolean;
  readonly missing: readonly string[];
}

/** Algo de gel en el camino de una bala, y lo que le hará. */
export interface GelHit {
  readonly id: EntityId;
  readonly near: number;
  readonly metres: number;
  readonly pass: (
    ammo: Ammo,
    speed: number,
  ) => { readonly leaves: number; readonly depth: number; readonly land: () => void };
}

/** Donde un cable sale de una pieza. */
export interface CableEnd {
  readonly cable: ConnectionId;
  readonly piece: EntityId;
  readonly at: Vec3;
  readonly direction: Vec3;
  /** A que lleva; null si se ha fundido. */
  readonly current: number | null;
}

/** Lo que un aparato puede saber y hacer en el laboratorio. Lo cumple `GameRuntime`. */
export interface Surroundings {
  readonly rules: SimulationRules;
  readonly entities: readonly EntityRecord[];
  /** La pieza está funcionando: sola, o porque se está simulando. */
  isActive(id: EntityId): boolean;
  poseOf(entity: EntityRecord): Transform;
  controlOf(entity: EntityRecord): number;
  readingOf(id: EntityId): ElectricalReading | null;
  /** Las dos puntas de cada cable, en el mundo. */
  cableEnds(): readonly CableEnd[];
  /** m/s del aire en un punto. */
  windAt(point: Vec3): Vec3;
  /** N que apoya sobre una pieza lo que la toca, hacia abajo. */
  loadOn(entity: EntityRecord, dt: number): number;
  /** N de la cuerda que más tira de una pieza; null si no lleva ninguna. */
  tensionOn(id: EntityId): number | null;
  cast(from: Vec3, to: Vec3, own: EntityId): Crossing | null;
  /** Las piezas que hay entre dos puntos: m que se cruzan de cada una, y sus kg/m³ de media. */
  crossed(from: Vec3, to: Vec3, ignored: readonly EntityId[]): readonly Obstacle[];
  /** Los maniquíes de gel que cruza una bala. */
  gelAlong(from: Vec3, along: Vec3, reach: number): readonly GelHit[];
  /** Cómo está un maniquí; null si no lo es. */
  dummyOf(id: EntityId): DummyReading | null;
  /** Pa del aire del laboratorio, y los que hay en un punto: en una campana son otros. */
  readonly airPressure: number;
  pressureAt(point: Vec3): number;
  /** mol/s de vapor que sueltan los recipientes que están en un sitio. */
  steamWithin(contains: (point: Vec3) => boolean): number;
  /** Mete gas en el globo más cercano a un punto. Devuelve si había alguno. */
  inflate(point: Vec3, within: number, gas: GasKind, moles: number): boolean;
  /** rad/s de lo que lleva en el eje. */
  outputSpin(id: EntityId): number;
  /** Mueve su eje hacia `speed` rad/s con `gain` N·m por cada rad/s que le falte. */
  drive(id: EntityId, command: { readonly speed: number; readonly gain: number } | null): void;
  /** W de corriente que puede dar una central. */
  generate(id: EntityId, watts: number): void;
  /** Lleva una mesa vibratoria a `offset` m de su sitio en el próximo paso. */
  shake(id: EntityId, offset: number, dt: number): void;
  /** Algo la golpea en un punto, con tantos N·s: la empuja, y si es de cristal o un globo, la rompe. */
  hit(id: EntityId, point: Vec3, impulse: Vec3, breaks: boolean): void;
  /** Explosión de tantos J donde está una pieza, que no se rompe. */
  blast(id: EntityId, joules: number): void;
  /** Un suelo, una pared o un techo separa dos puntos. */
  isShielded(from: Vec3, to: Vec3): boolean;
  /** T en un punto. `own`: la pieza que mide, que no cuenta. */
  fieldAt(point: Vec3, own: EntityId): Vec3;
  /** m de líquido que hay encima de un punto, y sus kg/m³; null si está al aire. */
  depthAt(point: Vec3): { readonly depth: number; readonly density: number } | null;
}

/** Un aparato en funcionamiento. `K` es su clase. */
export abstract class Apparatus<M extends ApparatusModel = ApparatusModel> {
  constructor(
    public entity: EntityRecord,
    public model: M,
  ) {}

  /** Un paso de la simulación. */
  abstract step(dt: number, world: Surroundings, others: readonly Apparatus[]): void;
  abstract get reading(): ApparatusReading;
}

export type ModelOf<K extends ApparatusModel['kind']> = Extract<ApparatusModel, { kind: K }>;
