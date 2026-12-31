import type { Transform, Vec3 } from '@/core/math';
import type { Fragment } from '@/editor/fragment';
import type { SimulationPhase } from '@/engine/simulation/phase';
import type { EntityId, EntityRecord, PartCategory, WorldDocument } from '@/entities/types';
import type { SimulationRules } from '@/entities/simulation';
import type { ConnectionRecord } from '@/entities/connections';
import type { Totals } from '@/entities/substances';
import type { EngineReading } from '@/systems/engines/CombustionEngine';
import type { VehicleReading } from '@/systems/vehicles/Vehicle';
import type { RopeReading } from '@/systems/mechanics/RopeSolver';
import type { MixtureReading } from '@/systems/chemistry/Mixture';
import type { ElectricalReading } from '@/systems/electricity/devices';
import type { Rig } from '@/systems/astronomy/optics';
import type { AstroReading } from '@/systems/astronomy/Orrery';
import type { ApparatusReading } from '@/systems/apparatus';
import type { Page } from '@/systems/notebook/types';
import type { Jam } from '@/systems/mechanics/jams';

/** Lo que una lección puede medir en el laboratorio. Lo cumple `GameRuntime`. */
export interface LabInstruments {
  /** Los rayos de luz, con la pieza en la que acaba cada uno. */
  readonly lightPaths: readonly {
    readonly points: readonly Vec3[];
    readonly end: EntityId | null;
  }[];
  readonly phase: SimulationPhase;
  /** Segundos simulados desde el inicio. */
  readonly elapsed: number;
  poseOf(id: EntityId): Transform | null;
  motionOf(id: EntityId): { readonly speed: number; readonly spin: number };
  /** rad/s de lo que lleva en el eje un motor o una turbina. */
  outputSpin(id: EntityId): number;
  engineOf(id: EntityId): EngineReading | null;
  /** null si no es un coche en marcha. */
  vehicleOf(id: EntityId): VehicleReading | null;
  /** Gasolina que lleva una pieza; null si no lleva. */
  fuelOf(entity: EntityRecord): { readonly litres: number } | null;
  /** N con los que el agua empuja hacia arriba una pieza; null si no la toca. */
  liftOf(id: EntityId): number | null;
  readingOf(id: EntityId): ElectricalReading | null;
  brightnessOf(entity: EntityRecord): number;
  levelOf(entity: EntityRecord): number;
  mixtureOf(
    entity: EntityRecord,
  ): { readonly reading: MixtureReading; readonly contents: Totals } | null;
  ropeReading(rope: ConnectionRecord): RopeReading | null;
  isBroken(id: EntityId): boolean;
  /** Se ha quemado, roto o reventado, y ya no está. */
  isGone(id: EntityId): boolean;
  /** Cómo se está quemando una pieza; null si está intacta. */
  burnOf(id: EntityId): { readonly burning: boolean; readonly burnt: number } | null;
  /** °C a los que está una pieza. */
  glowOf(id: EntityId): number;
  /** Puntos más calientes que el resto de su pieza, por una llama o un láser. */
  readonly hotSpots: Iterable<{
    readonly id: EntityId;
    readonly core: number;
    readonly rise: number;
  }>;
  /** Trozos que se han cortado con una llama. */
  readonly offcuts: readonly unknown[];
  areTorchWelded(a: EntityId, b: EntityId): boolean;
  /** Está metida en el agua. */
  isBathed(id: EntityId): boolean;
  /** Parte que se ha fundido, de 0 a 1; null si está intacta. */
  meltOf(entity: EntityRecord): { readonly melted: number } | null;
  /** Lo que hay en un molde; null si está vacío. */
  mouldOf(entity: EntityRecord): { readonly ready: boolean } | null;
  /** El gas de un globo, en mol; null si ha reventado. */
  balloonOf(id: EntityId): { readonly moles: number } | null;
  rocketOf(id: EntityId): { readonly left: number; readonly power: number } | null;
  /** Órbita de un astro en marcha, y días que han pasado en una mesa de órbitas. */
  astroOf(id: EntityId): AstroReading | null;
  tableOf(id: EntityId): { readonly days: number } | null;
  /** Lo que marca un aparato; null si no lo es. */
  gaugeOf(id: EntityId): ApparatusReading | null;
  /** Por qué no pueden moverse los mecanismos atascados. */
  readonly jams: readonly Jam[];
}

export interface LessonContext {
  readonly world: WorldDocument;
  readonly lab: LabInstruments;
  /** Por dónde se está mirando, si es con «Mi telescopio»; null si no. */
  readonly telescope?: TelescopeView | null;
  /** La página abierta del cuaderno. */
  readonly notebook?: Page | null;
}

export interface TelescopeView {
  /** Nombre del astro al que apunta. */
  readonly target: string;
  readonly rig: Rig;
}

/** Una condición de un reto. Se ven todas a la vez, con lo que se lleva conseguido. */
export interface Goal {
  readonly text: string;
  /** Lo que mide ahora, con su unidad. */
  readonly value?: (context: LessonContext) => string;
  readonly met: (context: LessonContext) => boolean;
}

/** Algo que hay que hacer. Se da por hecho cuando el laboratorio lo demuestra, sin botones. */
export interface TaskStep {
  readonly kind: 'task';
  readonly text: string;
  readonly hint: string;
  /** Apartado de la biblioteca que se abre, si hace falta una pieza. */
  readonly category?: PartCategory;
  readonly done: (context: LessonContext) => boolean;
  /** Cuánto se lleva hecho, si se puede contar. */
  readonly progress?: (context: LessonContext) => readonly [done: number, total: number];
  /** Lo que tiene que cumplirse a la vez, en un reto. */
  readonly goals?: readonly Goal[];
  /** Explicación de lo que se acaba de ver. */
  readonly note: string;
}

/** Una pregunta. Sin `answer` es una predicción: se comprueba en el paso siguiente. */
export interface QuestionStep {
  readonly kind: 'question';
  readonly text: string;
  readonly options: readonly string[];
  readonly answer?: number;
  readonly note: string;
}

export type LessonStep = TaskStep | QuestionStep;

export interface Lesson {
  /** Se guarda con el progreso y en los laboratorios: no debe cambiar. */
  readonly id: string;
  readonly category: PartCategory;
  readonly title: string;
  /** Lo que se aprende, en una frase. */
  readonly summary: string;
  /** Lo que ya está puesto al empezar. */
  readonly setup: () => Pick<Fragment, 'entities' | 'connections'> &
    Partial<Pick<Fragment, 'controls'>>;
  /** Hacia dónde mira la cámara al empezar, en radianes; si no, hacia el fondo de la nave. */
  readonly yaw?: number;
  /** Con la persiana abierta desde el principio: hace falta para que entre el viento. */
  readonly openDoor?: true;
  /** Las reglas con las que empieza, si no son las normales. */
  readonly rules?: Partial<SimulationRules>;
  readonly steps: readonly LessonStep[];
  /** Se hace por el telescopio: el panel lleva un botón para ir a él. */
  readonly telescope?: true;
  /** Un problema abierto, sin pasos: se lista aparte. */
  readonly challenge?: true;
  /** Qué probar por cuenta propia al acabar. */
  readonly next: string;
}
