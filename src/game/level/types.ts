import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { LightZone } from '@/entities/simulation';
import type { MaterialId } from '@/materials/catalog';

export interface LevelPiece {
  readonly materialId: MaterialId;
  /** false: decoración sin collider. */
  readonly solid: boolean;
  /** Es una luminaria de esa zona: se apaga con ella. */
  readonly zone?: LightZone;
  /** Herramienta que se coge de su soporte, como en `Station`: mientras se lleva, no está. */
  readonly tool?: string;
  readonly shapes: readonly PlacedShape[];
}

/** Rótulo pintado. Mira hacia +Z antes de girarlo. */
export interface Sign {
  readonly text: string;
  readonly subtitle?: string;
  /** Centro de la cara visible. */
  readonly position: Vec3;
  /** Euler XYZ en radianes. */
  readonly rotation: Vec3;
  readonly width: number;
  readonly height: number;
}

/** Persiana que sube enrollándose. Cerrada, su base está en el suelo. */
export interface RollerDoor {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly height: number;
  readonly thickness: number;
  /** Cajas de mandos: desde ellas también se abre y se cierra. */
  readonly controls: readonly PlacedShape[];
}

/** Puerta corredera de la valla. Cerrada, está centrada en `x`; al abrirse corre hacia +X. */
export type SlidingGate = RollerDoor;

/** Tabla periódica colgada en una pared. Mira hacia +Z antes de girarla. */
export interface Board {
  /** Centro de la cara visible. */
  readonly position: Vec3;
  /** Euler XYZ en radianes. */
  readonly rotation: Vec3;
  readonly width: number;
  readonly height: number;
}

/** Algo del escenario que se usa a pie: se mira y se pulsa E. */
export type Station = {
  readonly bounds: Bounds;
  /** Lo que se hace con E. */
  readonly action: string;
  /** m desde los que se puede usar, si no son los normales. */
  readonly reach?: number;
  /** Lo que desaparece de su soporte al cogerlo. */
  readonly tool?: string;
} & (
  | { readonly kind: 'storage' }
  /** Interruptor de las luces de una zona. Su `action` es lo que enciende o apaga. */
  | { readonly kind: 'light'; readonly zone: LightZone }
  /** Mandos del tiempo que hace fuera. */
  | { readonly kind: 'weather' }
  /** Un termómetro que se coge: `part` es el tipo de pieza al que equivale. */
  | { readonly kind: 'meter'; readonly part: string }
  /** El soplete de mano. */
  | { readonly kind: 'torch' }
  /** El cañón de mano. */
  | { readonly kind: 'gun' }
  /** Un extintor: `agent` es lo que lleva, como en los ajustes de la pieza. */
  | { readonly kind: 'extinguisher'; readonly agent: number }
  /** Pone en la mesa de órbitas un sistema: `system` es su índice en SYSTEMS. */
  | { readonly kind: 'orrery'; readonly system: number }
  /** Monta en una mesa un experimento ya preparado; con null, la recoge. */
  | { readonly kind: 'experiment'; readonly table: string; readonly experiment: string | null }
  /** Mandos de la cúpula: abrir los ajustes, acelerar la noche o ver las figuras. */
  | { readonly kind: 'planetarium'; readonly command: 'panel' | 'pace' | 'figures' | 'now' }
  /** Abre o cierra la puerta del planetario. */
  | { readonly kind: 'domeDoor' }
  /** Vagoneta de cohetes: traerla a la salida, o lanzarla sin nadie. `rail`: índice en RAILS. */
  | { readonly kind: 'sled'; readonly command: SledCommand; readonly rail: number }
  /** Pista de choques. */
  | { readonly kind: 'crash'; readonly command: CrashCommand }
  | { readonly kind: 'catapult'; readonly command: CatapultCommand }
  /** Cámara de niebla. */
  | { readonly kind: 'cloud'; readonly command: CloudCommand }
  /** Cañones de raíl y de bobinas. */
  | { readonly kind: 'cannon'; readonly command: CannonCommand }
  /** Bobina de Tesla. */
  | { readonly kind: 'tesla'; readonly command: TeslaCommand }
  /** Prensa hidráulica. */
  | { readonly kind: 'press'; readonly command: PressCommand }
  /** Una de las máquinas grandes, con su pupitre. */
  | { readonly kind: 'rig'; readonly rig: RigId; readonly command: string }
  /** Torre de caída. */
  | { readonly kind: 'tower'; readonly command: TowerCommand }
  /** Túnel de viento. */
  | { readonly kind: 'tunnel'; readonly command: TunnelCommand }
  /** El telescopio del patio. */
  | { readonly kind: 'telescope' }
  /** Un frasco de la estantería de química: `substance` es su índice en SUBSTANCES. */
  | { readonly kind: 'reagent'; readonly substance: number }
);

export type CatapultCommand =
  | 'fire'
  | 'arm'
  | 'ride'
  | 'settings'
  | 'cargo'
  | 'lighter'
  | 'heavier'
  | 'shorter'
  | 'longer'
  | 'lower'
  | 'higher';
export type CloudCommand = 'source' | 'shield' | 'magnet';
export type CannonCommand = 'fire' | 'which' | 'less' | 'more' | 'targets' | 'settings';
export type TeslaCommand = 'power' | 'less' | 'more' | 'rod' | 'settings';
/** Lo que tiene panel de ajustes. */
export type TunerId = RigId | 'press' | 'tesla' | 'cannons' | 'gun' | 'tub' | 'tunnel' | 'catapult';
/** Las máquinas grandes que comparten pupitre y panel. */
export type RigId =
  | 'wrecker'
  | 'bridge'
  | 'flume'
  | 'centrifuge'
  | 'cyclotron'
  | 'maglev'
  | 'reactor'
  | 'lasers'
  | 'gasGun'
  | 'shockTube'
  | 'well'
  | 'tellurion'
  | 'plaza';
export type PressCommand = 'press' | 'raise' | 'piece' | 'mine' | 'out' | 'settings';
export type TowerCommand = 'drop' | 'cargo' | 'pump' | 'up' | 'down';
export type TunnelCommand =
  'power' | 'slower' | 'faster' | 'model' | 'up' | 'down' | 'smoke' | 'settings';
export type CrashCommand =
  'launch' | 'car' | 'slower' | 'faster' | 'belt' | 'airbag' | 'helmet' | 'nose';
export type SledCommand = 'collect' | 'launch' | 'more' | 'less' | 'swap';

/** Escenario fijo. No forma parte del documento que guarda el jugador. */
/** Un árbol: dónde, cuánto mide y de qué clase es. No se choca con él. */
export interface Tree {
  readonly x: number;
  readonly z: number;
  /** m */
  readonly height: number;
  readonly kind: 'pine' | 'oak' | 'poplar';
  /** rad */
  readonly turn: number;
}

export interface Level {
  /** Espacios, comunicados entre sí, por los que puede volar la cámara de construcción. */
  readonly cameraZones: readonly Bounds[];
  readonly spawn: { readonly position: Vec3; readonly yaw: number; readonly pitch: number };
  readonly pieces: readonly LevelPiece[];
  /** Cristales que no se dibujan: la luz pasa, lo demás no. */
  readonly panes: readonly PlacedShape[];
  readonly signs: readonly Sign[];
  readonly trees: readonly Tree[];
  readonly door: RollerDoor;
  readonly gate: SlidingGate;
  /** Espacio sobre las mesas de trabajo: lo que se coloca ahí es pequeño. */
  readonly benches: readonly Bounds[];
  readonly periodicTable: Board;
  readonly stations: readonly Station[];
}
