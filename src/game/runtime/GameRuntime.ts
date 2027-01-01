import type { Flown } from '@/game/input/FlightControls';
import { bearingOf, shortest } from '@/systems/flight/aim';
import {
  boundsOf,
  centerOf,
  enterBounds,
  boundsOverlap,
  padded,
  unionBounds,
  volumeOf,
  type Bounds,
} from '@/core/geometry';
import { teethClash } from '@/editor/gearing';
import {
  add,
  clamp,
  cross,
  dot,
  compose,
  dampFactor,
  distance,
  IDENTITY,
  interpolate,
  IDENTITY_TRANSFORM,
  rotate,
  scale,
  subtract,
  toLocal,
  type Transform,
  type Vec3,
  ZERO,
} from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { depthAt, profileHeight, radiusAt } from '@/core/shell';
import type { SurfaceHit } from '@/editor/placement';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import { PhysicsWorld, type BodyHandle, type RayHit } from '@/engine/physics/PhysicsWorld';
import { FixedStepper } from '@/engine/simulation/FixedStepper';
import type { SimulationPhase } from '@/engine/simulation/phase';
import { isLineKind, linkedPieces, type ConnectionRecord } from '@/entities/connections';
import { cavityOf, interiorOf, isInside, isWithinWalls } from '@/entities/interior';
import { createEntity, getEntityShapes, getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, MeterModel, Sensor, WorldDocument } from '@/entities/types';
import type { Level } from '@/game/level/types';
import { PLAYER, Player, type PlayerIntent } from '@/game/player/Player';
import { alloyOf, mixed, partsOf, scaled, volumeOfMix, type Recipe } from '@/materials/alloys';
import { enduranceOf } from '@/systems/thermal/endurance';
import { getMaterial, type MaterialId } from '@/materials/catalog';
import { initialMixture } from '@/systems/chemistry/Glassware';
import {
  HEAT_CAPACITY,
  HYDROGEN_HEAT,
  waterPortion,
  type Mixture,
  type Portion,
} from '@/systems/chemistry/Mixture';
import {
  burningOf,
  CATCHES,
  Fire,
  isBeside,
  outlivesFire,
  RECOVERS,
  type BurnReading,
} from './Fire';
import {
  bulkOf,
  emissivityOf,
  exchanged,
  furnaceOf,
  Heat,
  startOf,
  type Node,
  riseFrom,
  type Supply,
  type HotSpot,
} from './Heat';
import {
  BRAZES,
  Cuts,
  RIM,
  type Bead,
  type Cut,
  type CutScene,
  type Offcut,
  type Sear,
} from './Cuts';
import {
  coneOf,
  Thermometer,
  type Exposure,
  type MeterReading,
} from '@/systems/thermal/Thermometer';
import { thermalOf } from '@/materials/thermal';
import { getEntityMass, solidVolumeOf } from '@/entities/mass';
import { Balloon, type BalloonReading } from '@/systems/gases/Balloon';
import type { Failure, Settings } from '@/systems/electricity/Circuit';
import type { ElectricalReading } from '@/systems/electricity/devices';
import { controlOf, toWorld } from '@/systems/electricity/terminals';
import { FuelStore, pour, type FuelTank } from '@/systems/engines/fuel';
import { Dummies, isDummy, type DummyScene, type Hot, type Lump, type Splash } from './Dummies';
import { overpressure } from '@/systems/ballistics/impact';
import { soundSpeed, type Mover } from '@/systems/vehicles/sonic';
import type { CrashRecord } from '@/systems/ballistics/injury';
import type { SledReading } from '@/systems/vehicles/Sled';
import type { RocketReading } from '@/systems/engines/Rocket';
import type { ParachuteReading } from '@/systems/flight/Parachute';
import type { EngineReading } from '@/systems/engines/CombustionEngine';
import { flooding, isNear, pushUp, submerge, type Basin } from '@/systems/fluids/buoyancy';
import { WATER, type HydraulicReading } from '@/systems/fluids/devices';
import type { Jam } from '@/systems/mechanics/jams';
import {
  canRun,
  isGlass,
  planMechanisms,
  type MechanismPlan,
} from '@/systems/mechanics/mechanisms';
import type { RopeReading } from '@/systems/mechanics/RopeSolver';
import { ropeShape, ropeStops, type RopeShape } from '@/systems/mechanics/ropes';
import { HeldVessel, mouthOf, POUR_TIME, pouringPose } from './HeldVessel';
import { Door, DOOR_TAG } from './Door';
import { COURSE, JUMP, ROAD } from '@/game/level/road';
import type { AstroReading, Sighting, TableReading } from '@/systems/astronomy/Orrery';
import { Jump, type JumpReading } from '@/systems/vehicles/Jump';
import { Rings, type RingsReading } from '@/systems/vehicles/Rings';
import { RINGS } from '@/game/level/rings';
import { floorUnder } from '@/game/level/zones';
import { Sprint, type SprintReading } from '@/systems/vehicles/Sprint';
import { lineEnd } from '@/systems/network/lines';
import type { Apparatus, ApparatusReading, CableEnd, Surroundings } from '@/systems/apparatus';
import type { Obstacle } from '@/systems/apparatus/types';
import { Gate, GATE_TAG } from './Gate';
import { RoundDoor } from './RoundDoor';
import { soundsAt } from '@/systems/apparatus/waves';
import { mix, type Heard } from '@/systems/waves/sound';
import { BellJar } from '@/systems/apparatus/gases';
import { airPressure, ATMOSPHERE, WATER_MOLAR } from '@/systems/gases/pressure';
import { Magnets, type MagneticLab } from './Magnets';
import { Workbench } from './Workbench';
import { Gun, Pendulum, Target } from '@/systems/apparatus/ballistics';
import { between, Replay } from './Replay';
import {
  profileOf,
  silhouetteOf,
  tunnelLoad,
  type Silhouette,
  type TunnelReading,
} from './AirLoads';
import { isInTube } from '@/game/level/dropTower';
import { isInTunnel } from '@/game/level/windTunnel';
import { Catapult, type CatapultScene } from './Catapult';
import { CENTRIFUGE_EXIT } from '@/game/level/centrifuge';
import { fitsPress, isOnPress, PRESS_OUT } from '@/game/level/press';
import { crushableOf } from '@/systems/materials/crushLaws';
import { createRigs, type Rigs } from './rigs';
import type { Rig } from './rigs/Rig';
import { Press } from './Press';
import { Cannons } from './Cannons';
import { HandGun } from './HandGun';
import { CloudChamber } from './CloudChamber';
import { TeslaCoil, type TeslaScene } from './TeslaCoil';
import { DropTower, type TowerScene } from './DropTower';
import type { TrebuchetPose } from '@/systems/mechanics/trebuchet';
import { Dents, type Dented, type DentScene } from './Dents';
import { type DroneReading, describePart, Mechanism, type Impact, type Motion } from './Mechanism';
import type { FlightCommand } from '@/systems/flight/Autopilot';
import { rulesOf, type SimulationRules } from '@/entities/simulation';
import { SUBSTANCES } from '@/entities/substances';
import { weatherOf, type Weather } from '@/entities/weather';
import { zoneAt, windShare } from '@/game/level/zones';
import type { Turbine } from '@/systems/mechanics/Turbine';
import { breezeAt, windOf, type Breeze } from '@/systems/mechanics/wind';
import type { ExtinguisherModel } from '@/systems/thermal/extinguisher';
import {
  chamberFilm,
  chamberLeak,
  flameConductance,
  isInChamber,
  type TorchModel,
} from '@/systems/thermal/furnace';
import { beamLightOn, traceBeams, type LightPath } from './beams';
import {
  brightnessOf,
  castBeam,
  findLamps,
  isLit,
  lightOn,
  type Beam,
  type LampState,
} from './sensing';

/** Piezas que se miran, como mucho, en el camino de un rayo; y m y kg/m³ de una pared. */
const MOST_OBSTACLES = 8;
const [WALL_THICKNESS, CONCRETE] = [0.3, 2400];

const STEP = 1 / 60;
/** m/s² con los que tira el cable como poco. */
const PULLS = 3;
interface Tow {
  readonly id: EntityId;
  readonly speed: number;
  readonly to: number;
  readonly x: number;
  /** m/s² */
  readonly gain: number;
  now: number;
}
/** m del asiento a los que un maniquí lo ocupa. */
const TAKEN_SEAT = 0.8;
const MAX_STEPS_PER_FRAME = 6;
const PICK_DISTANCE = 100;
const FLOOR_REACH = 2;
/** Una pieza cualquiera de vidrio: la onda de una explosión la rompe. */
const PANES: ReadonlySet<string> = new Set(['glass', 'flint-glass', 'mirror']);
const isPane = ({ type, materialId }: EntityRecord) => {
  const { chemical, electrical } = getPart(type);
  return PANES.has(materialId) && !chemical && !electrical;
};
/** s que se espera a que algo quieto se ponga en uso, y rad/s que coge de un golpe, como mucho. */
const WAKES = 0.4;
/** s entre dos miradas a lo que hay sobre una mesa vibratoria, y m a los que algo se da por apoyado. */
const LOOKS = 0.25;
const TOUCHES = 0.01;
const FASTEST_SPIN = 30;
/** m/s que ha de coger algo quieto para despertarlo. */
const STIRS = 0.1;
/** kg/m³ del aire corriente. */
const SEA_LEVEL = 1.2;
/** Pa·s a un metro de una explosión de tantos kJ. */
const waveOf = (energy: number) => WAVE * Math.cbrt((energy / TNT) ** 2);
/** kPa que rompen un cristal pequeño. */
const PANE_BREAKS = 7;

/** Una onda así la rompe. `peak`: kPa de más que le llegan. */
const isBrokenBy = (entity: EntityRecord, strength: number, peak: number) =>
  isPane(entity) ? peak > PANE_BREAKS : strength > BREAKS && isGlass(entity) && isBrittle(entity);

/** Una onda así la empuja de verdad. */
function isMovedBy(entity: EntityRecord, strength: number): boolean {
  if (entity.anchored) return false;
  const [x, y, z] = sizeOf(boundsOf(getEntityShapes(entity)));
  const area = Math.max(x * y, y * z, x * z);
  return (strength * area) / getEntityMass(entity) > STIRS;
}
/** kPa de más a tantos m de una explosión de tantos kJ. */
const peakAt = (energy: number, metres: number) => overpressure((energy / TNT) * 1000, metres);
const sizeOf = ({ min, max }: Bounds) => subtract(max, min);
/** m a los que una placa todavía calienta lo que tiene encima. */
const TOUCHING = 0.01;
const DOWN: Vec3 = [0, -1, 0];
const UP: Vec3 = [0, 1, 0];

/** Líquido que cae al aire. */
export interface FallingJet {
  readonly id: EntityId;
  readonly from: Vec3;
  /** m³/s */
  readonly flow: number;
  readonly length: number;
  /** Recipiente o depósito en el que entra; null si cae fuera. */
  readonly target: EntityId | null;
  /** Pieza en la que da, entre o no en ella. */
  readonly hits: EntityId | null;
  /** Lo que ha caído en el último paso. */
  readonly portion: Portion;
}

/** Algo que ha estallado, se ha quemado o se ha roto, para verlo y oírlo. */
export interface Bang {
  readonly kind:
    | 'metal'
    | 'hydrogen'
    | 'charge'
    | 'pop'
    | 'shatter'
    | 'burnt'
    | 'petrol'
    | 'rocket'
    | 'out'
    | 'embers'
    | 'charred';
  readonly id: EntityId;
  readonly point: Vec3;
  /** kJ que empujan. */
  readonly energy: number;
  /** La gasolina ha salido ardiendo porque se le ha echado agua. */
  readonly water?: boolean;
  /** Metal alcalino que ha explotado. */
  readonly metal?: string;
  /** m de lo que se ha roto, o de la bola de fuego de un bidón. */
  readonly size: number;
}

/** Lo que tiene agarrado un gancho. */
interface Grip {
  readonly holder: Mechanism;
  readonly held: Mechanism;
  readonly release: () => void;
}

interface StaticPiece {
  readonly entity: EntityRecord;
  readonly handle: BodyHandle;
}

/**
 * Partida en ejecución. Se deriva del documento del mundo y puede destruirse y recrearse
 * en cualquier momento. No depende de React ni de Three.js: los tests la ejecutan en Node.
 *
 * La simulación nunca modifica el documento. Por eso detenerla o reiniciarla consiste en
 * volver a crear los cuerpos a partir de él.
 *
 * Cada mecanismo es independiente: los que están siempre en marcha funcionan en cualquier fase,
 * y los demás solo durante la simulación. El resto del tiempo sus piezas son escenario.
 */
/** Pasos entre dos miradas a la luz de una placa. */
const LIGHT_STEPS = 6;
/** Aparatos eléctricos hechos para la intemperie. */
const OUTDOOR: ReadonlySet<string> = new Set([
  'solar',
  'turbine',
  'alternator',
  'supply',
  'switchboard',
]);
/** m que una pieza puede meterse en otra sin que cuente: lo que se escapa al apoyarla. */
const OVERLAP_TOLERANCE = 0.003;
/** m/s por debajo de los que un coche está parado. */
const PARKED = 0.2;
/** Empujones para sacar algo de donde no cabe: con tres se sale de un rincón. */
const PUSHES = 8;
/** m que se deja de margen a la zona de la cámara, que no llega a las paredes. */
const EDGE = 0.5;

/** kJ que da un kilo de TNT, y Pa·s de su onda a un metro, con la raíz cúbica del peso al cuadrado: el cuádruple de la real, para que se note. */
const TNT = 4184;
const WAVE = 800;
/** m más cerca de los que la onda ya no crece. */
const CLOSEST = 0.15;
/** Pa·s que revientan un globo, y que rompen un vidrio. */
const POPS = 12;
const BREAKS = 180;
/** kJ que rompen un recipiente de vidrio de un litro desde dentro. */
const GLASS_STRENGTH = 3;
/** Parte de la energía del hidrógeno de un globo que empuja: arde sin apretar. */
const PUFF = 0.05;

// ---------- Gasolina ----------
/** Parte de un bidón por debajo de la que solo quedan restos: su aire tiene vapor en su punto. */
const DREGS = 0.02;
/** s que un bidón con gasolina arde antes de reventar. */
const HOLDS = 8;
/** kJ que empujan por litro de bidón: con vapor y aire, un tercio de los 3,5 que dan; o su presión. */
const VAPOUR_HEAT = 1.2;
const PRESSURE = 0.25;
/** Veces que se hincha el vapor al arder. */
const SWELLS = 8;
/** m de radio de la bola de fuego de 1 kg, kg/L, y parte de la gasolina que se pulveriza. */
const FIREBALL = 2.9;
const PETROL_DENSITY = 0.745;
const SPRAYED = 0.05;
/** °C de una bola de fuego. */
const FIREBALL_CELSIUS = 1200;
/** s que prende lo que toca. */
const FIREBALL_LASTS = 0.6;
/** °C a los que se enciende el combustible sólido de un cohete. */
const PROPELLANT = 250;
/** m alrededor de lo que arde a los que un extintor ya le da. */
const HALO = 0.12;
/** s que tarda en secarse un aparato. */
const DRIES = 20;
/** s entre dos miradas a lo que se moja con la lluvia, y m por encima en los que algo lo tapa. */
const RAIN_EVERY = 0.25;
const SKY = 60;
/** Veces más deprisa que se llena lo que recoge lluvia: en un minuto, lo de una hora. */
const HASTENED = 60;
/** mm/h con los que la lluvia apagaría como un extintor, y W/K por m² y por mm/h con los que enfría. */
const DOWNPOUR = 160;
const RAIN_COOLING = 2;
/** m³/s de un chorro que apaga como un extintor. */
const QUENCHING_FLOW = 1e-4;
/** m por encima de lo que se mira desde los que se derrama un vaso. */
const SPILLING = 0.12;
/** °C de su chorro, W de calor que da por cada newton, y su largo en radios: lo que se ve de él. */
const JET = 2500;
const JET_HEAT = 20;
const JET_REACH = 11;
/** m/s a partir de los que un avión va hacia donde lo lleva el aire, y no hacia donde apunta. */
const ON_COURSE = 5;
/** Lo mismo del chorro de un motor a reacción, que sale mezclado con mucho aire. */
const TURBOJET = 650;
const TURBOJET_HEAT = 6;

interface Fireball {
  readonly source: EntityId;
  readonly from: Vec3;
  readonly radius: number;
  left: number;
}

/** mol que lleva una cucharada por cada litro que cabe en el recipiente. */
const SPOON = 0.05;
/** Parte de un recipiente que se llena al verter en él: hasta el borde se saldría. */
const FULL = 0.97;
/** m que sube un recipiente que se vuelca solo antes de inclinarse. */
const LIFTED = 0.3;
/** m a los que puede estar un bidón para repostar de él a mano. */
const REFUEL_REACH = 3;
/** m del asiento a los que se baja de un coche, a lo ancho y a lo largo: primero, por la izquierda. */
const EXITS = [
  [-1.3, 0],
  [1.3, 0],
  [0, 2],
  [0, -2.4],
] as const;

/** Un aparato como está ahora, que ya no cambia. */
const copyOf = <T extends Apparatus>(one: T, more: Partial<T> = {}): T =>
  Object.assign(Object.create(Object.getPrototypeOf(one) as object) as T, one, more);

export class GameRuntime {
  readonly player: Player;
  readonly door: Door;
  readonly gate: Gate;
  readonly domeDoor: RoundDoor;
  private readonly stepper = new FixedStepper(STEP, MAX_STEPS_PER_FRAME);
  private readonly statics = new Map<EntityId, StaticPiece>();
  private mechanisms: Mechanism[] = [];
  private beams: readonly LightPath[] = [];
  private readonly mechanismOf = new Map<EntityId, Mechanism>();
  private currentPhase: SimulationPhase = 'stopped';
  private time = 0;
  /** Fracción del paso en curso, para interpolar el render. */
  private alpha = 0;
  private playerMayBeBlocked = false;
  /**
   * Al iniciar, los motores arrancan solos. Si no, cada uno espera a que lo pongan en marcha, y
   * empezar solo pone en marcha el tiempo: caen las cosas, corre el agua y pasa la corriente.
   */
  autoStart = true;
  /** Pulsador que el jugador mantiene apretado. */
  private pressed: EntityId | null = null;
  /** Alguna pieza con corriente manda abrir la persiana. */
  private doorCalled = false;
  /** m³ de agua que aparta cada cuerpo que la toca. */
  private readonly afloat = new Map<DynamicBody, number>();
  private readonly grips = new Map<EntityId, Grip>();
  private readonly fuel = new FuelStore();
  /** Recipiente que el jugador tiene en la mano, y dónde está la mano. */
  private held: HeldVessel | null = null;
  /** Se vuelca solo, sin nadie que lo lleve, y vuelve a su sitio al acabar. */
  private unattended = false;
  /** Recipientes sin usar a los que les ha llegado líquido o calor. */
  private readonly stirred = new Set<EntityId>();
  private readonly fire = new Fire();
  private readonly heat = new Heat();
  /** Lo que está dentro de un líquido, y dónde. */
  private readonly bathed = new Map<EntityId, EntityId>();
  /** W que una pieza de más de 100 °C da al líquido de cada recipiente. */
  private readonly quenching = new Map<EntityId, number>();
  /** Lo que está dentro de un horno caliente. */
  private readonly baking = new Set<EntityId>();
  /** Lo que alcanza la llama de cada soplete encendido, y los m que mide hasta ahí. */
  private readonly flames = new Map<EntityId, Flame>();
  private readonly licked = new Set<EntityId>();
  /** Lo que tiene delante el chorro de un cohete: prende al momento. */
  private readonly blasted = new Set<EntityId>();
  /** Bolas de fuego de los bidones que acaban de reventar. */
  private fireballs: Fireball[] = [];
  /** s que lleva el fuego en la boca de cada cohete. */
  private readonly fuses = new Map<EntityId, number>();
  /** Soplete que se lleva en la mano: su boquilla, a dónde apunta y si da llama. */
  private torchHand: {
    readonly model: TorchModel;
    readonly from: Vec3;
    readonly along: Vec3;
    readonly lit: boolean;
  } | null = null;
  private unrained = 0;
  /** s que le faltan para secarse a cada aparato mojado. */
  private readonly wet = new Map<EntityId, number>();
  /** Extintor que está echando el jugador. */
  private hose: {
    readonly model: ExtinguisherModel;
    readonly from: Vec3;
    readonly along: Vec3;
  } | null = null;
  /** Metal que se ha fundido del todo: un cuerpo nuevo, con la forma de donde cayó. */
  private readonly casts = new Map<EntityId, Casting>();
  private readonly cuts = new Cuts();
  /** Lo que se ha derretido de cada hielo, de 0 a 1, y el charco que ha dejado fuera de un vaso. */
  private readonly thaws = new Map<EntityId, Thaw>();
  /** Piezas cuyo metal se ha mezclado con el de otra. */
  private readonly blended = new Set<EntityId>();
  /** Colada en marcha: en qué se vierte, hacia dónde se inclina y s que quedan. */
  private colada: { readonly target: EntityId; readonly side: Vec3; left: number } | null = null;
  private overflow = 0;
  /** Pieza que el jugador lleva con las pinzas, y dónde. */
  private tongs: { readonly entity: EntityRecord; pose: Transform } | null = null;
  /** °C del líquido que tiene encima cada placa encendida. */
  private readonly sinks = new Map<EntityId, number>();
  /** s desde el último reparto de calor. */
  private unconducted = 0;
  /** s desde la última medida de los termómetros. */
  private unmeasured = 0;
  private readonly meters = new Map<EntityId, Thermometer>();
  /** El que lleva el jugador, hacia dónde lo apunta. */
  private carried: { readonly meter: Thermometer; origin: Vec3; direction: Vec3 } | null = null;
  private readonly magnets = new Magnets(this.magneticLab());
  private readonly around = this.surroundings();
  private readonly bench = new Workbench(this.around);
  private bangs: Bang[] = [];
  /** Nada se quema: se está construyendo con todo parado. */
  private safe = false;
  private hand: { readonly pose: Transform; readonly side: Vec3 } | null = null;
  /** Coche en el que va el jugador. */
  private riding: EntityId | null = null;
  private remote: EntityId | null = null;
  /** Pieza que se lleva en la mano como herramienta: en su sitio no está. */
  private inHand: EntityId | null = null;
  /** Lo que mira quien lleva un soplete, y en qué punto. */
  private torchAim: { readonly id: EntityId; readonly point: Vec3 } | null = null;
  private readonly chrono = new Sprint(COURSE);
  private readonly leap = new Jump(JUMP);
  private readonly hoops = new Rings(RINGS);
  /** Con lo que se está dando la vuelta a los aros. */
  private hooped: EntityId | null = null;

  private constructor(
    private readonly physics: PhysicsWorld,
    private world: WorldDocument,
    private readonly level: Level,
  ) {
    for (const { shapes, materialId, solid } of level.pieces) {
      if (!solid) continue;
      const { physical } = getMaterial(materialId);
      physics.addStaticBody([{ transform: IDENTITY_TRANSFORM, shapes, physical }]);
    }
    physics.addPane(level.panes, getMaterial('glass').physical);
    this.door = new Door(physics, level.door);
    this.tower = new DropTower(physics);
    this.rigs = createRigs(physics);
    this.gate = new Gate(physics, level.gate);
    this.domeDoor = new RoundDoor(physics);
    this.player = new Player(physics, level.spawn.position);
    this.rebuild();
  }

  static async create(level: Level, world: WorldDocument): Promise<GameRuntime> {
    const physics = await PhysicsWorld.create(world.simulation.gravity);
    physics.setFrictionScale(rulesOf(world.simulation).friction);
    const runtime = new GameRuntime(physics, world, level);
    physics.refresh();
    return runtime;
  }

  get phase(): SimulationPhase {
    return this.currentPhase;
  }

  get hasActivePieces(): boolean {
    return this.mechanisms.length > 0;
  }

  /** Piezas de los mecanismos que funcionan ahora. */
  get activeEntities(): EntityRecord[] {
    return this.mechanisms.flatMap(({ plan }) => plan.entities);
  }

  /** La pieza obedece a la física, así que no está donde se construyó. */
  isActive(id: EntityId): boolean {
    return this.mechanismOf.has(id);
  }

  /** Segundos simulados desde el inicio. */
  get elapsed(): number {
    return this.time;
  }

  /** Alguna pieza se ha movido en el último paso. */
  get moving(): boolean {
    return (
      this.replay.isOn ||
      this.held !== null ||
      this.tongs !== null ||
      this.door.moving ||
      this.gate.moving ||
      this.domeDoor.moving ||
      this.mechanisms.some((mechanism) => mechanism.moving)
    );
  }

  /** Pasa a una nueva versión del documento. Solo rehace lo que ha cambiado. */
  sync(world: WorldDocument): void {
    const previous = this.world;
    this.world = world;
    // Han cambiado o quitado lo que estaba en la prensa: se devuelve.
    if ([...this.inCrusher].some((id) => world.entities[id] !== previous.entities[id]))
      this.returnPressed();
    if (world.simulation !== previous.simulation) {
      this.unlit.clear();
      const { gravity, friction } = rulesOf(world.simulation);
      this.physics.setGravity(gravity);
      this.physics.setFrictionScale(friction);
    }
    if (
      world.entities !== previous.entities ||
      world.connections !== previous.connections ||
      world.running !== previous.running
    ) {
      this.rebuild();
    }
    if (
      world.controls !== previous.controls ||
      world.programs !== previous.programs ||
      world.simulation !== previous.simulation
    ) {
      this.configure();
    }
  }

  /** Aprieta un pulsador, o suelta el que lo estaba. */
  press(id: EntityId | null): void {
    if (id === this.pressed) return;
    this.pressed = id;
    this.configure();
  }

  private get settings(): Settings {
    const { controls, programs } = this.world;
    return {
      controls,
      programs,
      pressed: this.pressed,
      rules: rulesOf(this.world.simulation),
      windAt: this.windAt,
      isBlowing: () => this.airflow > 0,
      vacuumAt: this.vacuumAt,
      isSharp: (id) => {
        const entity = this.world.entities[id];
        return entity !== undefined && getPart(entity.type).type === 'primitive.cone';
      },
    };
  }

  /** La hora y la fecha, si el día pasa solo; si no, las del laboratorio. */
  moment: Partial<Pick<SimulationRules, 'hour' | 'date'>> = {};

  private get weather(): Weather {
    return weatherOf({ ...rulesOf(this.world.simulation), ...this.moment });
  }

  /** m/s a los que sopla el túnel de viento. */
  airflow = 0;
  setAirflow(speed: number): void {
    this.airflow = speed;
  }
  private silhouette: Silhouette | null = null;

  /** Mira la forma de lo que hay en el túnel; devuelve las casillas que ocupa en ese corte. */
  lookInTunnel(
    pieces: readonly EntityRecord[],
    x: number,
    columns: number,
    rows: number,
  ): Uint8Array {
    this.physics.refresh();
    this.silhouette = pieces.length > 0 ? silhouetteOf(this.physics, pieces) : null;
    return profileOf(this.physics, pieces, x, columns, rows);
  }

  /** Lo que marca la balanza del túnel; null si está vacío. */
  tunnelReading(pieces: readonly EntityRecord[]): TunnelReading | null {
    if (!this.silhouette || pieces.length === 0) return null;
    const { air } = rulesOf(this.world.simulation);
    const poseOf = (id: EntityId) => this.poseOf(id) ?? this.world.entities[id]!.transform;
    return tunnelLoad(this.silhouette, pieces, poseOf, this.airflow, air, this.soundSpeed);
  }

  /** Viento en un punto, en m/s: el de fuera, o el que entre por la persiana. */
  private readonly windAt = (point: Vec3): Vec3 => {
    if (isInTube(point)) return ZERO;
    if (this.airflow > 0 && isInTunnel(point)) return [0, 0, this.airflow];
    const { speed, turn } = this.breeze;
    const share = windShare(point, this.door.liftAt(1));
    // Por la persiana solo pasa lo que sopla hacia ella, y dentro sigue recto.
    return zoneAt(point) === 'yard'
      ? windOf(speed * share, turn)
      : windOf(speed * share * Math.max(0, Math.cos(turn)));
  };

  /** s que lleva soplando el viento. */
  private blowing = 0;

  /** El viento que hace ahora fuera; en calma, si no hay aire. */
  get breeze(): Breeze {
    const { air, wind, gusts } = rulesOf(this.world.simulation);
    return breezeAt({ wind: air > 0 ? wind : 0, gusts }, this.blowing);
  }

  private readonly vacuumAt = (point: Vec3): number | null => {
    if (this.tower.air < 0.999 && isInTube(point)) return this.tower.air * ATMOSPHERE;
    for (const apparatus of this.bench.all) {
      if (apparatus instanceof BellJar && apparatus.contains(this.around, point)) {
        return apparatus.pressure;
      }
    }
    return null;
  };

  private configure(): void {
    for (const mechanism of this.mechanisms) mechanism.configure(this.settings);
  }

  setPhase(phase: SimulationPhase): void {
    if (phase === this.currentPhase) return;
    // Un experimento nuevo, una gráfica nueva.
    if (this.currentPhase === 'stopped') {
      this.clearMeters();
      this.bench.reset((id) => !this.isActive(id));
    }
    this.currentPhase = phase;
    if (phase === 'stopped') {
      this.returnPressed();
      this.time = 0;
      this.dropSimulated();
    }
    this.rebuild();
  }

  /** Lo que no está siempre en marcha vuelve a donde se construyó. */
  private dropSimulated(): void {
    for (const mechanism of this.mechanisms) if (!mechanism.plan.live) this.retire(mechanism, true);
    this.mechanisms = this.mechanisms.filter((mechanism) => mechanism.plan.live);
    this.fuel.reset(new Set(this.activeEntities.map(({ id }) => id)));
    // Una pieza puede reaparecer donde ahora está el jugador.
    this.playerMayBeBlocked = true;
  }

  /** Sus piezas vuelven a ser las que se construyeron, también las quemadas. */
  private retire(mechanism: Mechanism, resets = false): void {
    for (const { id } of mechanism.plan.entities) {
      const entity = this.world.entities[id];
      this.fire.forget(id);
      this.fuses.delete(id);
      this.wet.delete(id);
      if (mechanism.gone.has(id)) this.fuel.forget(id);
      this.cuts.forget(id, this.physics);
      this.dummies.forget(id, this.physics);
      this.dents.forget(id);
      if (this.recast(id)) continue;
      // Una placa que se apaga sigue caliente; lo que ardía, o solo se usaba, vuelve como al principio.
      const flammable = entity && burningOf(entity) && !outlivesFire(entity);
      if (resets || !entity || flammable || !canRun(mechanism.plan)) this.heat.forget(id);
    }
    mechanism.dispose();
  }

  /** Devuelve lo simulado a donde se construyó, sin cambiar de fase. */
  restart(): void {
    this.returnPressed();
    for (const rig of this.rigList) rig.reset?.();
    this.clearMeters();
    this.nudged.clear();
    this.delayed.length = 0;
    this.bench.reset();
    this.dropSimulated();
    this.rebuild();
    this.time = 0;
  }

  /**
   * Ajusta los cuerpos al documento y a la fase. Los registros son inmutables, así que basta
   * comparar referencias para conservar lo que no ha cambiado, incluidas las máquinas en marcha.
   */
  private rebuild(): void {
    this.unlit.clear();
    const simulating = this.currentPhase !== 'stopped';
    const existing = new Map(this.mechanisms.map((m) => [m.plan.entities[0]!.id, m]));
    const wanted = planMechanisms(this.world).filter(
      ({ live, entities }) =>
        live || simulating || (existing.get(entities[0]!.id)?.coasting ?? false),
    );
    // Lo que se había golpeado y ya se ha recogido vuelve a ser como las demás.
    const isLive = new Set(
      wanted.flatMap(({ live, entities }) => (live ? entities.map(({ id }) => id) : [])),
    );
    for (const { plan } of this.mechanisms) {
      if (!plan.live) continue;
      for (const { id } of plan.entities) if (!isLive.has(id)) this.nudged.delete(id);
    }
    const active = new Set(wanted.flatMap((plan) => plan.entities.map(({ id }) => id)));

    // Primero se retira lo que sobra, para que nada nuevo choque con ello.
    const kept = wanted.map((plan) => {
      const mechanism = existing.get(plan.entities[0]!.id);
      if (!mechanism || !samePieces(mechanism.plan, plan)) return null;
      existing.delete(plan.entities[0]!.id);
      if (plan.live) mechanism.setPower(this.isNudged(plan) ? 'idle' : 'on');
      else if (mechanism.plan.live) mechanism.setPower('cut');
      mechanism.plan = plan;
      return mechanism;
    });
    for (const mechanism of existing.values()) this.retire(mechanism);
    // Una pieza puede reaparecer donde ahora está el jugador.
    if (existing.size > 0) this.playerMayBeBlocked = true;
    for (const [id, { entity, handle }] of this.statics) {
      if (this.world.entities[id] === entity && !active.has(id)) continue;
      this.physics.removeBody(handle);
      this.statics.delete(id);
    }

    this.mechanisms = wanted.map((plan, i) => {
      const mechanism = kept[i] ?? new Mechanism(this.physics, plan, this.settings, this.fuel);
      const isIdle = plan.live ? this.isNudged(plan) : !this.autoStart;
      if (!kept[i] && isIdle) mechanism.setPower('idle');
      const frozen = !plan.live && this.currentPhase === 'paused';
      if (mechanism.paused !== frozen) mechanism.setFrozen(frozen);
      return mechanism;
    });
    this.mechanismOf.clear();
    for (const mechanism of this.mechanisms) {
      for (const { id } of mechanism.plan.entities) this.mechanismOf.set(id, mechanism);
    }
    this.dropLostGrips();
    if (this.remote !== null && !this.mechanismOf.has(this.remote)) this.remote = null;
    if (this.held && !this.mechanismOf.has(this.held.entity.id)) this.held = null;
    if (this.tongs && !this.mechanismOf.has(this.tongs.entity.id)) this.tongs = null;
    // El coche se ha apagado o ha vuelto a su sitio: quien iba dentro se queda donde estaba.
    if (this.riding !== null && !this.vehicleOf(this.riding)) this.leaveVehicle();
    for (const entity of Object.values(this.world.entities)) {
      if (active.has(entity.id) || this.statics.has(entity.id)) continue;
      const handle = this.physics.addStaticBody([describePart(entity)]);
      this.statics.set(entity.id, { entity, handle });
    }
    // Lo que se acaba de rehacer no sabe que se lleva en la mano, ni que está en la prensa.
    this.stow(this.inHand);
    for (const id of this.inCrusher) this.physics.setPresent(id, false);
  }

  /** Los últimos segundos, para volver a verlos. Mientras se ven, el laboratorio espera. */
  readonly replay = new Replay();
  /** Lo que lleva quieto desde la última vez, y lo que había perdido. */
  private readonly settled = new WeakMap<Mechanism, number>();

  readonly catapult = new Catapult();
  readonly tower: DropTower;
  readonly crusher = new Press();
  readonly rigs: Rigs;
  readonly tesla = new TeslaCoil();
  readonly cannons = new Cannons();
  readonly handGun = new HandGun();
  readonly cloud = new CloudChamber();

  private get rigList(): readonly Rig[] {
    return Object.values(this.rigs);
  }

  /** Lo que ve la bobina de Tesla. Para el rayo, metal es lo que brilla como tal. */
  private get teslaScene(): TeslaScene {
    return {
      eye: this.player.eyeAt(1),
      metals: () =>
        Object.values(this.world.entities).flatMap(({ id, materialId }) => {
          if (getMaterial(materialId).visual.metalness < 0.5 || this.isGone(id)) return [];
          const at = this.poseOf(id)?.position;
          return at ? [{ id, at }] : [];
        }),
    };
  }

  /** Lo que se ha llevado la prensa: no está en su sitio hasta que se devuelve. */
  private readonly inCrusher = new Set<EntityId>();

  /** Lo que hay encima de la bancada de la prensa. */
  get onPress(): readonly EntityId[] {
    return Object.values(this.world.entities)
      .filter((entity) => !this.isGone(entity.id) && isOnPress(centerOf(this.boundsNow(entity))))
      .map(({ id }) => id);
  }

  private boundsNow(entity: EntityRecord): Bounds {
    return boundsOf(getEntityShapes(entity), this.poseOf(entity.id) ?? entity.transform);
  }

  /** Mete esas piezas en la prensa, con las que lleven unidas. Devuelve por qué no, o null. */
  feedPress(ids: readonly EntityId[]): string | null {
    const all = new Set(ids);
    // Por los cables no: llevarían hasta el enchufe.
    const links = Object.values(this.world.connections).filter(({ kind }) => !isLineKind(kind));
    for (let before = 0; before !== all.size;) {
      before = all.size;
      for (const link of links) {
        const joined = linkedPieces(link);
        if (joined.some((id) => all.has(id))) for (const id of joined) all.add(id);
      }
    }
    const entities = [...all]
      .map((id) => this.world.entities[id])
      .filter((one) => one !== undefined);
    if (entities.length === 0) return 'No hay nada que poner.';
    const odd = entities.find(({ type }) => {
      const { ownLook, balloon, celestial } = getPart(type);
      return ownLook || balloon || celestial;
    });
    if (odd) return `${odd.name}: eso no se puede aplastar aquí.`;
    const bounds = unionBounds(entities.map((entity) => this.boundsNow(entity)));
    if (!fitsPress(bounds))
      return 'No cabe debajo del plato: como mucho, 2,6 × 4,7 m y 2,1 de alto.';
    const base: Vec3 = [
      (bounds.min[0] + bounds.max[0]) / 2,
      bounds.min[1],
      (bounds.min[2] + bounds.max[2]) / 2,
    ];
    const pieces = entities.map((entity) => {
      const pose = this.poseOf(entity.id) ?? entity.transform;
      const here = { ...pose, position: add(pose.position, scale(base, -1)) };
      const shapes = getEntityShapes(entity).map((shape) => ({
        ...shape,
        ...compose(here, shape),
      }));
      return { materialId: entity.materialId, shapes };
    });
    const name = entities.length === 1 ? entities[0]!.name : `${entities.length} piezas juntas`;
    this.returnPressed();
    this.crusher.loadOwn({ is: crushableOf(name, pieces, bounds), ids: [...all], pieces });
    for (const { id } of entities) {
      this.inCrusher.add(id);
      this.physics.setPresent(id, false);
      if (this.isActive(id)) this.destroy(id);
    }
    return null;
  }

  /** Lo que se había llevado la prensa vuelve entero a su sitio, si no estaba en marcha. */
  returnPressed(): void {
    if (this.inCrusher.size === 0) return;
    const ids = [...this.inCrusher];
    for (const id of ids) this.physics.setPresent(id, true);
    this.inCrusher.clear();
    this.playerMayBeBlocked = true;
    if (this.crusher.own) this.crusher.load(0);
  }

  /**
   * Saca de la prensa lo que se le había puesto. Devuelve las piezas enteras que hay que apartar para
   * que no queden otra vez debajo del plato, ya en su sitio nuevo.
   */
  takeFromPress(): readonly EntityRecord[] {
    const ids = [...this.inCrusher];
    this.returnPressed();
    // En marcha se dieron por rotas: como nuevas, donde se construyeron.
    const mended = ids.filter((id) => this.isGone(id));
    if (mended.length > 0) {
      const entities = { ...this.world.entities };
      for (const id of mended) entities[id] = { ...entities[id]! };
      this.sync({ ...this.world, entities });
    }
    const left = ids.map((id) => this.world.entities[id]!).filter(Boolean);
    const placed = (one: EntityRecord) => boundsOf(getEntityShapes(one), one.transform);
    if (!left.some((one) => isOnPress(centerOf(placed(one))))) return [];
    const { min, max } = unionBounds(left.map(placed));
    const others = Object.values(this.world.entities)
      .filter((one) => !ids.includes(one.id) && !this.isGone(one.id))
      .map((one) => this.boundsNow(one));
    const shifts = PRESS_OUT.map(([x, y, z]): Vec3 => [
      x - (min[0] + max[0]) / 2,
      y + 0.005 - min[1],
      z - (min[2] + max[2]) / 2,
    ]);
    const isFree = (by: Vec3) =>
      !others.some((other) =>
        ([0, 1, 2] as const).every(
          (axis) =>
            min[axis] + by[axis] < other.max[axis] && max[axis] + by[axis] > other.min[axis],
        ),
      );
    const by = shifts.find(isFree) ?? shifts.at(-1)!;
    return left.map((one) => ({
      ...one,
      transform: { ...one.transform, position: add(one.transform.position, by) },
    }));
  }

  /** Entre el último paso y el siguiente, de 0 a 1: por donde va lo que se dibuja. */
  get blend(): number {
    return this.alpha;
  }

  /** Altura a la que se dibuja el plato de la prensa. */
  get pressHead(): number {
    return this.crusher.headAt(this.alpha);
  }

  /** m a los que se dibuja la cabina del ascensor de la torre. */
  get liftHeight(): number {
    return this.tower.liftAt(this.alpha);
  }

  /** Lo que zumba del escenario: dónde, cuánto de 0 a 1 y a qué tono, en Hz. */
  get hums(): readonly { readonly at: Vec3; readonly level: number; readonly pitch: number }[] {
    const rigs = this.rigList.flatMap((rig) => rig.hums ?? []);
    return [...this.tower.hums, ...this.crusher.hums, ...this.cannons.hums, ...rigs];
  }

  private readonly towerScene: TowerScene = {
    poseOf: (id) => this.mechanismOf.get(id)?.poseOf(id, 1) ?? null,
    isPaused: (id) => this.isPaused(id),
  };

  /** Lleva a quien va en el ascensor, y lo deja al llegar. */
  private rideLift(): void {
    const { tower, player } = this;
    const arrival = tower.takeArrival();
    if (arrival) player.getOff([arrival]);
    else if (tower.isAboard) player.ride(add(tower.riderAt(this.alpha), [0, PLAYER.eyeHeight, 0]));
  }

  /** Lo mismo con quien se lanza con la catapulta. */
  private rideCatapult(): void {
    const { catapult, player } = this;
    const arrival = catapult.takeArrival();
    if (arrival) player.getOff([arrival, add(arrival, [0, 0.3, 0])]);
    else if (catapult.rider)
      player.ride(add(catapult.rider.feetAt(this.alpha), [0, PLAYER.eyeHeight, 0]));
  }

  /** Cómo se ve ahora la catapulta; null si no se ha armado nunca. */
  get catapultPose(): TrebuchetPose | null {
    return this.replay.isOn ? this.replay.catapultPose : this.catapult.poseAt(this.alpha);
  }

  private throwCargo(dt: number): void {
    const { id } = this.catapult;
    if (!this.catapult.isMoving || (id !== null && this.isPaused(id))) return;
    this.catapult.step(dt, this.catapultScene);
  }

  private readonly catapultScene: CatapultScene = {
    gravityOf: () => this.physics.gravity,
    bodyOf: (id) => this.cutScene.bodyOf(id),
    poseOf: (id) => this.mechanismOf.get(id)?.poseOf(id, 1) ?? null,
    throwAt: (id, velocity) => this.dummies.throwAt(id, velocity, this.dummyScene),
    airOf: () => rulesOf(this.world.simulation).air,
    windAt: (point) => this.windAt(point),
    reach: (from, way, most) => {
      const hit = this.physics.castRay(from, way, most);
      return hit && distance(from, hit.point);
    },
  };

  /** Guarda cómo ha quedado todo tras un paso. */
  private record(dt: number): void {
    const { replay, riding } = this;
    replay.tick(dt);
    for (const mechanism of this.mechanisms) {
      const { moving, gone } = mechanism;
      // Parado, basta con cómo se quedó.
      if (!moving && this.settled.get(mechanism) === gone.size) continue;
      if (moving) this.settled.delete(mechanism);
      else this.settled.set(mechanism, gone.size);
      for (const { id, transform } of mechanism.plan.entities) {
        const pose = mechanism.poseOf(id, 1) ?? transform;
        const wheels = this.isVehicle(id) ? (mechanism.vehicleOf(id)?.wheels ?? null) : null;
        replay.keepPiece(id, { pose, gone: this.isGone(id), wheels, dented: this.dents.of(id) });
      }
    }
    for (const [id, frame] of this.dummies.frames(this.world.entities, this.dummyScene))
      replay.keepDummy(id, frame);
    for (const one of this.bench.all) {
      const { id } = one.entity;
      if (one instanceof Gun)
        replay.keepDevice(id, [one.shots, one.flight?.age, one.marks], () =>
          copyOf(one, { flight: one.flight && { ...one.flight } }),
        );
      else if (one instanceof Target)
        replay.keepDevice(id, [one.holes, one.shattered], () => copyOf(one));
      else if (one instanceof Pendulum) replay.keepDevice(id, [one.angle], () => copyOf(one));
    }
    replay.keepCatapult(this.catapult.pose);
    replay.keepPlayer({ eye: this.player.eyeAt(1), riding, standing: this.standing });
  }

  /** Dónde se ve ahora una pieza. */
  poseOf(id: EntityId): Transform | null {
    const seen = this.replay.isOn ? this.replay.poseOf(id) : null;
    if (seen) return seen;
    if (this.held?.entity.id === id) return this.held.pose;
    if (this.tongs?.entity.id === id) return this.tongs.pose;
    const casting = this.casts.get(id);
    const holder = casting?.cup && this.poseOf(casting.cup.id);
    if (holder) return compose(holder, { position: casting.cup!.offset, rotation: IDENTITY });
    if (casting) return casting.body.poseAt(this.alpha);
    const moved = this.mechanismOf.get(id)?.poseOf(id, this.alpha);
    return moved ?? this.world.entities[id]?.transform ?? null;
  }

  motionOf(id: EntityId): Motion {
    return this.mechanismOf.get(id)?.motionOf(id) ?? { speed: 0, spin: 0 };
  }

  /** m/s del sonido con el tiempo que hace; null sin aire. */
  get soundSpeed(): number | null {
    const { air, temperature } = rulesOf(this.world.simulation);
    return air > 0 ? soundSpeed(temperature) : null;
  }

  /** Mach al que va quien viaja en algo; 0 a pie, parado o sin aire. */
  get rideMach(): number {
    const sound = this.soundSpeed;
    if (this.riding === null || sound === null || this.isPaused(this.riding)) return 0;
    return this.motionOf(this.riding).speed / sound;
  }

  /** Lo que va más deprisa que eso, donde se ve. */
  fastMovers(speed: number): Mover[] {
    return this.mechanisms.flatMap((mechanism) => mechanism.fastMovers(speed, this.alpha));
  }

  // ---------- Astronomía ----------
  /** Órbita de un astro que se está moviendo. */
  astroOf(id: EntityId): AstroReading | null {
    return this.mechanismOf.get(id)?.astroOf(id) ?? null;
  }

  /** El cielo que se ve desde un astro en marcha. */
  skyFrom(id: EntityId, watched = false): readonly Sighting[] | null {
    return this.mechanismOf.get(id)?.skyFrom(id, watched) ?? null;
  }

  headingOf(id: EntityId): Vec3 | null {
    return this.mechanismOf.get(id)?.headingOf(id) ?? null;
  }

  /** Tiempo que ha pasado en una mesa de órbitas en marcha. */
  tableOf(id: EntityId): TableReading | null {
    return this.mechanismOf.get(id)?.tableOf(id) ?? null;
  }

  /** Tensión y corriente de una pieza; null si no está conectada o no funciona ahora. */
  readingOf(id: EntityId): ElectricalReading | null {
    return this.mechanismOf.get(id)?.readingOf(id) ?? null;
  }

  /** A que lleva un cable ahora; null si se ha fundido. */
  cableCurrent({ id, a }: ConnectionRecord): number | null {
    const mechanism = this.mechanismOf.get(a);
    return mechanism ? mechanism.cableCurrent(id) : 0;
  }

  /** Tensión de una cuerda que funciona ahora; null si está parada. */
  ropeReading({ id, a }: ConnectionRecord): RopeReading | null {
    return this.mechanismOf.get(a)?.ropeReading(id) ?? null;
  }

  /** Por dónde va una cuerda: la de la simulación, o la construida si está parada. */
  ropeShape(link: ConnectionRecord): RopeShape {
    const live = this.mechanismOf.get(link.a)?.ropeShape(link.id);
    if (live) return live;
    const stops = ropeStops(link, this.world.entities);
    return ropeShape(stops, (id) => this.poseOf(id) ?? IDENTITY_TRANSFORM);
  }

  /** Se ha estropeado desde que su mecanismo está en marcha. Al pararlo, todo vuelve a estar bien. */
  isBroken(id: EntityId): boolean {
    return this.mechanismOf.get(id)?.isBroken(id) ?? false;
  }

  /** Por qué no pueden moverse los mecanismos que están atascados. */
  get jams(): Jam[] {
    return this.mechanisms.flatMap((mechanism) => mechanism.jams);
  }

  /**
   * Arregla una pieza y sus cables sin parar nada. Devuelve los °C a los que está si aún quema
   * demasiado: se volvería a estropear.
   */
  repair(id: EntityId): number | null {
    const entity = this.world.entities[id];
    const celsius = this.heat.coreOf(id) ?? 0;
    if (entity && celsius > (enduranceOf(entity) ?? Infinity)) return celsius;
    if (this.fire.readingOf(id)?.burning) return FLAME;
    this.fire.forget(id);
    this.mechanismOf.get(id)?.repair(id);
    return null;
  }

  /** Las máquinas que se han calentado más de lo que aguantan dejan de funcionar. */
  private scorch(): void {
    for (const id of this.heat.warm) {
      const entity = this.world.entities[id];
      const most = entity && enduranceOf(entity);
      const celsius = this.heat.coreOf(id)!;
      if (most && celsius > most) this.mechanismOf.get(id)?.scorch(id, celsius);
    }
  }

  /** Lo que se ha estropeado desde la última vez que se preguntó. */
  /** Los golpes desde la última vez: para que suenen. */
  takeImpacts(): Impact[] {
    return this.mechanisms.flatMap((mechanism) => mechanism.takeImpacts());
  }

  takeFailures(): Failure[] {
    return this.mechanisms.flatMap((mechanism) => mechanism.takeFailures());
  }

  /** De 0 a 1, o algo más si una lámpara recibe más potencia de la suya. */
  brightnessOf(entity: EntityRecord): number {
    return brightnessOf(entity, this.readingOf(entity.id));
  }

  /** Hasta dónde llega ahora el rayo de un sensor; null si la pieza no tiene. */
  beamOf(entity: EntityRecord): Beam | null {
    const sensor = getPart(entity.type).sensor?.(entity.params);
    if (sensor?.kind !== 'beam') return null;
    return castBeam(this.physics, entity.id, this.poseOf(entity.id) ?? entity.transform, sensor);
  }

  /** Cómo va un aerogenerador; null si no lo es, o está parado. */
  turbineOf(id: EntityId): Turbine | null {
    return this.mechanismOf.get(id)?.turbineOf(id) ?? null;
  }

  /** Pasos que faltan para volver a mirar la luz de cada placa. */
  private readonly unlit = new Map<EntityId, number>();

  /**
   * W/m² que le llegan a cada placa solar, del sol y de las lámparas. Buscar sus sombras lleva muchos
   * rayos: se mira diez veces por segundo, y no a todas en el mismo paso.
   */
  private shine(): void {
    let lamps: LampState[] | null = null;
    for (const mechanism of this.mechanisms) {
      if (mechanism.paused) continue;
      for (const entity of mechanism.plan.entities) {
        const model = getPart(entity.type).electrical?.(entity.params).model;
        if (model?.kind !== 'solar') continue;
        const left = this.unlit.get(entity.id);
        if (left) {
          this.unlit.set(entity.id, left - 1);
          continue;
        }
        // La primera vez, cada una espera algo distinto: así se reparten.
        const wait = left === undefined ? this.unlit.size % LIGHT_STEPS : LIGHT_STEPS - 1;
        this.unlit.set(entity.id, wait);
        lamps ??= findLamps(this);
        const pose = this.poseOf(entity.id)!;
        const materials = (id: EntityId) => this.world.entities[id]?.materialId;
        mechanism.setLight(
          entity.id,
          lightOn(this.physics, entity, pose, this.weather, lamps, materials),
        );
      }
    }
  }

  /** Los rayos de los focos encendidos, también con la simulación parada: así se apunta. */
  get lightPaths(): readonly LightPath[] {
    return this.beams;
  }

  /** Pone los sensores al día con lo que tienen delante. */
  private sense(): void {
    this.beams = traceBeams({
      physics: this.physics,
      entities: Object.values(this.world.entities).filter(({ id }) => !this.isGone(id)),
      poseOf: ({ id, transform }) => this.poseOf(id) ?? transform,
      isOn: (entity) => controlOf(this.world, entity) > 0.5,
    });
    this.shine();
    const sensors = this.mechanisms.flatMap((mechanism) =>
      mechanism.plan.entities.flatMap((entity) => {
        const sensor = getPart(entity.type).sensor?.(entity.params);
        return sensor ? [{ mechanism, entity, sensor }] : [];
      }),
    );
    if (sensors.length === 0) return;
    const lamps = sensors.some(({ sensor }) => sensor.kind === 'light') ? findLamps(this) : [];
    const detects = (entity: EntityRecord, pose: Transform, sensor: Sensor): boolean => {
      switch (sensor.kind) {
        case 'beam':
          return castBeam(this.physics, entity.id, pose, sensor).cut;
        case 'light':
          return isLit(
            this.physics,
            entity.id,
            pose,
            sensor,
            lamps,
            beamLightOn(this.beams, entity.id),
            this.weather,
          );
        case 'mixture': {
          const mixture = this.mixtureBelow(entity.id, toWorld(pose, sensor.origin));
          if (!mixture || mixture.volume <= 0) return false;
          const { temperature, equilibrium } = mixture;
          const value = sensor.measure === 'ph' ? equilibrium.ph : temperature;
          return value >= sensor.threshold;
        }
        case 'level':
          return this.levelOf(entity) >= sensor.threshold;
      }
    };
    for (const { mechanism, entity, sensor } of sensors) {
      const pose = this.poseOf(entity.id)!;
      mechanism.setDetecting(entity.id, detects(entity, pose, sensor));
    }
  }

  /** Parte llena de un depósito o un recipiente; parado, la de empezar. */
  levelOf(entity: EntityRecord): number {
    const { id, type, params } = entity;
    const mixture = this.mixtureOf(entity);
    if (mixture) return mixture.level;
    const level = this.mechanismOf.get(id)?.levelOf(id);
    if (level !== undefined && level !== null) return level;
    const model = getPart(type).hydraulic?.(params).model;
    return model?.kind === 'tank' ? model.fill : 0;
  }

  /** Caudal y presión de una pieza con agua que funciona ahora. */
  fluidOf(id: EntityId): HydraulicReading | null {
    return this.mechanismOf.get(id)?.fluidOf(id) ?? null;
  }

  /** rad del cigüeñal de un motor para dibujarlo, entre un paso y el siguiente como lo demás. */
  crankOf(id: EntityId): number {
    const engine = this.engineOf(id);
    if (!engine) return 0;
    const ahead = this.isPaused(id) ? 0 : (this.alpha - 1) * STEP;
    return engine.angle + engine.speed * ahead;
  }

  isPaused(id: EntityId): boolean {
    return this.mechanismOf.get(id)?.paused ?? false;
  }

  vehicleOf(id: EntityId): ReturnType<Mechanism['vehicleOf']> {
    const reading = this.mechanismOf.get(id)?.vehicleOf(id) ?? null;
    const wheels = this.replay.isOn ? this.replay.wheelsOf(id) : null;
    return reading && wheels ? { ...reading, wheels } : reading;
  }

  /** Los motores que mueven un coche. */
  motorsOf(id: EntityId): EntityRecord[] {
    return this.mechanismOf.get(id)?.motorsOf(id) ?? [];
  }

  isVehicle(id: EntityId): boolean {
    const entity = this.world.entities[id];
    return entity !== undefined && getPart(entity.type).vehicle !== undefined;
  }

  /** Las piezas de un coche en marcha pero quieto; null si se mueve o si no es de ninguno. */
  parkedAt(id: EntityId): EntityRecord[] | null {
    const pieces = this.carPiecesOf(id);
    const isMoving = pieces?.some(
      (piece) => Math.abs(this.vehicleOf(piece.id)?.speed ?? 0) > PARKED,
    );
    return isMoving ? null : pieces;
  }

  /**
   * Las piezas de un coche en marcha, donde están ahora, con todo lo que lleva; null si esa pieza no
   * es de ninguno. Con ellas se puede apagar sin que vuelva a donde se construyó.
   */
  carPiecesOf(id: EntityId): EntityRecord[] | null {
    const pieces = this.mechanismOf.get(id)?.plan.entities ?? [];
    if (!pieces.some((piece) => this.vehicleOf(piece.id))) return null;
    return pieces.map((piece) => ({
      ...piece,
      transform: this.poseOf(piece.id) ?? piece.transform,
    }));
  }

  /** Si quien va a pie pisa el suelo. */
  get standing(): boolean {
    return (
      (this.replay.isOn ? this.replay.seen?.standing : null) ??
      (this.player.grounded && !this.catapult.rider?.isFlying)
    );
  }

  get driving(): EntityId | null {
    return this.riding;
  }

  /** Se sube a un coche que ya funciona. Devuelve si ha podido. */
  board(id: EntityId): boolean {
    if (!this.vehicleOf(id)) return false;
    this.switchOn(id);
    this.leaveVehicle();
    this.riding = id;
    this.chrono.reset();
    this.leap.reset();
    this.player.ride(this.seat!.position);
    return true;
  }

  /** Lo que va encima sin sujetar se suelta con ella: si no, la frenaría como una pared. */
  private loosenLoad(id: EntityId): void {
    const pose = this.poseOf(id);
    if (!pose) return;
    const size = this.world.entities[id]!.params.size ?? 1;
    for (const piece of Object.values(this.world.entities)) {
      if (piece.anchored || this.isActive(piece.id)) continue;
      const [x, y, z] = subtract(piece.transform.position, pose.position);
      const isOn = Math.abs(x) < size * 0.5 && Math.abs(z) < size && y > 0 && y < 2.5;
      if (isOn) this.wake(piece.id);
    }
  }

  /** s que faltan para volver a mirar qué hay encima de cada mesa vibratoria. */
  private readonly looks = new Map<EntityId, number>();
  /**
   * Una mesa que tiembla sacude lo que lleva encima, también lo que se apoya en otra cosa. Si solo se ha
   * puesto en marcha ella, lo demás aún no estaba en uso y se quedaría quieto en el aire.
   */
  private loosenPile(id: EntityId, dt: number): void {
    const left = (this.looks.get(id) ?? 0) - dt;
    this.looks.set(id, left > 0 ? left : LOOKS);
    if (left > 0) return;
    const table = this.world.entities[id];
    if (!table) return;
    const waiting = Object.values(this.world.entities).filter(
      (piece) => !piece.anchored && !this.isActive(piece.id) && !this.isGone(piece.id),
    );
    if (waiting.length === 0) return;
    // La mesa ya se mueve: se mira dónde estaba.
    const pile = [padded(boundsOf(getEntityShapes(table), table.transform), TOUCHES)];
    const rest = new Map(waiting.map((piece) => [piece, this.boundsNow(piece)] as const));
    for (const under of pile)
      for (const [piece, bounds] of rest) {
        if (bounds.min[1] < under.min[1] || !boundsOverlap(under, bounds)) continue;
        rest.delete(piece);
        pile.push(padded(bounds, TOUCHES));
        this.wake(piece.id);
      }
  }

  /** Algo que solo se había golpeado empieza a usarse de verdad. */
  private switchOn(id: EntityId): void {
    const mechanism = this.mechanismOf.get(id);
    if (!mechanism || !this.isNudged(mechanism.plan)) return;
    for (const piece of mechanism.plan.entities) this.nudged.delete(piece.id);
    mechanism.setPower('on');
  }

  /** Enciende los cohetes de una vagoneta sin nadie. Devuelve si ha podido. */
  launch(id: EntityId): boolean {
    this.switchOn(id);
    this.loosenLoad(id);
    return this.mechanismOf.get(id)?.launch(id) ?? false;
  }

  /** Cómo va la prueba de una vagoneta; null si no está en uso. */
  sledOf(id: EntityId): SledReading | null {
    return this.mechanismOf.get(id)?.sledOf(id) ?? null;
  }

  leaveVehicle(): void {
    const seat = this.seat;
    if (this.riding === null) return;
    this.mechanismOf.get(this.riding)?.drive(this.riding, null);
    this.riding = null;
    if (!seat) return this.player.getOff([]);
    const beside = ([x, z]: readonly [number, number]): Vec3 => {
      const [px, y, pz] = add(seat.position, rotate(seat.rotation, [x, 0, z]));
      const floor = this.physics.castRay([px, y, pz], DOWN, FLOOR_REACH, {})?.point[1];
      return [px, floor ?? y - PLAYER.eyeHeight, pz];
    };
    this.player.getOff(EXITS.map(beside));
  }

  /** Lleva al jugador a la entrada de la nave, o a otro sitio. Si iba en un coche, el coche se queda. */
  returnToStart(place?: Vec3): void {
    this.releaseRemote();
    this.leaveVehicle();
    this.putBack();
    this.catapult.leave();
    this.player.respawn(place);
    this.playerMayBeBlocked = true;
  }

  /** En lo que va el jugador, ahora o en la repetición. */
  private get rider(): EntityId | null {
    const seen = this.replay.isOn ? this.replay.seen : null;
    return seen ? seen.riding : this.riding;
  }

  /** Los ojos de quien conduce y hacia dónde mira el coche; null a pie. */
  get seat(): Transform | null {
    if (this.rigs.centrifuge.isAboard) return this.rigs.centrifuge.seatAt(this.alpha);
    const { rider } = this;
    const entity = rider === null ? undefined : this.world.entities[rider];
    if (!entity || !this.vehicleOf(entity.id)) return null;
    const pose = this.poseOf(entity.id)!;
    const { seat } = getPart(entity.type).vehicle!(entity.params);
    return { position: toWorld(pose, seat), rotation: pose.rotation };
  }

  /** El coche del que tira el cable de la pista de choques. */
  private towed: Tow | null = null;

  /** Tira de un vehículo por +Z hasta esa velocidad, en m/s, y lo suelta al chocar, o en `to`. */
  startTow(id: EntityId, speed: number, to: number): void {
    const pose = this.poseOf(id);
    if (!pose) return;
    const [x, , z] = pose.position;
    // Llega a esa velocidad a los dos tercios del camino, y sin prisa si va despacio.
    const gain = Math.max(PULLS, speed ** 2 / (1.33 * Math.max(1, to - z)));
    this.towed = { id, speed, to, x, gain, now: 0 };
  }

  get isTowing(): boolean {
    return this.towed !== null;
  }

  private tow(dt: number): void {
    const { towed } = this;
    if (!towed) return;
    const body = this.mechanismOf.get(towed.id)?.bodyOf(towed.id);
    const pose = this.poseOf(towed.id);
    // Aún no ha despertado: el cable espera.
    if (!this.world.entities[towed.id] || !pose || pose.position[2] >= towed.to) {
      this.towed = null;
      return;
    }
    if (!body || body.isFrozen) return;
    if (this.dents.isCrushing(towed.id)) {
      this.towed = null;
      return;
    }
    const [vx, , vz] = body.velocity;
    // Se ha dado contra algo: el cable se suelta.
    if (vz < towed.now - Math.max(0.8, towed.now * 0.2)) {
      this.towed = null;
      return;
    }
    towed.now = Math.min(towed.speed, towed.now + towed.gain * dt);
    // El carril no lo deja irse a los lados.
    const aside = (towed.x - pose.position[0]) * 2;
    body.addVelocity([aside - vx, 0, towed.now - vz], ZERO);
  }

  /** s que hace que se hinchó el airbag de un maniquí; null si no lleva, o si no ha chocado. */
  bagOf({ id, params }: EntityRecord): number | null {
    if (!params.airbag) return null;
    const seen = this.replay.isOn ? this.replay.dummyOf(id) : null;
    return seen ? seen.now.bag : this.dummies.bagOf(id);
  }

  /** Va sujeto a otra pieza: lleva puesto el cinturón. */
  isBelted(id: EntityId): boolean {
    const seen = this.replay.isOn ? this.replay.dummyOf(id) : null;
    return seen ? seen.now.isBelted : this.dummyScene.isStrapped(id);
  }

  /** El cinturón de un maniquí se ha roto. */
  isBeltSnapped(id: EntityId): boolean {
    const seen = this.replay.isOn ? this.replay.dummyOf(id) : null;
    return seen ? seen.now.isSnapped : this.dummies.isSnapped(id);
  }

  /** Lo que notó un maniquí en su último choque, y con qué lo notó. */
  crashOf(id: EntityId): CrashRecord | null {
    return this.dummies.crashOf(id);
  }

  /** En el asiento de quien conduce hay un maniquí: ocupa su sitio. */
  get isSeatTaken(): boolean {
    const { seat, rider } = this;
    if (!seat || rider === null) return false;
    return (this.mechanismOf.get(rider)?.plan.entities ?? []).some(
      (piece) =>
        isDummy(piece) &&
        piece.params.posture === 1 &&
        distance((this.poseOf(piece.id) ?? piece.transform).position, seat.position) < TAKEN_SEAT,
    );
  }

  /** Combustible y potencia de un motor de combustión que funciona ahora. */
  engineOf(id: EntityId): EngineReading | null {
    return this.mechanismOf.get(id)?.engineOf(id) ?? null;
  }

  /** rad que ha girado el ventilador de un motor a reacción. */
  fanOf(id: EntityId): number {
    return this.mechanismOf.get(id)?.fanOf(id) ?? 0;
  }

  /** Lo que le queda y lo que empuja un cohete que funciona ahora. */
  rocketOf(id: EntityId): RocketReading | null {
    return this.mechanismOf.get(id)?.rocketOf(id) ?? null;
  }

  /** La controladora del dron que se pilota con el mando. */
  get piloting(): EntityId | null {
    return this.remote;
  }

  /** Las manos ocupadas con un volante o un mando. */
  get atControls(): boolean {
    return this.riding !== null || this.remote !== null;
  }

  /** Coge el mando de un dron en marcha. Devuelve si ha podido. */
  takeRemote(id: EntityId): boolean {
    if (!this.pilot(id, null)) return false;
    this.leaveVehicle();
    this.releaseRemote();
    this.remote = id;
    return true;
  }

  /** El dron se posa solo. */
  releaseRemote(): void {
    if (this.remote !== null) this.pilot(this.remote, null);
    this.remote = null;
  }

  /** Las piezas del mecanismo de un dron, para accionarlas o para no chocar la vista con ellas. */
  piecesWith(id: EntityId): readonly EntityRecord[] {
    return this.mechanismOf.get(id)?.plan.entities ?? [];
  }

  /** Quien pilota un dron; null al soltar el mando. */
  pilot(id: EntityId, command: FlightCommand | null): boolean {
    return this.mechanismOf.get(id)?.pilot(id, command) ?? false;
  }

  /** null si no es la controladora de un dron en marcha. */
  droneOf(id: EntityId): DroneReading | null {
    return this.mechanismOf.get(id)?.droneOf(id) ?? null;
  }

  /** La controladora del dron del que forma parte una pieza en marcha. */
  droneAround(id: EntityId): EntityId | null {
    return this.mechanismOf.get(id)?.droneAround(id) ?? null;
  }

  /** Lo deprisa que gira una hélice; null si no lo es. */
  bladesOf(id: EntityId): ReturnType<Mechanism['bladesOf']> {
    return this.mechanismOf.get(id)?.bladesOf(id) ?? null;
  }

  /** Lo que ha girado una hélice, en rad. */
  bladeAngleOf(id: EntityId): number {
    return this.mechanismOf.get(id)?.bladeAngleOf(id) ?? 0;
  }

  /** Cómo está un paracaídas que funciona ahora. */
  parachuteOf(id: EntityId): ParachuteReading | null {
    return this.mechanismOf.get(id)?.parachuteOf(id) ?? null;
  }

  /** Gasolina que hay ahora en una pieza; null si no lleva. */
  fuelOf(entity: EntityRecord): Readonly<FuelTank> | null {
    return this.fuel.tankOf(entity);
  }

  /**
   * Llena un depósito a mano. Un bidón se llena del todo; un motor, de los bidones que tenga al
   * alcance. Devuelve los litros que han entrado.
   */
  refuel(id: EntityId): number {
    const entity = this.world.entities[id];
    const tank = entity && this.fuel.tankOf(entity);
    if (!tank) return 0;
    const before = tank.litres;
    if (!getPart(entity.type).engine) tank.litres = tank.capacity;
    else {
      const here = this.poseOf(id)!.position;
      const away = (other: EntityRecord) => distance(here, this.poseOf(other.id)!.position);
      const cans = Object.values(this.world.entities)
        .filter((other) => !getPart(other.type).engine && getPart(other.type).fuel)
        .filter((other) => away(other) <= REFUEL_REACH)
        .sort((a, b) => away(a) - away(b));
      for (const can of cans) pour(this.fuel.tankOf(can)!, tank);
    }
    return tank.litres - before;
  }

  /** rad/s de lo que lleva en el eje un motor: él mismo suele estar quieto. */
  outputSpin(id: EntityId): number {
    return this.mechanismOf.get(id)?.outputSpin(id) ?? 0;
  }

  /** m³/s que lleva ahora una tubería, de `a` a `b`. */
  pipeFlow({ id, a }: ConnectionRecord): number {
    return this.mechanismOf.get(a)?.pipeFlow(id) ?? 0;
  }

  /** Lo que contiene un recipiente; parado, lo de empezar. null si no es un recipiente. */
  mixtureOf(entity: EntityRecord): Mixture | null {
    return this.mechanismOf.get(entity.id)?.mixtureOf(entity.id) ?? initialMixture(entity);
  }

  /** Lo que hay en el recipiente que está justo debajo de un punto de una pieza. */
  private mixtureBelow(id: EntityId, from: Vec3): Mixture | null {
    const hit = this.physics.castRay(from, DOWN, PICK_DISTANCE, { ignored: new Set([id]) });
    const entity = this.entered(hit);
    return entity ? this.mixtureOf(entity) : null;
  }

  /** Recipiente en el que ha entrado algo que cae; null si ha dado en otra cosa o en su pared. */
  private entered(hit: RayHit | null): EntityRecord | null {
    const entity = hit?.tag ? this.world.entities[hit.tag] : undefined;
    const pose = entity && this.poseOf(entity.id);
    return entity && pose && isInside(entity, pose, hit!.point) ? entity : null;
  }

  /** Las placas calientan el recipiente que tienen encima, aunque sea de otro mecanismo. */
  private heatVessels(dt: number): void {
    this.sinks.clear();
    for (const mechanism of this.mechanisms) {
      if (mechanism.paused) continue;
      for (const { id, type, params } of mechanism.plan.entities) {
        const model = getPart(type).chemical?.(params);
        const reading = model?.kind === 'heater' ? mechanism.readingOf(id) : null;
        if (model?.kind !== 'heater' || !reading) continue;
        const pose = this.poseOf(id)!;
        const up = rotate(pose.rotation, [0, 1, 0]);
        const ignored = new Set([id]);
        const hit = this.physics.castRay(toWorld(pose, model.top), up, TOUCHING, { ignored });
        if (!hit?.tag || hit.tag === this.held?.entity.id) continue;
        // A lo demás le llega el calor por contacto.
        if (!this.isWet(this.world.entities[hit.tag]!)) continue;
        this.stir(hit.tag);
        const watts = reading.voltage * reading.current;
        this.mechanismOf.get(hit.tag)?.heat(hit.tag, watts * dt);
        this.sinks.set(id, this.mixtureOf(this.world.entities[hit.tag]!)!.temperature);
      }
    }
  }

  /** Chorros que caen ahora, hasta lo primero que encuentran. */
  get jets(): FallingJet[] {
    return this.mechanisms.flatMap((mechanism) =>
      [
        ...mechanism.jets.map((jet) => ({ ...jet, portion: waterPortion(jet.flow * 1000 * STEP) })),
        ...this.tippedFrom(mechanism).map((jet) => ({
          ...jet,
          flow: jet.portion.volume / 1000 / STEP,
        })),
        ...mechanism.poured.map((jet) => ({ ...jet, flow: jet.portion.volume / 1000 / STEP })),
      ].map(({ id, point, flow, portion }) => {
        const from = toWorld(this.poseOf(id)!, point);
        const ignored = new Set([id]);
        const hit = this.physics.castRay(from, DOWN, PICK_DISTANCE, { ignored, people: true });
        const length = hit ? from[1] - hit.point[1] : PICK_DISTANCE;
        // Lo que se vierte a mano se ha llevado antes sobre la boca.
        const aimed = this.held?.entity.id === id ? this.held.target : null;
        const target = aimed ?? this.entered(hit)?.id ?? null;
        return { id, from, flow, length, portion, target, hits: hit?.tag ?? null };
      }),
    );
  }

  // ---------- Fuego, globos y explosiones ----------
  /** Coge una pieza como herramienta, o la devuelve a su sitio con null. */
  stow(id: string | null): void {
    if (this.inHand) this.physics.setPresent(this.inHand, true);
    this.inHand = id !== null && this.world.entities[id] ? id : null;
    if (this.inHand) this.physics.setPresent(this.inHand, false);
  }

  /** Falta alguna pieza de su sitio porque se lleva en la mano. */
  get stowed(): boolean {
    return this.inHand !== null || this.inCrusher.size > 0;
  }

  /** Se ha quemado, roto o reventado, o se lleva en la mano: ya no está. */
  isGone(id: EntityId): boolean {
    const seen = this.replay.isOn ? this.replay.isGone(id) : null;
    if (seen !== null) return seen;
    if (id === this.inHand || this.inCrusher.has(id)) return true;
    const mechanism = this.mechanismOf.get(id);
    if (!mechanism || this.casts.has(id)) return false;
    return mechanism.gone.has(id) || mechanism.isAstray(id);
  }

  /** Cómo se está quemando una pieza; null si está intacta. */
  burnOf(id: EntityId): BurnReading | null {
    return this.fire.readingOf(id);
  }

  /** Lo hinchado que está un globo que funciona ahora; null si no lo es o ha reventado. */
  balloonOf(id: EntityId): BalloonReading | null {
    return this.mechanismOf.get(id)?.balloonOf(id) ?? null;
  }

  /** Cómo está un globo, también sin usar, y los kg que levanta; null si no lo es. */
  liftedBy(entity: EntityRecord): (BalloonReading & { readonly lifts: number }) | null {
    const model = getPart(entity.type).balloon?.(entity.params);
    if (!model || this.isGone(entity.id)) return null;
    const { air, temperature } = rulesOf(this.world.simulation);
    const balloon =
      this.mechanismOf.get(entity.id)?.balloonAt(entity.id) ?? new Balloon(model, temperature);
    return { ...balloon.reading, lifts: balloon.lift(air) - getEntityMass(entity) };
  }

  /** Adónde llega el primer rayo de un láser, y hasta qué temperatura calienta lo que toca. */
  laserOf(id: EntityId) {
    const paths = this.beams.filter(({ source, power }) => source === id && power > 0);
    const [first] = paths;
    if (!first) return null;
    const target = first.end === null ? undefined : this.world.entities[first.end];
    const { temperature } = rulesOf(this.world.simulation);
    const celsius = target && temperature + riseFrom(target, first);
    const { length, spot, power } = first;
    return {
      length,
      spot,
      power,
      target: target?.name ?? null,
      celsius: target ? Math.min(celsius!, thermalOf(target.materialId).limit) : null,
    };
  }

  /** Lo que ha estallado o se ha roto desde la última vez que se preguntó. */
  takeBangs(): Bang[] {
    if (this.replay.isOn) return this.replay.takeBangs();
    const { bangs } = this;
    this.bangs = [];
    this.replay.keepBangs(bangs);
    return bangs;
  }

  /** Mientras se construye con todo parado, los láseres apuntan pero no queman. */
  protect(safe: boolean): void {
    this.safe = safe;
  }

  /** Las que ya no están. */
  get lost(): EntityId[] {
    return this.mechanisms.flatMap(({ gone }) => [...gone].filter((id) => !this.hasMelted(id)));
  }

  /** Lo que ha perdido alguna pieza, o está cortado o soldado con una llama, vuelve a como se construyó. */
  restoreLost(): void {
    const isWhole = ({ gone, plan }: Mechanism) =>
      [...gone].every((id) => this.hasMelted(id)) &&
      plan.entities.every(({ id }) => !this.cuts.hasChanged(id) && !this.dummies.hasChanged(id));
    for (const mechanism of this.mechanisms) {
      if (isWhole(mechanism)) continue;
      this.retire(mechanism);
    }
    this.mechanisms = this.mechanisms.filter(isWhole);
    this.playerMayBeBlocked = true;
    this.rebuild();
  }

  private bang(
    kind: Bang['kind'],
    id: EntityId,
    energy = 0,
    more: Partial<Pick<Bang, 'metal' | 'size' | 'water'>> = {},
  ): void {
    const entity = this.world.entities[id]!;
    const pose = this.poseOf(id) ?? entity.transform;
    const { min, max } = boundsOf(getEntityShapes(entity));
    const size = Math.max(...max.map((n, i) => n - min[i]!)) / 2;
    this.bangs.push({ kind, id, point: pose.position, energy, size, ...more });
  }

  private destroy(id: EntityId): void {
    if (this.held?.entity.id === id) this.putBack();
    if (this.tongs?.entity.id === id) this.tongs = null;
    this.mechanismOf.get(id)?.destroy(id);
  }

  /** Revienta un globo. `lit`: con fuego o con chispa, su hidrógeno explota. */
  private pop(id: EntityId, lit: boolean): void {
    const balloon = this.balloonOf(id);
    if (!balloon) return;
    const hasAir = rulesOf(this.world.simulation).air > 0.05;
    const energy = lit && hasAir ? balloon.hydrogen * HYDROGEN_HEAT * PUFF : 0;
    const isBlast = energy > 0.05;
    this.bang(isBlast ? 'hydrogen' : 'pop', id, energy);
    const { position } = this.poseOf(id)!;
    this.destroy(id);
    if (isBlast) this.explode(position, energy);
  }

  /** s que aguanta ardiendo un bidón, o el depósito de un motor; null si no lo es, o si está seco. */
  private fuseOf(entity: EntityRecord): number | null {
    const tank = this.fuel.tankOf(entity);
    if (!tank || tank.litres <= 0) return null;
    return tank.litres < tank.capacity * DREGS ? 0 : HOLDS;
  }

  /**
   * Un bidón que revienta. Con gasolina, la echa ardiendo en una bola de fuego; con solo unos
   * restos está lleno de vapor mezclado con aire, y lo que hace es explotar. A un motor solo le
   * revienta el depósito: se queda en su sitio, averiado.
   */
  private burst(entity: EntityRecord, water = false): void {
    const { id } = entity;
    const tank = this.fuel.tankOf(entity)!;
    const isVapour = this.fuseOf(entity) === 0;
    const energy = tank.capacity * (isVapour ? VAPOUR_HEAT : PRESSURE);
    const radius = isVapour
      ? Math.cbrt((3 * tank.capacity * SWELLS) / 1000 / (4 * Math.PI))
      : FIREBALL * Math.cbrt(tank.litres * PETROL_DENSITY * SPRAYED);
    const { position } = this.poseOf(id)!;
    this.bang('petrol', id, energy, { size: radius, water });
    tank.litres = 0;
    if (getPart(entity.type).engine) this.mechanismOf.get(id)?.spoil(id);
    else this.destroy(id);
    this.fireballs.push({ source: id, from: position, radius, left: FIREBALL_LASTS });
    this.explode(position, energy, id);
  }

  /** Lo que está dentro de una bola de fuego, sin nada que lo tape, o en el chorro de un cohete. */
  private engulfed(dt: number): ReadonlySet<EntityId> {
    const caught = new Set<EntityId>(this.blasted);
    for (const ball of this.fireballs) {
      ball.left -= dt;
      const ignored = new Set([ball.source]);
      for (const entity of Object.values(this.world.entities)) {
        const { id } = entity;
        if (id === ball.source || this.isGone(id)) continue;
        if (!(burningOf(entity) || getPart(entity.type).rocket)) continue;
        const { position } = this.poseOf(id) ?? entity.transform;
        const away = distance(ball.from, position);
        if (away > ball.radius) continue;
        const along = scale(subtract(position, ball.from), 1 / Math.max(away, 1e-6));
        const hit = away > 1e-3 ? this.physics.castRay(ball.from, along, away, { ignored }) : null;
        if (!hit || hit.tag === id) caught.add(id);
      }
    }
    this.fireballs = this.fireballs.filter(({ left }) => left > 0);
    return caught;
  }

  /** Un cohete se enciende si el fuego entra por su tobera, o si se calienta entero. */
  private lightRockets(dt: number, engulfed: ReadonlySet<EntityId>): void {
    if (this.safe) return;
    let fires: Bounds[] | null = null;
    for (const entity of Object.values(this.world.entities)) {
      const { id } = entity;
      const model = getPart(entity.type).rocket?.(entity.params);
      if (!model || model.fan || this.isGone(id)) continue;
      const pose = this.poseOf(id) ?? entity.transform;
      const mouth = toWorld(pose, [0, model.nozzle, 0]);
      const isAt = (point: Vec3, wide: number) =>
        distance(point, mouth) < model.radius * 1.5 + wide;
      fires ??= Object.values(this.world.entities)
        .filter((other) => this.fire.readingOf(other.id)?.burning && !this.isGone(other.id))
        .map((other) => boundsOf(getEntityShapes(other), this.poseOf(other.id) ?? other.transform));
      const box: Bounds = {
        min: subtract(mouth, [model.radius, model.radius, model.radius]),
        max: add(mouth, [model.radius, model.radius, model.radius]),
      };
      const isLicked =
        [...this.flames.values()].some((flame) =>
          isAt(add(flame.from, scale(flame.along, flame.length)), flame.model.radius),
        ) ||
        fires.some((fire) => isBeside(fire, box)) ||
        ((this.heat.peakOf(id) ?? 0) > PROPELLANT &&
          this.beams.some(
            ({ end, points, power }) => end === id && power > 0 && isAt(points.at(-1)!, 0),
          ));
      const since = isLicked ? (this.fuses.get(id) ?? 0) + dt : 0;
      this.fuses.set(id, since);
      const isHot = (this.heat.coreOf(id) ?? 0) > PROPELLANT;
      if (since <= CATCHES && !isHot && !engulfed.has(id)) continue;
      const mechanism = this.mechanismOf.get(id);
      if (!mechanism) this.stirred.add(id);
      else if (!mechanism.paused && mechanism.lightRocket(id)) this.bang('rocket', id);
    }
  }

  // ---------- Maniquíes de gel ----------
  private readonly dummies = new Dummies();

  private get dummyScene(): DummyScene {
    const { cutScene } = this;
    return {
      physics: this.physics,
      world: this.world,
      poseOf: ({ id, transform }) => this.mechanismOf.get(id)?.poseOf(id, 1) ?? transform,
      bodyOf: cutScene.bodyOf,
      reshape: (id, shapes, density) => this.mechanismOf.get(id)?.reshape(id, shapes, density),
      isGone: (id) => this.isGone(id),
      wake: (id) => {
        if (this.mechanismOf.has(id)) return true;
        this.wake(id);
        return false;
      },
      destroy: cutScene.destroy,
      isShielded: (from, to) => this.isShielded(from, to),
      airAt: (point) => ({
        density:
          rulesOf(this.world.simulation).air * ((this.vacuumAt(point) ?? ATMOSPHERE) / ATMOSPHERE),
        wind: this.windAt(point),
      }),
      isStrapped: (id) =>
        Object.values(this.world.connections).some(({ a, b }) => a === id || b === id),
      contactsOf: (id) => {
        const handle = this.mechanismOf.get(id)?.solidOf(id);
        if (handle === null || handle === undefined) return [];
        return this.physics.contactsOf(handle).filter(({ tag }) => tag === id);
      },
    };
  }

  private readonly dents = new Dents();
  private get dentScene(): DentScene {
    return {
      physics: this.physics,
      cars: this.mechanisms.flatMap(({ plan, paused, gone }) => {
        const cars = paused
          ? []
          : plan.entities.filter(({ id }) => this.isVehicle(id) && !gone.has(id));
        if (cars.length === 0) return [];
        const own = new Set<string>(plan.entities.map(({ id }) => id));
        return cars.map((entity) => ({ entity, own }));
      }),
      bodyOf: (id) => this.mechanismOf.get(id)?.bodyOf(id) ?? null,
      poseOf: (id) => this.mechanismOf.get(id)!.poseOf(id, 1)!,
      reshape: (id, shapes, density) => this.mechanismOf.get(id)?.reshape(id, shapes, density),
    };
  }

  /** Lo que se ha hundido cada extremo de un coche; null si está entero. */
  dentOf(id: EntityId): Dented | null {
    return this.replay.isOn ? this.replay.dentOf(id) : this.dents.of(id);
  }

  /** Los trozos de un maniquí, y dónde se ve cada uno. */
  lumpsOf(id: EntityId): readonly Lump[] {
    const seen = this.replay.isOn ? this.replay.dummyOf(id) : null;
    if (seen) return seen.now.lumps;
    return this.dummies.lumpsOf(id);
  }

  lumpPose(lump: Lump, entity: EntityRecord, part?: number): Transform {
    const own = this.poseOf(entity.id) ?? entity.transform;
    const seen = this.replay.isOn ? this.replay.dummyOf(entity.id) : null;
    if (seen) {
      const now = seen.now.poses.get(lump)?.[part ?? lump.trunk];
      if (!now) return own;
      return between(now, seen.next.poses.get(lump)?.[part ?? lump.trunk] ?? now, seen.share);
    }
    return this.dummies.poseOf(lump, own, this.alpha, part);
  }

  /** Dónde arde cada maniquí, para que dé luz. */
  dummyFires(): Vec3[] {
    return this.dummies.fires(this.dummyScene);
  }

  /** El gel que ha saltado desde la última vez. */
  takeSplashes(): Splash[] {
    if (this.replay.isOn) return this.replay.takeSplashes();
    const splashes = this.dummies.takeSplashes();
    this.replay.keepSplashes(splashes);
    return splashes;
  }

  /** Lo que quema y tienen al lado los maniquíes: lo que arde, lo muy caliente y las bolas de fuego. */
  private hots(): Hot[] {
    const found: Hot[] = [];
    for (const entity of Object.values(this.world.entities)) {
      const { id } = entity;
      if (isDummy(entity) || this.isGone(id) || furnaceOf(entity)) continue;
      const isLit = this.fire.readingOf(id)?.burning === true;
      const celsius = isLit ? FLAME : (this.heat.coreOf(id) ?? 0);
      if (celsius < 60) continue;
      const { min, max } = grown(
        boundsOf(this.shapesOf(entity), this.poseOf(id) ?? entity.transform),
        isLit ? 0.06 : 0.012,
      );
      // Las llamas suben: por arriba llegan más lejos.
      const top = max[1] + (isLit ? 0.2 : 0);
      const isNear = ([x, y, z]: Vec3) =>
        x > min[0] && x < max[0] && y > min[1] && y < top && z > min[2] && z < max[2];
      found.push({ isNear, celsius });
    }
    for (const { from, radius } of this.fireballs)
      found.push({ isNear: (at) => distance(at, from) < radius, celsius: FIREBALL_CELSIUS });
    return found;
  }

  /** kJ que empujan, desde un punto: todo depende de lo cerca que esté cada cosa. */
  private explode(from: Vec3, energy: number, source?: EntityId, air = 1): void {
    const wave = air * waveOf(energy);
    // Suelos, paredes y techos la paran: lo de otra planta o de otra sala ni se entera.
    const impulseAt = (to: Vec3) => {
      const strength = wave / Math.max(distance(from, to), CLOSEST);
      return strength > 0 && !this.isShielded(from, to) ? strength : 0;
    };
    for (const mechanism of this.mechanisms) mechanism.shove(from, impulseAt);
    this.dummies.blast(from, (away) => air * peakAt(energy, away), impulseAt, this.dummyScene);
    for (const entity of Object.values(this.world.entities)) {
      const { id } = entity;
      if (id === source || this.isGone(id) || !this.isActive(id) || this.isPaused(id)) continue;
      const to = this.poseOf(id)!.position;
      const strength = impulseAt(to);
      if (strength === 0) continue;
      if (getPart(entity.type).balloon) {
        if (strength > POPS) this.pop(id, true);
      } else if (isBrokenBy(entity, strength, air * peakAt(energy, distance(from, to)))) {
        this.shatter(id);
      }
    }
  }

  /** Hay algo del edificio entre dos puntos. Las piezas del jugador no cuentan. */
  private isShielded(from: Vec3, to: Vec3): boolean {
    const away = distance(from, to);
    if (away < 1e-3) return false;
    const pieces = new Set<string>(Object.keys(this.world.entities));
    const along = scale(subtract(to, from), 1 / away);
    // Un brazo del maniquí por delante no le hace de escudo.
    const hit = this.physics.castRay(from, along, away, { ignored: pieces, fixed: true });
    return hit !== null && hit.tag === null;
  }

  /** Lo que aún no está en uso, hay que despertarlo antes de empujarlo: se hace en cuanto se mueve. */
  private readonly delayed: { left: number; ready: () => boolean; run: () => void }[] = [];

  /** Lo que se ha puesto en uso solo porque lo han golpeado: se mueve, pero no se enciende. */
  private readonly nudged = new Set<EntityId>();
  private readonly isNudged = ({ entities }: MechanismPlan) =>
    entities.some(({ id }) => this.nudged.has(id));

  private wake(id: EntityId): void {
    if (this.isActive(id) || this.safe) return;
    this.stirred.add(id);
    this.nudged.add(id);
  }

  /** Lo que esperaba a que algo se pusiera en uso. */
  private catchUp(dt: number): void {
    for (const one of this.delayed.splice(0)) {
      one.left -= dt;
      if (one.ready() || one.left <= 0) one.run();
      else this.delayed.push(one);
    }
  }

  /** Un golpe en un punto de una pieza, de N·s. */
  private strike(id: EntityId, point: Vec3, impulse: Vec3, breaks: boolean): void {
    const entity = this.world.entities[id];
    if (!entity || this.isGone(id) || this.isPaused(id)) return;
    this.wake(id);
    const run = () => {
      if (this.safe || this.isGone(id) || !this.isActive(id)) return;
      if (getPart(entity.type).balloon) return this.pop(id, false);
      if (breaks) return this.shatter(id);
      const body = this.mechanismOf.get(id)?.bodyOf(id);
      if (!body) return;
      const twist = cross(subtract(point, body.center), impulse);
      const size = Math.hypot(...twist);
      const axis = scale(twist, 1 / Math.max(size, 1e-9));
      const spin = size > 1e-9 ? size / body.inertiaAround(axis, body.center) : 0;
      body.addVelocity(scale(impulse, body.inverseMass), scale(axis, Math.min(spin, FASTEST_SPIN)));
    };
    this.delayed.push({ left: WAKES, ready: () => this.isActive(id), run });
  }

  /** Una carga de ensayo: también mueve lo que está quieto a su alrededor. */
  private setOff(id: EntityId, joules: number): void {
    const energy = joules / 1000;
    const from = this.poseOf(id)!.position;
    const air = rulesOf(this.world.simulation).air / SEA_LEVEL;
    const wave = air * waveOf(energy);
    const near = Object.values(this.world.entities).filter((entity) => {
      if (entity.id === id || this.isGone(entity.id)) return false;
      const to = this.poseOf(entity.id)!.position;
      const away = distance(from, to);
      const strength = wave / Math.max(CLOSEST, away);
      const peak = (metres: number) => air * peakAt(energy, metres);
      if (isDummy(entity) && this.dummies.isHarmedBy(entity, from, peak, this.dummyScene))
        return true;
      const isHurt = getPart(entity.type).balloon
        ? strength > POPS
        : isBrokenBy(entity, strength, air * peakAt(energy, away));
      return (isHurt || isMovedBy(entity, strength)) && !this.isShielded(from, to);
    });
    for (const entity of near) this.wake(entity.id);
    this.bang('charge', id, energy);
    this.delayed.push({
      left: WAKES,
      ready: () => near.every((entity) => this.isActive(entity.id)),
      run: () => this.explode(from, energy, id, air),
    });
  }

  private shatter(id: EntityId): void {
    if (this.isGone(id)) return;
    this.bang('shatter', id);
    this.destroy(id);
  }

  /** Lo que ha explotado en este paso: el recipiente aguanta más cuanto más grande es. */
  private detonate(): void {
    for (const { id, energy, metal } of this.mechanisms.flatMap(({ blasts }) => blasts)) {
      const entity = this.world.entities[id]!;
      const pose = this.poseOf(id)!;
      const point = toWorld(pose, mouthOf(interiorOf(entity)!));
      const capacity = this.mixtureOf(entity)?.capacity ?? 1;
      this.bang('metal', id, energy, { metal });
      if (isBrittle(entity) && energy > GLASS_STRENGTH * capacity ** (2 / 3)) this.shatter(id);
      this.explode(point, energy, id);
    }
    for (const mechanism of this.mechanisms) {
      if (!mechanism.paused) for (const id of mechanism.takeBursts()) this.pop(id, false);
    }
  }

  private burn(dt: number): void {
    const { temperature, air } = rulesOf(this.world.simulation);
    const hasAir = air > 0.05;
    const beams = this.safe ? [] : this.beams;
    const poseOf = ({ id, transform }: EntityRecord) => this.poseOf(id) ?? transform;
    this.heat.step(dt, {
      entityOf: (id) => {
        const entity = this.world.entities[id];
        return !entity || this.isGone(id) ? undefined : this.pieceOf(entity);
      },
      beams,
      supplies: this.heatSupplies(),
      ambient: temperature,
      hasAir,
      poseOf,
    });
    this.dry(dt);
    this.extinguish(dt, temperature);
    this.rain(dt, temperature);
    this.splash(dt, temperature);
    const engulfed = this.engulfed(dt);
    this.burnDummies(dt, temperature, hasAir);
    this.lightRockets(dt, engulfed);
    this.fire.step(dt, {
      engulfed,
      fuseOf: (entity) => this.fuseOf(entity),
      entities: Object.values(this.world.entities),
      beams,
      heat: this.heat,
      isBroken: (id) => this.isBroken(id),
      isDoused: (id) => this.bathed.has(id),
      licked: this.licked,
      hasAir,
      hasTorch: this.dummies.isBurning,
      isScorched: (box) => this.dummies.burnsBeside(box, this.dummyScene),
      poseOf,
      isActive: (id) => this.isActive(id) && !this.isPaused(id),
      isGone: (id) => this.isGone(id),
      wake: (id) => {
        if (!this.isActive(id) && !this.safe) this.stirred.add(id);
      },
      pop: (id, lit) => this.pop(id, lit),
      consume: (id) => {
        const entity = this.world.entities[id]!;
        if (getPart(entity.type).fuel) return this.burst(entity);
        if (outlivesFire(entity)) {
          this.mechanismOf.get(id)?.spoil(id);
          return this.bang('charred', id);
        }
        this.bang('burnt', id);
        this.destroy(id);
      },
    });
  }

  private burnDummies(dt: number, ambient: number, hasAir: boolean): void {
    if (this.safe) return;
    const scene = this.dummyScene;
    for (const { end, power, points } of this.beams) {
      const entity = end === null || power <= 0 ? undefined : this.world.entities[end];
      // Una parte suelta no es una pieza: el haz acaba en ella sin decir de quién es.
      if (power > 0 && (entity ? isDummy(entity) : end === null))
        this.dummies.warm(points.at(-1)!, power * dt, scene);
    }
    this.dummies.burn(dt, ambient, hasAir, () => this.hots(), scene);
    this.dummies.settle(scene);
  }

  /**
   * El jugador lleva el cañón y mira hacia `along`: la boca queda en `hand`, o más cerca si no cabe,
   * y apunta a lo que se mira. `hand`: m hacia delante, a la derecha y hacia arriba de los ojos.
   */
  aimGun(origin: Vec3, along: Vec3, right: Vec3, hand: Vec3): void {
    const hit = this.physics.castRay(origin, along, GUN_SIGHT);
    const far = hit ? distance(origin, hit.point) : GUN_SIGHT;
    const top = cross(right, along);
    const ahead = Math.min(hand[0], Math.max(0.05, far - 0.12));
    // Pegado a algo, el cañón se centra: a un lado podría meterse en otra cosa.
    const aside = ahead / hand[0];
    const arm = add(
      scale(along, ahead),
      add(scale(right, hand[1] * aside), scale(top, hand[2] * aside)),
    );
    const long = Math.hypot(...arm);
    const isBlocked = this.physics.castRay(origin, scale(arm, 1 / long), long) !== null;
    const from = add(origin, isBlocked ? scale(along, ahead * 0.5) : arm);
    const way = subtract(add(origin, scale(along, far)), from);
    this.handGun.aim(from, scale(way, 1 / Math.hypot(...way)));
  }

  /** El jugador lleva un extintor y apunta hacia `along`. Con null, lo deja. */
  aimExtinguisher(
    model: ExtinguisherModel | null,
    from: Vec3 = ZERO,
    along: Vec3 = DOWN,
    isOn = false,
  ): void {
    this.hose = model && isOn ? { model, from, along } : null;
  }

  /** Hasta dónde llega lo que echa ahora el extintor; null si no echa nada. */
  get spray(): { readonly to: Vec3 } | null {
    if (!this.hose) return null;
    const { model, from, along } = this.hose;
    const hit = this.physics.castRay(from, along, model.reach);
    return { to: hit?.point ?? add(from, scale(along, model.reach)) };
  }

  /** s que le faltan a un aparato para secarse; cero si no está mojado. */
  wetnessOf(id: EntityId): number {
    return this.wet.get(id) ?? 0;
  }

  /** Lo mojado conduce hasta que se seca. */
  private dry(dt: number): void {
    for (const [id, left] of this.wet) {
      const isWet = left > dt;
      this.mechanismOf.get(id)?.setWet(id, isWet);
      if (isWet) this.wet.set(id, left - dt);
      else this.wet.delete(id);
    }
  }

  /** Apaga lo que arde y enfría lo que quema donde da el extintor. */
  private extinguish(dt: number, ambient: number): void {
    if (!this.hose || this.safe) return;
    const { model, from, along } = this.hose;
    const hit = this.physics.castRay(from, along, model.reach);
    const away = hit ? distance(from, hit.point) : model.reach;
    this.dummies.douse(
      (at) => {
        const ahead = dot(subtract(at, from), along);
        const aside = distance(at, add(from, scale(along, ahead)));
        return ahead > 0 && ahead < away + 0.3 && aside < 0.12 + ahead * 0.12;
      },
      dt,
      ambient,
      this.dummyScene,
    );
    for (const record of Object.values(this.world.entities)) {
      const { id } = record;
      if (this.isGone(id)) continue;
      const entity = this.pieceOf(record);
      const isLit = this.fire.readingOf(id) !== null;
      if (!isLit && hit?.tag !== id) continue;
      // Las llamas asoman: basta con acercarse.
      const box = boundsOf(this.shapesOf(entity), this.poseOf(id) ?? entity.transform);
      const at = hit?.tag === id ? 0 : enterBounds(grown(box, HALO), from, along);
      if (at === null || at > away) continue;
      if (model.agent === 'water') this.soak(entity);
      this.douse(entity, model.agent, dt);
      this.cool(entity, model.cooling, dt, ambient);
    }
  }

  /** Le entra agua, si no está hecho para eso, como una bomba. */
  private soak({ id, type, params }: EntityRecord): void {
    const part = getPart(type);
    if (part.electrical && !part.hydraulic?.(params)) this.wet.set(id, DRIES);
  }

  private douse(entity: EntityRecord, agent: 'co2' | 'water', seconds: number): void {
    const doused = this.fire.douse(entity, agent, seconds);
    if (doused === 'flare') this.burst(entity, true);
    else if (doused) this.bang(doused, entity.id);
  }

  /** Le quita calor con algo a la temperatura del laboratorio, con `power` W/K. */
  private cool(entity: EntityRecord, power: number, dt: number, ambient: number): void {
    this.heat.quench(entity.id, power, dt);
    const node = this.nodeOf(entity, ambient);
    if (node.celsius <= ambient || furnaceOf(entity)) return;
    const jet = { celsius: ambient, capacity: 1e12, inner: 0 };
    this.giveHeat(entity, exchanged(jet, { ...node, inner: 0 }, 1, power, dt), ambient);
  }

  /** La lluvia moja, apaga poco a poco y enfría lo que está fuera sin nada encima. */
  private rain(elapsed: number, ambient: number): void {
    const { rain } = weatherOf(rulesOf(this.world.simulation));
    if (rain <= 0 || this.safe) return;
    this.unrained += elapsed;
    if (this.unrained < RAIN_EVERY) return;
    const dt = this.unrained;
    this.unrained = 0;
    const soaks = dt * Math.min(1, rain / DOWNPOUR);
    this.dummies.douse((at) => this.isUnderSky(at, ''), soaks, ambient, this.dummyScene);
    for (const record of Object.values(this.world.entities)) {
      const { id, type } = record;
      if (this.isGone(id)) continue;
      this.collectRain(record, rain, dt);
      const entity = this.pieceOf(record);
      const part = getPart(type);
      const isSoaked = part.electrical !== undefined && !this.isWeatherproof(record);
      const isLit = this.fire.readingOf(id) !== null;
      if (!isSoaked && !isLit && this.heat.coreOf(id) === null) continue;
      const { min, max } = boundsOf(this.shapesOf(entity), this.poseOf(id) ?? record.transform);
      const top: Vec3 = [(min[0] + max[0]) / 2, max[1], (min[2] + max[2]) / 2];
      if (!this.isUnderSky(top, id)) continue;
      if (isSoaked) this.soak(entity);
      // Son gotas sueltas: no bastan para lanzar la gasolina.
      if (!part.fuel) this.douse(entity, 'water', dt * (RECOVERS + rain / DOWNPOUR));
      const area = (max[0] - min[0]) * (max[2] - min[2]);
      this.cool(entity, area * rain * RAIN_COOLING, dt, ambient);
    }
  }

  /** Está fuera y sin nada encima. */
  private isUnderSky(point: Vec3, id: EntityId): boolean {
    if (zoneAt(point) !== 'yard') return false;
    return !this.physics.castRay(point, UP, SKY, { ignored: new Set([id]) });
  }

  /** En lo que está abierto por arriba entra la lluvia que cae sobre su boca. */
  private collectRain(entity: EntityRecord, rain: number, dt: number): void {
    const { id } = entity;
    const interior = interiorOf(entity);
    if (!interior || this.held?.entity.id === id) return;
    const pose = this.poseOf(id) ?? entity.transform;
    // Inclinado recoge menos, y boca abajo nada.
    const [, upright] = rotate(pose.rotation, UP);
    if (upright <= 0 || !this.isUnderSky(toWorld(pose, mouthOf(interior)), id)) return;
    const { rect, profile } = interior;
    const area = rect ? rect.width * rect.depth : Math.PI * profile.at(-1)![0] ** 2;
    const metres = ((rain / 1000) * HASTENED * dt) / 3600;
    this.stir(id);
    this.mechanismOf.get(id)?.pour(id, waterPortion(area * upright * metres * 1000));
  }

  /** Hecho para estar a la intemperie: placas, generadores, enchufes con tapa y lo de un coche. */
  private isWeatherproof({ id, type, params }: EntityRecord): boolean {
    const kind = getPart(type).electrical?.(params).model.kind;
    if (kind && OUTDOOR.has(kind)) return true;
    const pieces = this.mechanismOf.get(id)?.plan.entities ?? [];
    return pieces.some((piece) => getPart(piece.type).vehicle);
  }

  /** Lo que se derrama encima de algo lo moja, lo apaga y lo enfría. */
  private splash(dt: number, ambient: number): void {
    if (this.safe) return;
    for (const { target, hits, flow } of this.jets) {
      const record = target === null && hits !== null ? this.world.entities[hits] : undefined;
      if (!record || flow <= 0 || this.isGone(record.id)) continue;
      const entity = this.pieceOf(record);
      this.soak(entity);
      const share = Math.min(1, flow / QUENCHING_FLOW);
      this.douse(entity, 'water', dt * (RECOVERS + (1 - RECOVERS) * share));
      // Cada kilo se lleva 4186 J por grado.
      this.cool(entity, flow * 1000 * 4186, dt, ambient);
    }
  }

  // ---------- Temperaturas ----------
  /** Lo que calienta la corriente, las placas y los motores en marcha. */
  private heatSupplies(): ReadonlyMap<EntityId, Supply> {
    const supplies = new Map<EntityId, Supply>();
    for (const mechanism of this.mechanisms) {
      if (mechanism.paused) continue;
      for (const { id, type, params } of mechanism.plan.entities) {
        const part = getPart(type);
        if (part.chemical?.(params).kind === 'furnace') continue;
        if (part.engine) {
          if (mechanism.engineOf(id)?.running) supplies.set(id, { watts: 0, engine: true });
          continue;
        }
        const kind = part.electrical?.(params).model.kind;
        if (kind !== 'resistor' && kind !== 'diode') continue;
        const reading = mechanism.readingOf(id);
        const watts = reading ? Math.abs(reading.voltage * reading.current) : 0;
        if (watts < 1e-3) continue;
        const sink = this.sinks.get(id);
        supplies.set(id, { watts, ...(sink !== undefined && { sink }) });
      }
    }
    this.heatFurnaces(supplies);
    // El hielo en uso se derrite aunque no lo toque nada caliente.
    for (const { plan, paused } of this.mechanisms) {
      for (const entity of paused ? [] : plan.entities) {
        const isCold = startOf(entity, AMBIENT) !== AMBIENT && !supplies.has(entity.id);
        if (isCold && !this.isGone(entity.id)) supplies.set(entity.id, { watts: 0 });
      }
    }
    for (const id of this.baking) supplies.set(id, { watts: 0, ...supplies.get(id), leak: 0 });
    return supplies;
  }

  /** Lo que gana y pierde la cámara de cada horno; su termostato pide corriente o la corta. */
  private heatFurnaces(supplies: Map<EntityId, Supply>): void {
    const { temperature } = rulesOf(this.world.simulation);
    for (const entity of Object.values(this.world.entities)) {
      const model = furnaceOf(entity);
      if (!model || this.isGone(entity.id)) continue;
      const { id } = entity;
      const mechanism = this.mechanismOf.get(id);
      if (mechanism?.paused) continue;
      const celsius = this.heat.coreOf(id) ?? temperature;
      if (celsius > model.target + SLACK) mechanism?.setDemanded(id, false);
      else if (celsius < model.target - SLACK) mechanism?.setDemanded(id, true);
      const reading = mechanism?.readingOf(id);
      const watts = reading ? Math.abs(reading.voltage * reading.current) : 0;
      if (watts < 1e-3 && this.heat.coreOf(id) === null) continue;
      const leak = chamberLeak(model, celsius, temperature, this.isOpen(entity));
      supplies.set(id, { watts, leak });
    }
  }

  private isOpen(entity: EntityRecord): boolean {
    return controlOf(this.world, entity) > 0.5;
  }

  /** °C de la cámara de un horno, y los que se le piden; null si no lo es. */
  furnaceOf(entity: EntityRecord) {
    const model = furnaceOf(entity);
    if (!model) return null;
    const { temperature } = rulesOf(this.world.simulation);
    const celsius = this.heat.coreOf(entity.id) ?? temperature;
    return { celsius, target: model.target, open: this.isOpen(entity) };
  }

  /** Horno en cuya cámara está un punto del mundo. */
  furnaceAt(point: Vec3): EntityRecord | null {
    for (const entity of Object.values(this.world.entities)) {
      const model = furnaceOf(entity);
      if (!model || this.isGone(entity.id)) continue;
      const local = toLocal(this.poseOf(entity.id) ?? entity.transform, point);
      if (isInChamber(model, local, TOUCH)) return entity;
    }
    return null;
  }

  /** Lo mismo, si tiene la puerta cerrada: lo de dentro ni se ve ni se coge. */
  shutFurnaceAt(point: Vec3): EntityRecord | null {
    const furnace = this.furnaceAt(point);
    return furnace && !this.isOpen(furnace) ? furnace : null;
  }

  /** Llama de un soplete; null si no está encendido o no tiene aire. */
  flameOf(id: EntityId): Flame | null {
    return this.flames.get(id) ?? null;
  }

  /** Cada soplete calienta lo primero que encuentra su llama, también lo que llevan las pinzas. */
  private blaze(ambient: number, dt: number): void {
    this.cuts.begin(dt);
    this.flames.clear();
    this.licked.clear();
    this.blasted.clear();
    for (const entity of Object.values(this.world.entities)) {
      const model = getPart(entity.type).chemical?.(entity.params);
      if (model?.kind !== 'torch' || !this.isOpen(entity) || this.isGone(entity.id)) continue;
      const pose = this.poseOf(entity.id) ?? entity.transform;
      const along = rotate(pose.rotation, [1, 0, 0]);
      this.blow(entity.id, model, toWorld(pose, model.nozzle), along, ambient, dt);
    }
    const hand = this.torchHand;
    if (hand?.lit) this.blow(HAND_TORCH, hand.model, hand.from, hand.along, ambient, dt);
    for (const entity of Object.values(this.world.entities)) this.blast(entity, ambient, dt);
    if (!this.safe) this.dummies.lick(this.flames.values(), dt, this.dummyScene);
    this.heat.ebb(ambient, dt);
    this.cuts.settle(this.cutScene);
  }

  private get cutScene(): CutScene {
    return {
      physics: this.physics,
      world: this.world,
      poseOf: ({ id, transform }) => this.poseOf(id) ?? transform,
      bodyOf: (id) => this.mechanismOf.get(id)?.bodyOf(id) ?? null,
      handleOf: (id) =>
        this.mechanismOf.get(id)?.solidOf(id) ?? this.statics.get(id)?.handle ?? null,
      reshape: (id, shapes) => this.mechanismOf.get(id)?.reshape(id, shapes),
      isThere: (id) => !this.isGone(id) && !this.casts.has(id),
      destroy: (id) => this.destroy(id),
      wake: (id) => {
        if (this.mechanismOf.has(id)) return true;
        this.stirred.add(id);
        return false;
      },
    };
  }

  /** Lo que le falta a una pieza cortada; null si está entera. */
  cutOf(id: EntityId): Cut | null {
    return this.cuts.of(id);
  }

  /** Trozos sueltos, y dónde se ven ahora. */
  get offcuts(): readonly Offcut[] {
    return this.cuts.offcuts;
  }

  offcutPose(offcut: Offcut): Transform {
    return this.cuts.poseOf(offcut, this.alpha);
  }

  areTorchWelded(a: EntityId, b: EntityId): boolean {
    return this.cuts.areWelded(a, b);
  }

  /** Cordones de soldadura. */
  get beads(): readonly Bead[] {
    return this.cuts.beads;
  }

  /** Donde una llama está cortando o soldando. */
  get sears(): readonly Sear[] {
    return this.cuts.sears;
  }

  /** Lo que tiene más caliente donde le da, o le acaba de dar, una llama. */
  get hotSpots(): IterableIterator<HotSpot> {
    return this.heat.hotSpots;
  }

  /** El chorro de un cohete encendido: un soplete enorme, que lleva su oxígeno. */
  private blast(entity: EntityRecord, ambient: number, dt: number): void {
    const { id } = entity;
    const power = this.isPaused(id) || this.isGone(id) ? 0 : (this.rocketOf(id)?.power ?? 0);
    if (power <= 0) return;
    const { nozzle, radius, thrust, fan } = getPart(entity.type).rocket!(entity.params);
    const jet: TorchModel = {
      kind: 'torch',
      nozzle: [0, nozzle, 0],
      power: thrust * power * (fan ? TURBOJET_HEAT : JET_HEAT),
      celsius: fan ? TURBOJET : JET,
      needsAir: false,
      reach: radius * JET_REACH * (0.35 + 0.65 * power),
      radius,
      focus: radius,
    };
    const pose = this.poseOf(id)!;
    const along = rotate(pose.rotation, DOWN);
    const met = this.blow(id, jet, toWorld(pose, jet.nozzle), along, ambient, dt);
    // Un cohete solo prende por su tobera: de eso se ocupa `lightRockets`.
    if (met && !getPart(met.type).rocket) this.blasted.add(met.id);
  }

  /** La llama de un soplete en un paso. Devuelve lo que calienta. */
  private blow(
    id: EntityId,
    model: TorchModel,
    from: Vec3,
    along: Vec3,
    ambient: number,
    dt: number,
  ): EntityRecord | null {
    if (model.needsAir && rulesOf(this.world.simulation).air <= 0.05) return null;
    const ignored = new Set([id]);
    const hit = this.physics.castRay(from, along, model.reach, { ignored });
    let away = hit ? distance(from, hit.point) : Infinity;
    const met = hit?.tag ? this.world.entities[hit.tag] : undefined;
    let target = met && this.pieceOf(met);
    let point = add(from, scale(along, away));
    const rim = this.cuts.rimAt(from, along, model.reach, model.focus * RIM, this.cutScene);
    if (rim && rim.away < away - 1e-3) {
      target = this.world.entities[rim.id];
      ({ away, at: point } = rim);
    }
    if (this.tongs) {
      const box = boundsOf(this.shapesOf(this.tongs.entity), this.tongs.pose);
      const near = enterBounds(grown(box, model.radius), from, along);
      if (near !== null && near < Math.min(away, model.reach)) {
        [away, target] = [near, this.tongs.entity];
        point = add(from, scale(along, away));
      }
    }
    this.flames.set(id, { length: Math.min(away, model.reach), from, along, model });
    if (!target || this.safe || getPart(target.type).meter || furnaceOf(target)) return null;
    this.licked.add(target.id);
    // De frente, una chapa le presenta toda su cara; de canto, casi nada.
    const [w, h, d] = this.sizeOf(target);
    const pose = this.poseOf(target.id) ?? target.transform;
    const [x, y, z] = toLocal({ ...pose, position: ZERO }, along).map(Math.abs) as [
      number,
      number,
      number,
    ];
    const face = x * h * d + y * w * d + z * w * h;
    const gives = flameConductance(model, away, face, ambient);
    const flame = { celsius: model.celsius, capacity: 1e12, inner: 0 };
    const node = { ...this.nodeOf(target, ambient), inner: 0 };
    this.giveHeat(target, exchanged(flame, node, 1, gives, dt), ambient);
    // El agua se lleva el calor de la pared: ahí no se queda ninguna mancha.
    if (!this.isWet(target) && !this.isStored(target)) {
      const at = toLocal(pose, point);
      const { celsius, focus: radius } = model;
      const { joules, peak } = this.heat.lick(
        target,
        { at, radius, celsius, gives, least: this.cuts.frontAt(target.id, at, radius) },
        ambient,
        dt,
      );
      const isBuilt = !this.casts.has(target.id) && !this.isCarried(target.id);
      if (peak >= BRAZES && isBuilt) {
        if (!this.mechanismOf.has(target.id)) this.stirred.add(target.id);
        else {
          const flame = {
            entity: target,
            at: point,
            center: add(from, scale(along, away)),
            along,
            model,
            peak,
            joules,
          };
          this.cuts.torch(flame, dt, this.cutScene);
        }
      }
    }
    return target;
  }

  /**
   * El jugador lleva un soplete y mira hacia `along`: la mano se acerca a lo que mira hasta
   * dejar la boquilla a la distancia justa. Con null, lo deja.
   */
  aimTorch(model: TorchModel | null, origin: Vec3 = ZERO, along: Vec3 = DOWN, lit = false): void {
    if (!model) {
      this.torchHand = this.torchAim = null;
      return;
    }
    const hit = this.physics.castRay(origin, along, TORCH_ARM);
    const behind = hit ? distance(origin, hit.point) : TORCH_REST;
    // Al mirar por un corte, la mano sigue a la altura de la pieza.
    const rim = this.cuts.rimAt(origin, along, TORCH_ARM, model.focus * RIM, this.cutScene);
    const isRim = rim !== null && (!hit || rim.away < behind - 1e-3);
    const far = isRim ? rim.away : behind;
    if (isRim) this.torchAim = { id: rim.id, point: rim.at };
    else this.torchAim = hit?.tag ? { id: hit.tag, point: hit.point } : null;
    // Con algo pegado a la cara, la mano se encoge: la boquilla no se mete dentro.
    const gap = Math.min(model.reach * TORCH_GAP, far);
    const goal = add(origin, scale(along, far));
    const flat = Math.hypot(along[0], along[2]);
    const left: Vec3 = flat > 1e-3 ? [along[2] / flat, 0, -along[0] / flat] : ZERO;
    // En diagonal, para que el soplete no tape lo que calienta; recto si ahí no cabe.
    const slanted = scale(
      add(along, scale(left, TORCH_SLANT)),
      1 / Math.hypot(1, flat > 1e-3 ? TORCH_SLANT : 0),
    );
    const aside = subtract(goal, scale(slanted, gap));
    const reach = distance(origin, aside);
    const isBlocked =
      reach > 1e-6 &&
      this.physics.castRay(origin, scale(subtract(aside, origin), 1 / reach), reach) !== null;
    const ahead = isBlocked ? along : slanted;
    this.torchHand = { model, from: subtract(goal, scale(ahead, gap)), along: ahead, lit };
  }

  /** Lo que se tiene delante con el soplete: °C en ese punto y, si son otros, los de dentro. */
  get torchTarget(): {
    readonly entity: EntityRecord;
    readonly celsius: number;
    readonly inside: number | null;
    readonly holdsLiquid: boolean;
    readonly burning: boolean;
  } | null {
    const { torchAim } = this;
    const built = torchAim && this.world.entities[torchAim.id];
    if (!built || this.isGone(built.id)) return null;
    const entity = this.pieceOf(built);
    const { temperature } = rulesOf(this.world.simulation);
    const holdsLiquid = this.isWet(entity);
    const burning = this.fire.readingOf(entity.id)?.burning ?? false;
    const celsius = this.surfaceCelsius(built, torchAim.point, TORCH_PATCH);
    const core = furnaceOf(entity)
      ? this.furnaceOf(entity)!.celsius
      : this.nodeOf(entity, temperature).celsius;
    const isOther = holdsLiquid || Math.abs(core - celsius) > NOTICED;
    return { entity, celsius, inside: isOther ? core : null, holdsLiquid, burning };
  }

  /** Boquilla del soplete que se lleva en la mano. */
  get handTorch(): { readonly from: Vec3; readonly along: Vec3 } | null {
    return this.torchHand;
  }

  /** Lo que está en un horno se pone a la temperatura de su cámara, y se la baja si entra frío. */
  private bake(
    entities: readonly EntityRecord[],
    boxes: ReadonlyMap<EntityId, Bounds>,
    ambient: number,
    dt: number,
  ): void {
    for (const entity of entities) {
      if (furnaceOf(entity)) continue;
      const { min, max } = boxes.get(entity.id)!;
      const furnace = this.furnaceAt(scale(add(min, max), 0.5));
      if (!furnace) continue;
      this.baking.add(entity.id);
      // Arde por fuera mucho antes de calentarse entera.
      const ignition = burningOf(entity)?.ignition ?? Infinity;
      if (this.furnaceOf(furnace)!.celsius > ignition + FLASH) this.licked.add(entity.id);
      const [chamber, piece] = [this.nodeOf(furnace, ambient), this.nodeOf(entity, ambient)];
      const film = chamberFilm(chamber.celsius, piece.celsius, emissivityOf(entity));
      const joules = exchanged(chamber, piece, bulkOf(entity).area, film, dt);
      this.giveHeat(furnace, -joules, ambient);
      this.giveHeat(entity, joules, ambient);
    }
  }

  /** °C de una pieza si está más caliente que el laboratorio, para verla al rojo. */
  glowOf(id: EntityId): number {
    const entity = this.world.entities[id];
    // Por fuera, un horno está casi frío.
    if (entity && furnaceOf(entity)) return 0;
    return this.heat.coreOf(id) ?? 0;
  }

  get hasWarmPieces(): boolean {
    return !this.heat.warm.next().done;
  }

  /** W con los que chisporrotea el líquido de un recipiente, por algo muy caliente dentro. */
  sizzleOf(id: EntityId): number {
    return this.quenching.get(id) ?? 0;
  }

  /** El calor pasa de lo caliente a lo frío: a lo que se toca, y al líquido que lo rodea. */
  private conduct(elapsed: number): void {
    this.unconducted += elapsed;
    if (this.unconducted < MEASURES) return;
    const dt = this.unconducted;
    this.unconducted = 0;
    this.bathed.clear();
    this.quenching.clear();
    this.baking.clear();
    const ambient = rulesOf(this.world.simulation).temperature;
    this.blaze(ambient, dt);
    this.scorch();
    const entities = Object.values(this.world.entities)
      .filter(({ id, type }) => !this.isGone(id) && !getPart(type).meter)
      .map((entity) => this.pieceOf(entity));
    const isWarm = (entity: EntityRecord) =>
      Math.abs(this.nodeOf(entity, ambient).celsius - ambient) > NOTICEABLE;
    // El hielo que nadie ha tocado sigue como recién sacado: no se derrite mientras se construye.
    const warm = entities.filter((entity) => isWarm(entity) && !this.isStored(entity));
    const stored = entities.some((entity) => this.isStored(entity));
    if (warm.length === 0 && !stored) return this.melt(entities);
    const boxes = new Map(
      entities.map((entity) => [
        entity.id,
        boundsOf(this.shapesOf(entity), this.poseOf(entity.id) ?? entity.transform),
      ]),
    );
    const isWarmId = new Set(warm.map(({ id }) => id));
    this.bathe(entities, isWarmId, boxes, ambient, dt);
    if (warm.some((entity) => furnaceOf(entity))) this.bake(entities, boxes, ambient, dt);
    const done = new Set<EntityId>();
    for (const a of warm) {
      done.add(a.id);
      // Sus paredes son aislantes: solo calienta lo que tiene dentro.
      if (furnaceOf(a)) continue;
      for (const b of entities) {
        if (done.has(b.id) || furnaceOf(b) || this.isCarried(a.id) || this.isCarried(b.id))
          continue;
        // Una placa encendida ya da toda su potencia al recipiente con líquido que tiene encima.
        const isServed = (plate: EntityRecord, pot: EntityRecord) =>
          this.sinks.has(plate.id) && this.isWet(pot);
        if (isServed(a, b) || isServed(b, a)) continue;
        const area = contactArea(boxes.get(a.id)!, boxes.get(b.id)!);
        if (area <= 0 || !this.physics.areTouching(a.id, b.id, TOUCH)) continue;
        const shared = area * Math.min(fullness(a, boxes), fullness(b, boxes));
        const [from, to] = [this.nodeOf(a, ambient), this.nodeOf(b, ambient)];
        const joules = exchanged(from, to, shared, JOINT, dt);
        this.giveHeat(a, -joules, ambient);
        this.giveHeat(b, joules, ambient);
      }
    }
    this.melt(entities);
  }

  /** Lo que está metido en un líquido se pone a su temperatura, y el líquido a la suya. */
  private bathe(
    entities: readonly EntityRecord[],
    warm: ReadonlySet<EntityId>,
    boxes: ReadonlyMap<EntityId, Bounds>,
    ambient: number,
    dt: number,
  ): void {
    const pools = entities.filter((entity) => interiorOf(entity) && this.levelOf(entity) > 0);
    for (const pool of pools) {
      const pose = this.poseOf(pool.id) ?? pool.transform;
      const isVessel = this.mixtureOf(pool) !== null;
      const surface = toWorld(pose, [0, this.surfaceHeight(pool), 0])[1];
      for (const piece of entities) {
        const isStill = !warm.has(piece.id) && !warm.has(pool.id) && !this.isStored(piece);
        if (piece === pool || isStill) continue;
        if (piece.id === this.held?.entity.id || interiorOf(piece)) continue;
        const { min, max } = boxes.get(piece.id)!;
        const wet = Math.min(1, (surface - min[1]) / (max[1] - min[1]));
        const low: Vec3 = [(min[0] + max[0]) / 2, min[1] + 1e-3, (min[2] + max[2]) / 2];
        if (wet <= 0 || !isInside(pool, pose, low)) continue;
        if (wet > 0.5) this.bathed.set(piece.id, pool.id);
        if (isVessel && !this.mechanismOf.has(pool.id)) {
          this.stir(pool.id);
          continue;
        }
        const solid = this.nodeOf(piece, ambient);
        // El agua de un depósito es tanta que no se nota.
        const liquid: Node = isVessel
          ? { ...this.nodeOf(pool, ambient), inner: 0 }
          : { celsius: ambient, capacity: 1e12, inner: 0 };
        const flow = exchanged(solid, liquid, bulkOf(piece).area * wet, WATER_FILM, dt);
        // El agua no se congela: a 0 °C ya no da más calor.
        const joules = Math.max(flow, -Math.max(0, liquid.celsius) * liquid.capacity);
        this.giveHeat(piece, -joules, ambient);
        if (isVessel) this.giveHeat(pool, joules, ambient);
        if (solid.celsius > 100 && joules > 0) {
          this.quenching.set(pool.id, this.sizzleOf(pool.id) + joules / dt);
        }
      }
    }
  }

  /** Un recipiente con líquido es, sobre todo, su líquido. */
  private nodeOf(entity: EntityRecord, ambient: number): Node {
    if (!this.isWet(entity)) return this.heat.nodeOf(entity, ambient);
    const { temperature: celsius, volume } = this.mixtureOf(entity)!;
    return { celsius, capacity: volume * HEAT_CAPACITY * 1000, inner: VESSEL_WALL };
  }

  private giveHeat(entity: EntityRecord, joules: number, ambient: number): void {
    if (this.isStored(entity)) {
      if (!this.safe) this.stirred.add(entity.id);
      return;
    }
    if (!this.isWet(entity)) return this.heat.give(entity, joules, ambient);
    this.stir(entity.id);
    this.mechanismOf.get(entity.id)?.heat(entity.id, joules);
  }

  // ---------- Fusión ----------
  /** Hielo que aún no se está usando. */
  private isStored(entity: EntityRecord): boolean {
    return startOf(entity, AMBIENT) !== AMBIENT && !this.mechanismOf.has(entity.id);
  }

  /** Las formas que tiene ahora una pieza: las suyas, o las del lingote que ha quedado. */
  shapesOf(entity: EntityRecord): readonly PlacedShape[] {
    const { id } = entity;
    return this.casts.get(id)?.shapes ?? this.cuts.of(id)?.shapes ?? getEntityShapes(entity);
  }

  /** Una pieza tal como es ahora: si se ha fundido, con su metal. */
  pieceOf(entity: EntityRecord): EntityRecord {
    return this.casts.get(entity.id)?.entity ?? entity;
  }

  /** Lo que se ha fundido de una pieza, y si ya ha perdido su forma; null si está intacta. */
  meltOf(entity: EntityRecord): { readonly melted: number; readonly cast: boolean } | null {
    const melted = this.heat.meltedOf(entity.id);
    const cast = this.casts.has(entity.id);
    return melted > 0 || cast ? { melted, cast } : null;
  }

  /** Metal que ha perdido su forma, para dibujarlo. */
  get castings(): ReadonlyMap<EntityId, Casting> {
    return this.casts;
  }

  /** Dónde caería lo que gotea de una pieza. */
  groundBelow(id: EntityId): Vec3 | null {
    const pose = this.poseOf(id);
    return pose && this.groundUnder(pose.position, id);
  }

  /** Charcos de agua. */
  get thawed(): IterableIterator<Thaw> {
    return this.thaws.values();
  }

  /** Está en el agua o en un vaso, y no apoyada en el suelo. */
  isBathed(id: EntityId): boolean {
    return this.bathed.has(id);
  }

  private hasMelted(id: EntityId): boolean {
    return this.casts.has(id) || this.blended.has(id) || (this.thaws.get(id)?.melted ?? 0) >= 1;
  }

  /** Olvida que se ha fundido. Devuelve si lo estaba. */
  private recast(id: EntityId): boolean {
    const puddle = this.casts.get(id);
    const known = puddle !== undefined || this.thaws.has(id) || this.blended.has(id);
    if (!known) return false;
    if (puddle) this.physics.removeBody(puddle.body.handle);
    this.casts.delete(id);
    this.thaws.delete(id);
    this.blended.delete(id);
    this.heat.forget(id);
    return true;
  }

  /** El recipiente en el que está un punto; null si no está en ninguno. */
  private cupAt(point: Vec3, except: EntityId): EntityRecord | null {
    const isCup = (entity: EntityRecord) =>
      entity.id !== except && !this.isGone(entity.id) && cavityOf(entity) !== null;
    const cups = Object.values(this.world.entities).filter(isCup);
    return cups.find((cup) => isInside(cup, this.poseOf(cup.id) ?? cup.transform, point)) ?? null;
  }

  /** Lo que se ha derretido pasa a ser agua, y el metal fundido del todo pierde su forma. */
  private melt(entities: readonly EntityRecord[]): void {
    for (const entity of entities) {
      const { id, materialId } = entity;
      const melted = this.heat.meltedOf(id);
      if (melted <= 0 || this.casts.has(id)) continue;
      if (!this.mechanismOf.has(id)) this.stirred.add(id);
      else if (thermalOf(materialId).starts !== undefined) this.thaw(entity, melted);
      else if (melted >= 1) this.collapse(entity);
    }
    this.recastMolten();
  }

  private thaw(entity: EntityRecord, melted: number): void {
    const { id } = entity;
    const before = this.thaws.get(id);
    const known = before?.melted ?? 0;
    if (melted <= known) return;
    const { position } = this.poseOf(id) ?? entity.transform;
    const litres = getEntityMass(entity) * (melted - known);
    const cup = this.cupAt(position, id);
    let spilt = before?.spilt ?? 0;
    if (cup && this.mixtureOf(cup)) {
      this.stir(cup.id);
      const portion = { ...waterPortion(litres), temperature: 0 };
      this.mechanismOf.get(cup.id)?.pour(cup.id, portion);
    } else if (!cup) spilt += litres;
    const at = before?.at ?? this.groundUnder(position, id);
    this.thaws.set(id, { melted, spilt, at });
    if (melted < 1) return;
    if (this.tongs?.entity.id === id) this.tongs = null;
    this.destroy(id);
  }

  private groundUnder(point: Vec3, id: EntityId): Vec3 {
    const hit = this.physics.castRay(point, DOWN, DROP, { ignored: new Set([id]) });
    return hit?.point ?? point;
  }

  private collapse(entity: EntityRecord): void {
    const { id, materialId } = entity;
    const { position } = this.poseOf(id) ?? entity.transform;
    const parts = partsOf(materialId as MaterialId, getEntityMass(entity));
    const metal = { entity: metalPiece(entity, parts), parts, sources: [id] };
    if (this.tongs?.entity.id === id) this.tongs = null;
    this.mechanismOf.get(id)?.destroy(id);
    const celsius = this.heat.coreOf(id)!;
    this.cast(metal, position, this.cupAt(position, id));
    this.heat.recast(metal.entity, celsius, 1);
  }

  /** Coladas que hay en un recipiente. */
  private castsIn(cup: EntityId): Casting[] {
    return [...this.casts.values()].filter((casting) => casting.cup?.id === cup);
  }

  /**
   * Da forma al metal líquido: en un recipiente, la del hueco, encima de lo que ya tenga; fuera, un
   * disco delgado bajo ese punto.
   */
  private cast(metal: Metal, from: Vec3, cup: EntityRecord | null): void {
    const { entity } = metal;
    const { id } = entity;
    const known = this.casts.get(id);
    if (known) this.physics.removeBody(known.body.handle);
    this.casts.delete(id);
    const volume = solidVolumeOf(entity);
    const cavity = cup && cavityOf(cup);
    const { physical } = getMaterial(entity.materialId);
    const put = (shape: PlacedShape['shape'], height: number, at: Vec3, offset: Vec3 | null) => {
      const shapes = [{ shape, position: ZERO, rotation: IDENTITY }];
      const transform = { position: at, rotation: IDENTITY };
      const body = this.physics.addDynamicBody([{ transform, shapes, physical, tag: id }]);
      // Lo que hay en un recipiente va con él: no choca con nada, ni con lo que aún está sin fundir.
      if (offset) this.physics.setGhost(body.handle, true);
      const inside = offset && { id: cup!.id, offset };
      this.casts.set(id, { ...metal, body, shapes, height, cup: inside, spread: !offset });
    };
    if (cup && cavity) {
      const model = getPart(cup.type).chemical?.(cup.params);
      const level = this.castsIn(cup.id).reduce((sum, { height }) => sum + height, 0);
      const { rect, profile, bottom } = cavity;
      const wide = rect ? Math.min(rect.width, rect.depth) / 2 : radiusAt(profile, level);
      const disc = (height: number) => ({ kind: 'cylinder', radius: wide * 0.96, height }) as const;
      const shapeOf = model?.kind === 'mould' ? model.shape : disc;
      const height = volume / volumeOf(shapeOf(1));
      const offset: Vec3 = [0, bottom + level + height / 2, 0];
      const at = toWorld(this.poseOf(cup.id) ?? cup.transform, offset);
      return put(shapeOf(height), height, at, offset);
    }
    const [x, y, z] = this.groundUnder(from, id);
    const height = Math.max(FILM, Math.cbrt(volume) * 0.12);
    const radius = Math.sqrt(volume / Math.PI / height);
    put({ kind: 'cylinder', radius, height }, height, [x, y + height / 2 + 0.001, z], null);
  }

  /** Lo que se vuelve a fundir toma otra vez la forma de donde está, y lo líquido se mezcla. */
  private recastMolten(): void {
    const cups = new Map<EntityId, Casting[]>();
    for (const [id, casting] of [...this.casts]) {
      if (this.heat.meltedOf(id) < 1) continue;
      if (casting.cup) {
        const own = cups.get(casting.cup.id);
        if (own) own.push(casting);
        else cups.set(casting.cup.id, [casting]);
        continue;
      }
      if (this.tongs?.entity.id === id) this.tongs = null;
      const { position } = this.poseOf(id)!;
      const cup = this.cupAt(position, id);
      if (cup || !casting.spread) this.cast(casting, position, cup);
    }
    for (const [cup, molten] of cups) if (molten.length > 1) this.alloy(cup, molten);
  }

  /** Dos metales líquidos en el mismo recipiente pasan a ser uno. */
  private alloy(cup: EntityId, molten: readonly Casting[]): void {
    const weigh = ({ entity }: Casting) => getEntityMass(entity);
    const main = molten.reduce((most, one) => (weigh(one) > weigh(most) ? one : most));
    const parts = molten.map((one) => one.parts).reduce(mixed);
    let [heat, capacity] = [0, 0];
    for (const { entity } of molten) {
      const own = bulkOf(entity).capacity;
      heat += own * this.heat.coreOf(entity.id)!;
      capacity += own;
    }
    const sources = molten.flatMap((one) => one.sources);
    for (const { entity, body } of molten) {
      if (entity.id === main.entity.id) continue;
      this.physics.removeBody(body.handle);
      this.casts.delete(entity.id);
      this.heat.forget(entity.id);
      this.blended.add(entity.id);
    }
    const metal = { entity: metalPiece(main.entity, parts), parts, sources };
    this.cast(metal, ZERO, this.world.entities[cup]!);
    this.heat.recast(metal.entity, heat / capacity, 1);
  }

  /** Lo que hay en un recipiente se mueve con él. */
  private carryCasts(dt: number): void {
    for (const [id, casting] of this.casts) {
      const { body, cup } = casting;
      const holder = cup && this.world.entities[cup.id];
      if (cup && (!holder || this.isGone(cup.id))) {
        casting.cup = null;
        this.physics.setGhost(body.handle, false);
      }
      if (casting.cup) {
        body.place(this.poseOf(id)!);
        body.freeze();
        if (this.tongs?.entity.id === casting.cup.id) body.disable();
      } else if (this.isPaused(id)) body.freeze();
      else body.unfreeze();
      body.capture(dt);
    }
  }

  /** No tiene dentro más que metal colado. */
  private isHollow(cup: EntityRecord): boolean {
    const pose = this.poseOf(cup.id) ?? cup.transform;
    return Object.values(this.world.entities).every(
      ({ id, transform }) =>
        id === cup.id ||
        this.isGone(id) ||
        this.casts.get(id)?.cup?.id === cup.id ||
        !isInside(cup, pose, (this.poseOf(id) ?? transform).position),
    );
  }

  // ---------- Colada ----------
  /** Metal líquido del crisol que llevan las pinzas. */
  private get molten(): Casting[] {
    const cup = this.tongs?.entity.id;
    if (cup === undefined) return [];
    return this.castsIn(cup).filter(({ entity }) => this.heat.meltedOf(entity.id) > SLUSH);
  }

  /** Se puede verter en esa pieza el metal que se lleva. */
  canPourMetal(target: EntityRecord): boolean {
    const isOther = target.id !== this.tongs?.entity.id;
    return isOther && cavityOf(target) !== null && this.molten.length > 0;
  }

  /** Empieza a verter lo que lleva el crisol. */
  pourMetal(target: EntityRecord): boolean {
    if (this.colada || !this.canPourMetal(target)) return false;
    const { position } = this.poseOf(target.id) ?? target.transform;
    const [x, , z] = subtract(position, this.tongs!.pose.position);
    const far = Math.hypot(x, z);
    // De derecha a izquierda, para que el crisol no tape el chorro.
    const side: Vec3 = far > 1e-3 ? [z / far, 0, -x / far] : [1, 0, 0];
    this.colada = { target: target.id, side, left: POURING };
    return true;
  }

  private tipCrucible(dt: number): void {
    const { colada, tongs } = this;
    if (!colada) return;
    const target = this.world.entities[colada.target];
    if (!tongs || !target || this.isGone(target.id)) {
      this.colada = null;
      return;
    }
    colada.left -= dt;
    const mouth = toWorld(this.poseOf(target.id) ?? target.transform, gateOf(target));
    const above = add(mouth, [0, POURING_HEIGHT, 0]);
    const goal = pouringPose(cavityOf(tongs.entity)!, 0.5, above, colada.side);
    tongs.pose = interpolate(tongs.pose, goal, dampFactor(8, dt));
    if (colada.left > 0) return;
    this.colada = null;
    let [poured, lost] = [0, 0];
    for (const { entity, parts, sources } of this.molten) {
      const { id } = entity;
      const [celsius, melted] = [this.heat.coreOf(id)!, this.heat.meltedOf(id)];
      const mass = getEntityMass(entity);
      const share = Math.min(1, this.roomIn(target) / solidVolumeOf(entity));
      poured += mass;
      lost += mass * (1 - share);
      if (share < 0.01) continue;
      const kept = scaled(parts, share);
      const metal = { entity: metalPiece(entity, kept), parts: kept, sources };
      this.cast(metal, mouth, target);
      this.heat.recast(metal.entity, celsius, melted);
    }
    this.overflow = poured > 0 ? lost / poured : 0;
  }

  /** m³ que aún caben en un recipiente. */
  private roomIn(cup: EntityRecord): number {
    const model = getPart(cup.type).chemical?.(cup.params);
    const { profile } = cavityOf(cup)!;
    const whole = profileHeight(profile);
    const level = this.castsIn(cup.id).reduce((sum, { height }) => sum + height, 0);
    const left = Math.max(0, whole - level);
    if (model?.kind === 'mould') return volumeOf(model.shape(1)) * left;
    return Math.PI * (radiusAt(profile, level) * 0.96) ** 2 * left;
  }

  /** Parte del metal que no ha cabido en la última colada, una sola vez. */
  takeOverflow(): number {
    const { overflow } = this;
    this.overflow = 0;
    return overflow;
  }

  /** El chorro de metal que cae ahora; null si no cae. */
  get metalStream(): { readonly from: Vec3; readonly to: Vec3; readonly id: EntityId } | null {
    const { colada, tongs } = this;
    const [first] = this.molten;
    const target = colada && this.world.entities[colada.target];
    if (!tongs || !target || !first || colada.left > POURING - TIPPING) return null;
    const { profile } = cavityOf(tongs.entity)!;
    const lip: Vec3 = [profile.at(-1)![0], mouthOf(cavityOf(tongs.entity)!)[1], 0];
    const pose = this.poseOf(target.id) ?? target.transform;
    const from = toWorld(tongs.pose, lip);
    const [, floor] = toWorld(pose, [0, cavityOf(target)!.bottom, 0]);
    return { from, to: [from[0], floor, from[2]], id: first.entity.id };
  }

  /** Cómo está lo que hay en un molde; null si no lo es o está vacío. */
  mouldOf(entity: EntityRecord) {
    const model = getPart(entity.type).chemical?.(entity.params);
    const casts = this.castsIn(entity.id);
    if (model?.kind !== 'mould' || casts.length === 0) return null;
    const top = casts.at(-1)!;
    const filled =
      casts.reduce((sum, { height }) => sum + height, 0) / profileHeight(model.interior.profile);
    const solid = casts.every((one) => this.heat.meltedOf(one.entity.id) < SET);
    const ready = solid && casts.length === 1 && filled > BRIMMING;
    return { filled, solid, ready, metal: top.entity.name, casting: top.entity.id };
  }

  /** Molde en el que está una colada. */
  mouldAround(id: EntityId): EntityRecord | null {
    const cup = this.casts.get(id)?.cup;
    const holder = cup && this.world.entities[cup.id];
    const isMould = holder && getPart(holder.type).chemical?.(holder.params).kind === 'mould';
    return isMould ? holder : null;
  }

  /** La pieza que sale de un molde lleno y frío, y las que se han gastado en ella. */
  unmould(
    entity: EntityRecord,
  ): { piece: EntityRecord; sources: readonly EntityId[]; celsius: number } | null {
    const model = getPart(entity.type).chemical?.(entity.params);
    const state = this.mouldOf(entity);
    if (model?.kind !== 'mould' || !state?.ready) return null;
    const { sources, entity: metal, height } = this.casts.get(state.casting)!;
    const pose = this.poseOf(entity.id) ?? entity.transform;
    const position = add(toWorld(pose, mouthOf(model.interior)), [0, height / 2 + 0.01, 0]);
    const { type, params } = model.piece;
    const { materialId } = metal;
    const piece = createEntity(type, { params, materialId, transform: { position } });
    const name = `${piece.name} de ${metal.name.toLowerCase()}`;
    const celsius = this.heat.coreOf(metal.id)!;
    return { piece: { ...piece, name }, sources, celsius };
  }

  /** De un molde, aunque esté fijo, se puede sacar lo que tiene. */
  canUnmould(entity: EntityRecord): boolean {
    const state = this.mouldOf(entity);
    if (!state?.solid) return false;
    return state.ready || this.canCarry(this.world.entities[state.casting]!);
  }

  /** Una pieza recién sacada del molde sigue tan caliente como estaba en él. */
  keepHot(piece: EntityRecord, celsius: number): void {
    this.heat.recast(piece, celsius, 0);
  }

  // ---------- Pinzas ----------
  /** Medidas, tal como está girada. */
  /** Lo que hay entre dos puntos: se mira de ida, por dónde entra, y de vuelta, por dónde sale. */
  private crossed(from: Vec3, to: Vec3, ignored: readonly EntityId[]): Obstacle[] {
    const total = distance(from, to);
    const enter = (start: Vec3, end: Vec3) => {
      const seen = new Map<EntityId, { readonly far: number; readonly face: Vec3 }>();
      const skipped = new Set(ignored);
      const long = distance(start, end);
      const along = scale(subtract(end, start), 1 / long);
      while (seen.size < MOST_OBSTACLES) {
        const hit = this.physics.castRay(start, along, long, { ignored: skipped });
        if (!hit) return { seen, wall: null };
        if (hit.tag === null || !this.world.entities[hit.tag]) {
          return { seen, wall: { far: distance(start, hit.point), face: hit.normal } };
        }
        seen.set(hit.tag, { far: distance(start, hit.point), face: hit.normal });
        skipped.add(hit.tag);
      }
      return { seen, wall: null };
    };
    const there = enter(from, to);
    // De vuelta, desde la pared si la hay: desde detrás no se vería nada.
    const reach = there.wall === null ? total : Math.max(there.wall.far - 1e-3, 1e-3);
    const back = enter(add(from, scale(subtract(to, from), reach / total)), from);
    const found: Obstacle[] = [...there.seen].map(([id, { far: near, face }]) => {
      const entity = this.world.entities[id]!;
      const out = back.seen.get(id);
      const [width, height, depth] = this.sizeOf(entity);
      const metres = Math.max(0, reach - near - (out?.far ?? reach - near));
      const density = getEntityMass(entity) / (width * height * depth);
      return { id, near, metres, density, faces: [face, out?.face] };
    });
    const { wall } = there;
    return wall === null
      ? found
      : [
          ...found,
          {
            ...{ id: null, near: wall.far, metres: WALL_THICKNESS, density: CONCRETE },
            faces: [wall.face] as const,
          },
        ];
  }

  private sizeOf(entity: EntityRecord): Vec3 {
    const rotation = this.casts.has(entity.id) ? IDENTITY : entity.transform.rotation;
    const { min, max } = boundsOf(this.shapesOf(entity), { position: ZERO, rotation });
    return subtract(max, min);
  }

  /** Se puede llevar con las pinzas: pequeño, suelto y sin nada que lo mueva. */
  canCarry(entity: EntityRecord): boolean {
    const { type, params, anchored, id } = entity;
    const part = getPart(type);
    // Un metal fundido hay que dejar que se enfríe.
    if (this.casts.has(id)) {
      return this.heat.meltedOf(id) < 0.05 && this.sizeOf(entity).every((size) => size <= GRASP);
    }
    if (anchored || this.isGone(id) || part.electrical || part.control) return false;
    const kind = part.chemical?.(params).kind;
    const isCrucible = kind === 'crucible' || kind === 'mould';
    if (part.chemical && !(isCrucible && this.isHollow(entity))) return false;
    if (part.hydraulic?.(params) || part.meter || part.balloon) return false;
    const plan = planMechanisms(this.world).find(({ entities }) => entities.includes(entity));
    if (!plan || plan.entities.length > 1 || plan.connections.length > 0 || canRun(plan))
      return false;
    return this.sizeOf(entity).every((size) => size <= GRASP);
  }

  /** Coge una pieza que esté en uso. Devuelve si ha podido. */
  carry(id: EntityId, pose: Transform): boolean {
    const entity = this.world.entities[id];
    const body = this.casts.get(id)?.body ?? this.mechanismOf.get(id)?.bodyOf(id);
    if (!entity || !body || this.tongs || !this.canCarry(entity)) return false;
    const casting = this.casts.get(id);
    if (casting?.cup) {
      casting.cup = null;
      this.physics.setGhost(casting.body.handle, false);
    }
    body.disable();
    this.tongs = { entity: this.pieceOf(entity), pose };
    return true;
  }

  get carrying(): EntityRecord | null {
    return this.tongs?.entity ?? null;
  }

  moveTongs(pose: Transform): void {
    if (this.tongs && !this.colada) this.tongs.pose = pose;
  }

  /**
   * Suelta lo que se lleva sobre un punto o, si es de un recipiente, por su boca. Devuelve false si
   * no cabe por ella, y entonces lo conserva.
   */
  release(at: Vec3 | null, onto: EntityRecord | null = null): boolean {
    if (!this.tongs || this.colada) return true;
    const { entity, pose } = this.tongs;
    const [width, height, depth] = this.sizeOf(entity);
    let place = at ? add(at, [0, height / 2 + 0.01, 0]) : pose.position;
    const interior = onto && getPart(onto.type).chemical ? cavityOf(onto) : null;
    if (onto && interior && at) {
      const mouth = interior.profile.at(-1)![0];
      // Un lingote es redondo: no tiene esquinas que tropiecen.
      const reach = this.casts.has(entity.id) ? width : Math.hypot(width, depth);
      if (reach / 2 > mouth) return false;
      const top = toWorld(this.poseOf(onto.id) ?? onto.transform, mouthOf(interior));
      place = add(top, [0, height / 2 + 0.005, 0]);
      // Si está vacío, las pinzas llegan hasta el fondo: es muy fino para dejar caer algo encima.
      const base = this.poseOf(onto.id) ?? onto.transform;
      const isFree = !Object.values(this.world.entities).some(({ id, transform }) => {
        if (id === entity.id || id === onto.id) return false;
        const [x, y, z] = toLocal(base, this.poseOf(id)?.position ?? transform.position);
        return Math.hypot(x, z) < mouth && y > interior.bottom && y < mouthOf(interior)[1];
      });
      const lowered = toWorld(base, [0, interior.bottom + height / 2 + 0.004, 0]);
      if (isFree && lowered[1] < place[1]) place = lowered;
    }
    const oven = onto && furnaceOf(onto);
    if (onto && oven && at && this.furnaceAt(at)?.id === onto.id) {
      const base = this.poseOf(onto.id) ?? onto.transform;
      const { min, max } = oven.chamber;
      const half = [width / 2, height / 2, depth / 2].map((n) => n + 0.004);
      if (max.some((n, i) => n - min[i]! < half[i]! * 2)) return false;
      const local = toLocal(base, at).map((n, i) =>
        i === 1 ? min[1] + half[1]! : clamp(n, min[i]! + half[i]!, max[i]! - half[i]!),
      ) as unknown as Vec3;
      place = toWorld(base, local);
    }
    this.tongs = null;
    const puddle = this.casts.get(entity.id);
    if (puddle) puddle.body.place({ position: place, rotation: IDENTITY });
    else
      this.mechanismOf.get(entity.id)?.putDown(entity.id, {
        position: place,
        rotation: entity.transform.rotation,
      });
    return true;
  }

  private isCarried(id: EntityId): boolean {
    // El metal del crisol sigue tocando el crisol.
    return this.tongs?.entity.id === id && this.castsIn(id).length === 0;
  }

  private isWet(entity: EntityRecord): boolean {
    return (this.mixtureOf(entity)?.volume ?? 0) > 0;
  }

  /** °C de una pieza alrededor de un punto del mundo: la media en un trozo de radio `patch`. */
  private surfaceCelsius(built: EntityRecord, point: Vec3, patch: number): number {
    const entity = this.pieceOf(built);
    const { temperature } = rulesOf(this.world.simulation);
    if (this.fire.readingOf(entity.id)?.burning) return FLAME;
    const oven = this.furnaceOf(entity);
    if (oven) {
      const isInside = this.furnaceAt(point)?.id === entity.id;
      return isInside ? oven.celsius : this.shellCelsius(entity);
    }
    const pose = this.poseOf(entity.id) ?? entity.transform;
    const local = toLocal(pose, point);
    const gel = this.dummies.celsiusAt(entity.id, pose, point);
    if (gel) return gel.burning ? FLAME : gel.celsius;
    if (!this.isWet(entity))
      return this.heat.at(entity.id, local, patch, startOf(entity, temperature));
    const inside = this.mixtureOf(entity)!.temperature;
    // Por encima del líquido, el vidrio apenas se calienta.
    const isBelow = local[1] <= this.surfaceHeight(entity);
    return isBelow ? inside : temperature + (inside - temperature) * DRY_GLASS;
  }

  /** °C de un horno por fuera. */
  private shellCelsius(furnace: EntityRecord): number {
    const { temperature } = rulesOf(this.world.simulation);
    return temperature + (this.furnaceOf(furnace)!.celsius - temperature) * SHELL;
  }

  /** Altura del líquido, en el sistema del recipiente. */
  private surfaceHeight(entity: EntityRecord): number {
    const { bottom, profile } = interiorOf(entity)!;
    return bottom + depthAt(profile, this.levelOf(entity));
  }

  /** Lo que marca un termómetro; null si no lo es. */
  meterOf(id: EntityId): MeterReading | null {
    return this.meters.get(id)?.reading ?? null;
  }

  /** Lo que marca el que se lleva en la mano. */
  get handMeter(): MeterReading | null {
    return this.carried?.meter.reading ?? null;
  }

  /** El jugador apunta con un termómetro; con null, lo deja. */
  aimMeter(model: MeterModel | null, origin: Vec3 = ZERO, direction: Vec3 = DOWN): void {
    if (!model) this.carried = null;
    else if (this.carried?.meter.model === model)
      Object.assign(this.carried, { origin, direction });
    else this.carried = { meter: new Thermometer(model), origin, direction };
  }

  /** Empieza de nuevo las gráficas: todas, o la de un termómetro. */
  clearMeters(id?: EntityId): void {
    if (id !== undefined) return this.meters.get(id)?.clear();
    for (const meter of this.meters.values()) meter.clear();
    this.carried?.meter.clear();
  }

  private measure(elapsed: number): void {
    if (this.currentPhase === 'paused') return;
    this.unmeasured += elapsed;
    if (this.unmeasured < MEASURES) return;
    const dt = this.unmeasured;
    this.unmeasured = 0;
    const { temperature } = rulesOf(this.world.simulation);
    for (const id of this.meters.keys()) if (!this.world.entities[id]) this.meters.delete(id);
    for (const entity of Object.values(this.world.entities)) {
      const { id, type, params, transform } = entity;
      const build = getPart(type).meter;
      if (!build || this.isGone(id)) continue;
      const model = build(params);
      const meter = this.meters.get(id) ?? new Thermometer(model);
      meter.model = model;
      this.meters.set(id, meter);
      const pose = this.poseOf(id) ?? transform;
      const from = toWorld(pose, model.origin);
      const isOn = controlOf(this.world, entity) > 0.5 || !getPart(type).control;
      const exposure =
        model.kind === 'probe'
          ? this.touch(from, id)
          : this.look(from, rotate(pose.rotation, [1, 0, 0]), model.ratio, id);
      meter.step(dt, isOn ? exposure : null, temperature);
    }
    if (!this.carried) return;
    const { meter, origin, direction } = this.carried;
    const exposure =
      meter.model.kind === 'probe'
        ? this.prod(origin, direction)
        : this.look(origin, direction, meter.model.ratio);
    meter.step(dt, exposure, temperature);
  }

  /** Lo que ve un termómetro de infrarrojos: todo lo que cae en su cono, también el vidrio. */
  private look(origin: Vec3, direction: Vec3, ratio: number, own?: EntityId): Exposure {
    const { temperature } = rulesOf(this.world.simulation);
    const ignored = new Set(own === undefined ? [] : [own]);
    const ways = coneOf(direction, 0.5 / ratio);
    let [target, point, circle] = ['Laboratorio', null as Vec3 | null, 0];
    const patches = ways.map((way, i) => {
      const hit = this.physics.castRay(origin, way, SIGHT_RANGE, { ignored });
      // La puerta cerrada de un horno no es un cuerpo sólido, pero tapa lo que hay detrás.
      const shut = hit && this.shutFurnaceAt(hit.point);
      const entity = shut ?? (hit?.tag ? this.world.entities[hit.tag] : undefined);
      const far = hit ? distance(origin, hit.point) : SIGHT_RANGE;
      if (i === 0) {
        [point, circle] = [hit?.point ?? null, far / ratio];
        if (entity) target = this.pieceOf(entity).name;
      }
      if (!hit || !entity) return { celsius: temperature, emissivity: ROOM_EMISSIVITY };
      const patch = far / ratio / 2 / Math.sqrt(ways.length);
      const isBurning = this.fire.readingOf(entity.id)?.burning;
      return {
        celsius: shut ? this.shellCelsius(shut) : this.surfaceCelsius(entity, hit.point, patch),
        emissivity: isBurning ? ROOM_EMISSIVITY : emissivityOf(this.pieceOf(entity)),
      };
    });
    return { patches, target, point, circle };
  }

  /** Lo que toca la punta de una sonda: el líquido en el que está, o la pieza en la que se apoya. */
  private touch(point: Vec3, own: EntityId): Exposure {
    const bathed = Object.values(this.world.entities).find((entity) => {
      if (entity.id === own || this.isGone(entity.id) || !interiorOf(entity)) return false;
      const pose = this.poseOf(entity.id) ?? entity.transform;
      return this.isWet(entity) && isInside(entity, pose, point) && this.isUnder(entity, point);
    });
    if (bathed) return this.immerse(bathed, point);
    const hit = this.physics.castRay(point, DOWN, TIP_REACH, { ignored: new Set([own]) });
    const solid = hit?.tag ? this.world.entities[hit.tag] : undefined;
    return solid ? this.contact(solid, hit!.point) : this.breathe(point);
  }

  /** La sonda de la mano: se clava en lo que se mira, si está al alcance. */
  private prod(origin: Vec3, direction: Vec3): Exposure {
    const hit = this.physics.castRay(origin, direction, ARM);
    const entity = hit?.tag ? this.world.entities[hit.tag] : undefined;
    if (!entity) return this.breathe(hit?.point ?? null);
    return this.isWet(entity) ? this.immerse(entity, hit!.point) : this.contact(entity, hit!.point);
  }

  private isUnder(entity: EntityRecord, point: Vec3): boolean {
    const pose = this.poseOf(entity.id) ?? entity.transform;
    return toLocal(pose, point)[1] <= this.surfaceHeight(entity);
  }

  private immerse(entity: EntityRecord, point: Vec3): Exposure {
    const { temperature: celsius } = this.mixtureOf(entity)!;
    return { ...alone(celsius), target: entity.name, point, medium: 'liquid' };
  }

  private contact(entity: EntityRecord, point: Vec3): Exposure {
    const celsius = this.surfaceCelsius(entity, point, TIP);
    return { ...alone(celsius), target: this.pieceOf(entity).name, point, medium: 'solid' };
  }

  private breathe(point: Vec3 | null): Exposure {
    const { temperature } = rulesOf(this.world.simulation);
    const oven = point && this.furnaceAt(point);
    if (oven) {
      const { celsius } = this.furnaceOf(oven)!;
      return { ...alone(celsius), target: oven.name, point, medium: 'air' };
    }
    for (const { length, from, along, model } of point ? this.flames.values() : []) {
      const at = dot(subtract(point!, from), along);
      const aside = distance(point!, add(from, scale(along, at)));
      if (at < 0 || at > length || aside > model.radius) continue;
      return { ...alone(model.celsius), target: 'Llama', point, medium: 'air' };
    }
    return { ...alone(temperature), target: 'Aire', point, medium: 'air' };
  }

  // ---------- Imanes ----------
  /** T en un punto del laboratorio. */
  fieldAt(point: Vec3): Vec3 {
    return this.magnets.fieldAt(point);
  }

  /** Cambia cuando cambia el campo de los imanes. */
  get magnetism(): string {
    return this.magnets.version;
  }

  private attract(dt: number): void {
    const entities = Object.values(this.world.entities).filter(({ id }) => !this.isGone(id));
    this.magnets.locate(entities);
    this.magnets.step(dt, entities);
  }

  private magneticLab(): MagneticLab {
    const mechanism = (id: EntityId) => this.mechanismOf.get(id);
    const gravity = () => this.physics.gravity;
    return {
      get gravity() {
        return gravity();
      },
      poseOf: ({ id, transform }) => mechanism(id)?.poseOf(id, 1) ?? transform,
      bodyOf: (id) => (mechanism(id)?.paused ? null : (mechanism(id)?.bodyOf(id) ?? null)),
      currentOf: (id) => this.readingOf(id)?.current ?? 0,
      nearest: (id, point) => this.physics.nearestOn(id, point),
      push: (id, force, point) => {
        const body = mechanism(id)?.bodyOf(id);
        if (body) mechanism(id)!.pushAt(body, force, point);
      },
      setFlux: (id, flux) => mechanism(id)?.setFlux(id, flux),
    };
  }

  // ---------- Aparatos ----------
  /** Lo que cuenta un aparato de medida o un experimento; null si no lo es. */
  gaugeOf(id: EntityId): ApparatusReading | null {
    return this.bench.of(id)?.reading ?? null;
  }

  /** Las notas que le llegan al jugador, con su Doppler. `dt`: s desde la vez anterior. */
  tonesHeard(dt: number): readonly Heard[] {
    const ear = this.eye;
    const moved = scale(subtract(ear, this.lastEar ?? ear), 1 / Math.max(dt, 1e-3));
    this.lastEar = ear;
    // Subir a un coche o volver al laboratorio es un salto, no un viaje.
    const velocity: Vec3 = Math.hypot(...moved) < 120 ? moved : [0, 0, 0];
    return mix(soundsAt(this.around, this.bench.all, ear, velocity));
  }
  private lastEar: Vec3 | null = null;

  /** El aparato en sí, para dibujar lo que hace. */
  apparatusOf(id: EntityId): Apparatus | null {
    return (this.replay.isOn ? this.replay.deviceOf(id) : null) ?? this.bench.of(id);
  }

  /** Lo que los aparatos pueden saber del laboratorio. */
  private cableEnds(): CableEnd[] {
    const { entities, connections } = this.world;
    return Object.values(connections).flatMap((link) => {
      if ((link.kind !== 'wire' && link.kind !== 'cord') || !link.b || !link.terminals) return [];
      const current = this.cableCurrent(link);
      return [link.a, link.b].flatMap((piece, i) => {
        const entity = entities[piece];
        const end = entity && lineEnd(link, entity, link.terminals![i]!);
        if (!end) return [];
        const pose = this.poseOf(piece) ?? entity.transform;
        const direction = rotate(pose.rotation, end.direction);
        return [{ cable: link.id, piece, at: toWorld(pose, end.point), direction, current }];
      });
    });
  }

  private surroundings(): Surroundings {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const lab = this;
    return {
      get rules() {
        return rulesOf(lab.world.simulation);
      },
      get entities() {
        return Object.values(lab.world.entities);
      },
      isActive: (id) => {
        const mechanism = lab.mechanismOf.get(id);
        return mechanism !== undefined && !lab.isNudged(mechanism.plan) && !lab.isGone(id);
      },
      poseOf: ({ id, transform }) => lab.mechanismOf.get(id)?.poseOf(id, 1) ?? transform,
      controlOf: (entity) =>
        lab.pressed === entity.id && getPart(entity.type).control?.momentary
          ? getPart(entity.type).control!.max
          : controlOf(lab.world, entity),
      readingOf: (id) => lab.readingOf(id),
      cableEnds: () => lab.cableEnds(),
      windAt: (point) => lab.windAt(point),
      loadOn: (entity, dt) =>
        lab.isActive(entity.id)
          ? lab.physics.pressOn(entity.id) / dt
          : lab.stackedOn(entity) * lab.physics.weight,
      tensionOn: (id) => {
        const pulls = Object.values(lab.world.connections)
          .filter((link) => link.kind === 'rope' && linkedPieces(link).includes(id))
          .map((link) => lab.ropeReading(link)?.tension ?? 0);
        return pulls.length > 0 ? Math.max(...pulls) : null;
      },
      cast: (from, to, own) => {
        const along = subtract(to, from);
        const far = Math.hypot(...along);
        const options = { ignored: new Set([own]), people: true };
        const hit = lab.physics.castRay(from, scale(along, 1 / far), far, options);
        if (!hit) return null;
        const id = hit.tag !== null && lab.world.entities[hit.tag] ? hit.tag : null;
        const body = id && lab.mechanismOf.get(id)?.bodyOf(id);
        const arm = body ? subtract(hit.point, body.center) : ZERO;
        const velocity = body ? add(body.velocity, cross(body.angularVelocity, arm)) : ZERO;
        return { id, point: hit.point, distance: distance(from, hit.point), velocity };
      },
      crossed: (from, to, ignored) => lab.crossed(from, to, ignored),
      gelAlong: (from, along, reach) => lab.dummies.hitsAlong(from, along, reach, lab.dummyScene),
      dummyOf: (id) => {
        const entity = lab.world.entities[id];
        return entity && isDummy(entity) ? lab.dummies.statsOf(entity) : null;
      },
      get airPressure() {
        return airPressure(rulesOf(lab.world.simulation).air);
      },
      pressureAt: (point) => lab.vacuumAt(point) ?? airPressure(rulesOf(lab.world.simulation).air),
      steamWithin: (contains) =>
        Object.values(lab.world.entities).reduce((sum, entity) => {
          if (!isGlass(entity) || !lab.isActive(entity.id)) return sum;
          if (!contains(lab.poseOf(entity.id)!.position)) return sum;
          return sum + ((lab.mixtureOf(entity)?.steam ?? 0) * 1000) / (WATER_MOLAR * 1e6);
        }, 0),
      inflate: (point, within, gas, moles) => {
        let [nearest, least]: [Balloon | EntityId | null, number] = [null, within];
        for (const { id, type } of Object.values(lab.world.entities)) {
          if (!getPart(type).balloon || lab.isGone(id)) continue;
          const balloon = lab.mechanismOf.get(id)?.balloonAt(id);
          const away = distance(lab.poseOf(id)!.position, point) - (balloon?.reading.radius ?? 0);
          if (away < least) [nearest, least] = [balloon ?? id, away];
        }
        // El que aún no estaba en uso empieza a estarlo: si no, se perdería el gas.
        if (typeof nearest === 'string') lab.wake(nearest);
        else nearest?.add(gas, moles);
        return nearest !== null;
      },
      outputSpin: (id) => lab.outputSpin(id),
      drive: (id, command) => lab.mechanismOf.get(id)?.command(id, command),
      generate: (id, watts) => lab.mechanismOf.get(id)?.generate(id, watts),
      shake: (id, offset, dt) => {
        lab.loosenPile(id, dt);
        lab.mechanismOf.get(id)?.shake(id, offset, dt);
      },
      hit: (id, point, impulse, breaks) => lab.strike(id, point, impulse, breaks),
      blast: (id, joules) => lab.setOff(id, joules),
      isShielded: (from, to) => lab.isShielded(from, to),
      fieldAt: (point, own) => lab.magnets.fieldAt(point, own),
      depthAt: (point) => lab.depthAt(point),
    };
  }

  /** kg de lo que hay apilado sobre una pieza, con todo parado: sin física no hay fuerzas. */
  private stackedOn(base: EntityRecord): number {
    const boxOf = (entity: EntityRecord): Bounds =>
      boundsOf(getEntityShapes(entity), entity.transform);
    const pending = Object.values(this.world.entities).filter(
      ({ id, anchored }) => id !== base.id && !anchored && !this.isActive(id) && !this.isGone(id),
    );
    const boxes = new Map(pending.map((entity) => [entity, boxOf(entity)]));
    let total = 0;
    let tops: Bounds[] = [boxOf(base)];
    while (tops.length > 0) {
      const next: Bounds[] = [];
      for (const [entity, { min, max }] of boxes) {
        const [x, z] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
        const isOn = tops.some(
          (top) =>
            Math.abs(min[1] - top.max[1]) < 0.01 &&
            x > top.min[0] &&
            x < top.max[0] &&
            z > top.min[2] &&
            z < top.max[2],
        );
        if (!isOn) continue;
        total += getEntityMass(entity) + (this.mixtureOf(entity)?.volume ?? 0);
        next.push({ min, max });
        boxes.delete(entity);
      }
      tops = next;
    }
    return total;
  }

  /** m de líquido por encima de un punto, y su densidad; null si está al aire. */
  private depthAt(point: Vec3): { readonly depth: number; readonly density: number } | null {
    for (const entity of Object.values(this.world.entities)) {
      if (this.isGone(entity.id)) continue;
      const interior = interiorOf(entity);
      if (!interior) continue;
      const pose = this.poseOf(entity.id) ?? entity.transform;
      const isTank = getPart(entity.type).hydraulic !== undefined;
      if (!isTank && !this.isWet(entity)) continue;
      const local = toLocal(pose, point);
      if (local[1] < interior.bottom || !isWithinWalls(interior, local)) continue;
      const level = this.levelOf(entity);
      const depth = isTank
        ? level * profileHeight(interior.profile)
        : depthAt(interior.profile, level);
      const below = interior.bottom + depth - local[1];
      if (below > 0) return { depth: below, density: WATER };
    }
    return null;
  }

  /** Se puede coger con la mano: es de vidrio, no lleva llave y tiene algo que verter. */
  canHold(entity: EntityRecord): boolean {
    const model = getPart(entity.type).chemical?.(entity.params);
    // Con un globo en la boca no hay por dónde verter.
    if (this.mechanismOf.get(entity.id)?.isCapped(entity.id)) return false;
    return model?.kind === 'vessel' && !model.outlet && this.mixtureOf(entity)!.volume > 0;
  }

  /** Coge un recipiente que esté en marcha. Devuelve si ha podido. */
  hold(id: EntityId): boolean {
    const entity = this.world.entities[id];
    if (!entity || !this.mechanismOf.has(id) || !this.canHold(entity)) return false;
    this.unattended = false;
    this.held = new HeldVessel(entity, interiorOf(entity)!, this.poseOf(id)!);
    return true;
  }

  /**
   * Echa un sólido en un recipiente que funcione: los gramos que se digan o, si no, una cucharada,
   * más grande cuanto mayor es él.
   * Devuelve los gramos; 0 si está seco o ya no se disuelve más.
   */
  spoon(id: EntityId, substance: number, grams: number | null = null): number {
    const mixture = this.mechanismOf.get(id)?.mixtureOf(id);
    const powder = SUBSTANCES[substance];
    if (!mixture || !powder?.solid) return 0;
    const { mass } = powder.solid;
    const moles = grams === null ? SPOON * mixture.capacity : grams / mass;
    return mixture.dissolve(powder, moles) * mass;
  }

  /** Con todo detenido, un recipiente no cuenta lo que le llega hasta que empieza a usarse. */
  private stir(id: EntityId): void {
    const entity = this.world.entities[id];
    if (entity && !this.mechanismOf.has(id) && isGlass(entity)) this.stirred.add(id);
  }

  /** Los que hay que empezar a usar, desde la última vez que se preguntó. */
  takeStirred(): EntityId[] {
    const ids = [...this.stirred];
    this.stirred.clear();
    return ids;
  }

  /**
   * Vuelca un recipiente en otro sin cogerlo: hasta que se vacía o el otro se llena. Los dos tienen
   * que estar en uso. Devuelve si ha empezado.
   */
  pourOver(from: EntityId, to: EntityId): boolean {
    if (!this.mechanismOf.has(to) || !this.hold(from)) return false;
    const pose = this.poseOf(from)!;
    const [x, , z] = subtract(this.poseOf(to)!.position, pose.position);
    const away = Math.hypot(x, z);
    const side: Vec3 = away > 1e-3 ? [x / away, 0, z / away] : [1, 0, 0];
    const [px, py, pz] = pose.position;
    this.moveHand({ position: [px, py + LIFTED, pz], rotation: pose.rotation }, side);
    this.pourInto(to);
    this.unattended = true;
    return true;
  }

  /** Lo deja donde estaba. */
  putBack(): void {
    this.unattended = false;
    this.held = null;
  }

  /** Lo que lleva el jugador en la mano; no lo que se vuelca solo. */
  get holding(): EntityRecord | null {
    return this.unattended ? null : (this.held?.entity ?? null);
  }

  /** Pendiente de la superficie del líquido de un recipiente que se está inclinando. */
  slopeOf(id: EntityId): number {
    return this.held?.entity.id === id ? this.held.slope : 0;
  }

  /** `side`: hacia dónde se vuelca, en horizontal. */
  moveHand(pose: Transform, side: Vec3): void {
    this.hand = { pose, side };
  }

  /** Vierte lo que se lleva en la mano en otro recipiente, hasta que se le diga null. */
  pourInto(id: EntityId | null): void {
    // Lo que se vuelca solo no depende de lo que se mire ni de ninguna tecla.
    if (this.unattended) return;
    const entity = id === null ? undefined : this.world.entities[id];
    const isVessel = entity !== undefined && this.mixtureOf(entity) !== null;
    if (this.held) this.held.target = isVessel && id !== this.held.entity.id ? id : null;
  }

  /** Derrama lo que se lleva en la mano encima de un punto, hasta que se le diga null. */
  spill(spot: Vec3 | null): void {
    if (this.held && !this.unattended) this.held.spot = spot;
  }

  /** Mueve lo que se lleva en la mano y, si está sobre otro recipiente, lo vierte. */
  private tip(dt: number): void {
    const { held, hand } = this;
    if (!held) return;
    held.poured = null;
    const mixture = this.mixtureOf(held.entity)!;
    if (hand && held.spot && held.target === null && mixture.volume > 0) {
      const above = add(held.spot, [0, SPILLING, 0]);
      const goal = pouringPose(held.interior, mixture.level, above, hand.side);
      const isFree = this.mechanismOf.get(held.entity.id)?.paused === false;
      if (held.lean(goal, SPILLING, dt) && isFree) {
        held.poured = mixture.take((mixture.capacity / POUR_TIME) * dt);
      }
      return;
    }
    const target = held.target === null ? undefined : this.world.entities[held.target];
    const into = target && this.mixtureOf(target);
    // Lleno, no cabe más: se para antes de que rebose.
    if (!hand || !target || !into || mixture.volume <= 0 || into.level >= FULL) {
      if (this.unattended) return this.putBack();
      if (hand) held.approach(hand.pose, dt);
      return;
    }
    const within = interiorOf(target)!;
    const mouth = toWorld(this.poseOf(target.id)!, mouthOf(within));
    const goal = pouringPose(held.interior, mixture.level, mouth, hand.side);
    const room = into.capacity * FULL - into.volume;
    const isWorking = [held.entity.id, target.id].every(
      (id) => this.mechanismOf.get(id)?.paused === false,
    );
    if (held.lean(goal, within.profile.at(-1)![0], dt) && isWorking) {
      held.poured = mixture.take(Math.min((mixture.capacity / POUR_TIME) * dt, room));
    }
  }

  private tippedFrom(mechanism: Mechanism) {
    const { held } = this;
    if (!held?.poured || this.mechanismOf.get(held.entity.id) !== mechanism) return [];
    return [{ id: held.entity.id, point: held.lip, portion: held.poured }];
  }

  /** Lo que cae dentro de un recipiente lo llena, aunque sea de otro mecanismo. */
  private pourJets(): void {
    for (const { target, portion } of this.jets) {
      if (target === null) continue;
      this.stir(target);
      this.mechanismOf.get(target)?.pour(target, portion);
    }
  }

  /** Lo que está en el agua de un depósito flota o se hunde, y hace subir su nivel. */
  private float(dt: number): void {
    for (const { floaters } of this.mechanisms) {
      for (const { body } of floaters) body.stopPushing();
    }
    this.afloat.clear();
    const basins = this.mechanisms.flatMap((mechanism) =>
      mechanism.paused
        ? []
        : mechanism.plan.entities.flatMap((entity) => {
            const interior = interiorOf(entity);
            const level = mechanism.levelOf(entity.id);
            const isVessel = level === null && this.isWet(entity);
            if (!interior || (level === null && !isVessel)) return [];
            // Lo que se lleva en la mano no está quieto: nada flota en él.
            if (isVessel && (this.isGone(entity.id) || this.held?.entity.id === entity.id))
              return [];
            const depth = isVessel
              ? depthAt(interior.profile, this.levelOf(entity))
              : level! * profileHeight(interior.profile);
            const pose = this.poseOf(entity.id)!;
            return [{ mechanism, basin: { id: entity.id, pose, interior, depth } }];
          }),
    );
    const gravity = this.physics.weight;
    for (const { mechanism: holder, basin } of basins) {
      const own = holder.bodyOf(basin.id);
      // Dentro de un barco no hay agua de fuera, aunque quede por debajo de la superficie.
      const dry = basins
        .filter(({ basin: other }) => other !== basin && isAfloatIn(other, basin))
        .map(({ basin: other }) => other);
      let displaced = 0;
      for (const mechanism of basin.depth > 0 ? this.mechanisms : []) {
        if (mechanism.paused) continue;
        for (const { body, hull } of mechanism.floaters) {
          const pose = body.poseAt(1);
          if (body === own || !isNear(hull, pose, basin)) continue;
          const mine = new Set(hull.hollows.map(({ entity }) => entity.id));
          const others = dry.filter(({ id }) => !mine.has(id));
          const wet = submerge(hull, pose, basin, others);
          if (!wet) continue;
          displaced += wet.volume;
          pushUp(body, wet, gravity, dt);
          const before = this.afloat.get(body) ?? 0;
          this.afloat.set(body, before + wet.volume);
          for (const hollow of hull.hollows) {
            const { id } = hollow.entity;
            const room = (1 - this.levelOf(hollow.entity)) * hollow.capacity;
            const entering = Math.min(flooding(hollow, pose, basin, gravity) * dt, room);
            if (entering <= 0) continue;
            mechanism.pour(id, waterPortion(entering * 1000));
            holder.drain(basin.id, entering);
          }
        }
      }
      holder.displace(basin.id, displaced);
    }
  }

  /** N con los que el agua empuja hacia arriba el cuerpo de una pieza; null si no la toca. */
  liftOf(id: EntityId): number | null {
    const body = this.mechanismOf.get(id)?.bodyOf(id);
    const volume = body && this.afloat.get(body);
    return volume ? volume * WATER * this.physics.weight : null;
  }

  /** Los ganchos cerrados agarran lo que tocan, aunque sea de otro mecanismo; abiertos, lo sueltan. */
  private grip(): void {
    this.dropLostGrips();
    for (const mechanism of this.mechanisms) {
      if (mechanism.paused) continue;
      for (const hook of mechanism.plan.entities) {
        if (!getPart(hook.type).grips) continue;
        const closed = controlOf(this.world, hook) > 0.5;
        const grip = this.grips.get(hook.id);
        if (grip && !closed) this.letGo(hook.id, grip);
        if (grip || !closed) continue;
        const body = mechanism.bodyOf(hook.id);
        if (body) this.grab(hook.id, mechanism, body);
      }
    }
  }

  private grab(hook: EntityId, holder: Mechanism, body: DynamicBody): void {
    for (const { tag, other, movable, point } of this.physics.contactsOf(body.handle)) {
      if (tag !== hook || !movable || other === null) continue;
      const held = this.mechanismOf.get(other);
      // Lo de su propio mecanismo ya está unido a él de otra forma.
      const target = held && held !== holder && !held.paused ? held.bodyOf(other) : null;
      if (!target) continue;
      const release = this.physics.attach(body.handle, target.handle, point);
      holder.setHeld(hook, target);
      this.grips.set(hook, { holder, held: held!, release });
      return;
    }
  }

  private letGo(hook: EntityId, { holder, release }: Grip): void {
    release();
    holder.setHeld(hook, null);
    this.grips.delete(hook);
  }

  /** Si uno de los dos mecanismos ya no funciona, su unión se fue con él. */
  private dropLostGrips(): void {
    for (const [hook, grip] of this.grips) {
      if (!this.mechanisms.includes(grip.holder) || !this.mechanisms.includes(grip.held)) {
        this.letGo(hook, grip);
      }
    }
  }

  /** Solo actúa cuando la señal cambia: mientras tanto, la persiana se puede usar a mano. */
  private commandDoor(): void {
    const called = this.activeEntities.some(({ id, type, params }) => {
      const threshold = getPart(type).opensDoor?.(params);
      return threshold !== undefined && Math.abs(this.readingOf(id)?.voltage ?? 0) >= threshold;
    });
    if (called !== this.doorCalled) this.door.setOpen(called);
    this.doorCalled = called;
  }

  /** Acaban de cambiar piezas y `surfacesNear` aún no las ve: hay que esperar un paso. */
  get stale(): boolean {
    return this.physics.stale;
  }

  /** Lo sólido que un cable tiene a menos de `reach` m, o en lo que se ha metido. */
  surfacesNear(point: Vec3, reach: number) {
    return this.physics.surfacesNear(point, reach);
  }

  /** Superficie que se ve en una dirección (unitaria) desde un punto. */
  pick(origin: Vec3, direction: Vec3, ignored?: ReadonlySet<EntityId>): SurfaceHit | null {
    const hit = this.physics.castRay(origin, direction, PICK_DISTANCE, { ignored });
    for (const mechanism of this.mechanisms) {
      const astro = mechanism.pickAstro(origin, direction);
      const reach = hit ? distance(origin, hit.point) : PICK_DISTANCE;
      if (!astro || astro.far > reach || ignored?.has(astro.id)) continue;
      const point = add(origin, scale(direction, astro.far));
      return { point, normal: scale(direction, -1), target: this.world.entities[astro.id]! };
    }
    if (!hit) return null;
    const { point, normal, tag } = hit;
    const owner = tag ?? (hit.body !== null ? this.dummies.ownerOf(hit.body) : null);
    const target = (owner !== null && this.world.entities[owner]) || null;
    return { point, normal, target, onDoor: tag === DOOR_TAG, onGate: tag === GATE_TAG };
  }

  /** El maniquí caído que hay casi en ese punto: brazos y piernas son finos para apuntarles. */
  dummyBeside(point: Vec3): EntityRecord | null {
    const id = this.dummies.nearest(point, 0.3);
    return (id !== null && this.world.entities[id]) || null;
  }

  /** Superficie del agua de un depósito que se ve en una dirección, desde arriba. */
  pickWater(origin: Vec3, direction: Vec3, ignored?: ReadonlySet<EntityId>): SurfaceHit | null {
    if (direction[1] >= 0) return null;
    for (const entity of Object.values(this.world.entities)) {
      const { id, type, params } = entity;
      if (ignored?.has(id) || getPart(type).hydraulic?.(params).model.kind !== 'tank') continue;
      const [level, interior] = [this.levelOf(entity), interiorOf(entity)!];
      if (level <= 0) continue;
      const pose = this.poseOf(id)!;
      const surface = toWorld(pose, [
        0,
        interior.bottom + level * profileHeight(interior.profile),
        0,
      ]);
      const far = (surface[1] - origin[1]) / direction[1];
      const point = add(origin, scale(direction, far));
      if (far <= 0 || !isWithinWalls(interior, toLocal(pose, point))) continue;
      return { point, normal: [0, 1, 0], target: null };
    }
    return null;
  }

  /**
   * En qué se metería un grupo de piezas puesto así: la pieza (null, el escenario), o null si en
   * nada. No cuentan las propias piezas, lo que está unido a ellas ni lo que se está moviendo.
   */
  overlapOf(
    pieces: readonly EntityRecord[],
    links: readonly ConnectionRecord[],
  ): { id: EntityId | null } | null {
    const ids = new Set(pieces.map(({ id }) => id));
    const ignored = new Set<string>(ids);
    for (const { a, b } of [...links, ...Object.values(this.world.connections)]) {
      if (b === null) continue;
      if (ids.has(a)) ignored.add(b);
      if (ids.has(b)) ignored.add(a);
    }
    for (const id of Object.keys(this.world.entities)) if (this.isActive(id)) ignored.add(id);
    for (const other of Object.values(this.world.entities)) {
      if (ids.has(other.id) || this.isActive(other.id)) continue;
      if (pieces.some((piece) => teethClash(piece, other))) return { id: other.id };
    }
    const shapes = pieces.flatMap((piece) =>
      getEntityShapes(piece).map((placed) => ({ ...placed, ...compose(piece.transform, placed) })),
    );
    const found = this.physics.deepestOverlap(shapes, ignored, OVERLAP_TOLERANCE);
    if (!found) return null;
    return { id: found.tag !== null && this.world.entities[found.tag] ? found.tag : null };
  }

  /**
   * Cuánto hay que mover un grupo de piezas para que no se meta en el suelo, las paredes ni el
   * techo: cero si ya cabe, o null si ni así. No mira las demás piezas.
   */
  pushOut(pieces: readonly EntityRecord[]): Vec3 | null {
    const all = new Set<string>(Object.keys(this.world.entities));
    for (const { id } of pieces) all.add(id);
    let moved: Vec3 = ZERO;
    for (let attempt = 0; attempt < PUSHES; attempt++) {
      const shapes = pieces.flatMap((piece) =>
        getEntityShapes(piece).map((placed) => {
          const { position, rotation } = compose(piece.transform, placed);
          return { ...placed, rotation, position: add(position, moved) };
        }),
      );
      const { min, max } = boundsOf(shapes);
      // Bajo el suelo no hay nada, salvo el sótano: por hondo que esté, se sale hacia arriba.
      const floor = floorUnder(scale(add(min, max), 0.5));
      if (min[1] < floor - OVERLAP_TOLERANCE) {
        moved = add(moved, [0, floor - min[1], 0]);
        continue;
      }
      const found = this.physics.deepestOverlap(shapes, all, OVERLAP_TOLERANCE);
      if (found) {
        moved = add(moved, scale(found.out, found.depth));
        continue;
      }
      const center = scale(add(min, max), 0.5);
      const isInside = this.level.cameraZones.some((zone) =>
        center.every((n, i) => n > zone.min[i as 0] - EDGE && n < zone.max[i as 0] + EDGE),
      );
      return isInside ? moved : null;
    }
    return null;
  }

  /** Avanza la partida. */
  advance(delta: number, intent: PlayerIntent): void {
    // Se está viendo lo que ya ha pasado.
    if (this.replay.isOn) return;
    this.alpha = this.stepper.advance(delta, (dt) => {
      const { remote } = this;
      if (remote !== null) {
        const { forward, strafe: side, climb = 0, turn = 0 } = intent;
        if (!this.pilot(remote, { forward, side, climb, turn })) this.remote = null;
      }
      // Quien lleva el mando se queda donde está.
      const still = { ...intent, forward: 0, strafe: 0, jump: false, sprint: false };
      if (intent.jump) this.catapult.rider?.open();
      this.player.weight = this.rigs.plaza.shareAt(this.player.position);
      this.player.beforeStep(dt, remote === null ? intent : still);
      if (this.riding !== null) this.steer(this.riding, intent);
      this.door.beforeStep(dt);
      this.gate.beforeStep(dt, this.seat?.position ?? null);
      this.domeDoor.beforeStep(dt);
      this.sense();
      this.grip();
      this.float(dt);
      this.attract(dt);
      for (const mechanism of this.mechanisms) mechanism.beforeStep(dt);
      this.catchUp(dt);
      this.detonate();
      this.burn(dt);
      this.commandDoor();
      this.tip(dt);
      this.pourJets();
      this.heatVessels(dt);
      this.conduct(dt);
      this.measure(dt);
      this.tow(dt);
      this.dents.step(dt, this.dentScene);
      this.throwCargo(dt);
      this.dummies.hold(dt, this.dummyScene);
      this.physics.step(dt);
      this.player.afterStep();
      if (this.playerMayBeBlocked) this.player.escapeObstacles();
      this.playerMayBeBlocked = false;

      if (this.currentPhase === 'running') this.time += dt;
      if (this.currentPhase !== 'paused') this.blowing += dt;
      for (const mechanism of this.mechanisms) mechanism.afterStep(dt);
      this.tower.step(dt, this.towerScene);
      this.crusher.step(dt);
      for (const rig of this.rigList) rig.step(dt);
      this.tesla.step(dt, this.teslaScene);
      this.cannons.step(dt, this.around, this.bench.all);
      this.handGun.step(dt, this.around, this.bench.all);
      this.cloud.step(dt);
      this.tipCrucible(dt);
      this.carryCasts(dt);
      this.cuts.step(dt, (id) => this.isPaused(id));
      this.dummies.step(dt, (id) => this.isPaused(id));
      if (!this.safe) this.dummies.feel(dt, this.dummyScene, this.physics.gravity);
      this.clock(dt);
      this.countRings(dt);
      if (this.currentPhase !== 'paused') this.bench.step(dt, Object.values(this.world.entities));
      this.record(dt);
    });
    const seat = this.seat;
    if (seat) this.player.ride(seat.position);
    if (this.rigs.centrifuge.takeArrival()) this.player.getOff([CENTRIFUGE_EXIT]);
    this.rideLift();
    this.rideCatapult();
    // Lo que se apagó con todo detenido vuelve a su sitio cuando deja de girar.
    const isDone = (mechanism: Mechanism) => mechanism.power === 'cut' && !mechanism.coasting;
    if (this.currentPhase === 'stopped' && this.mechanisms.some(isDone)) this.rebuild();
  }

  /** El cronómetro de la recta sigue al coche que se conduce. */
  private clock(dt: number): void {
    const { riding } = this;
    const vehicle = riding === null ? null : this.vehicleOf(riding);
    if (!vehicle || this.isPaused(riding!) || this.sledOf(riding!)) return;
    // La de la física: la que se dibuja va suavizada, y a tirones respecto a los pasos.
    const { position, rotation } = this.mechanismOf.get(riding!)!.poseOf(riding!, 1)!;
    const [x, , z] = position;
    this.chrono.step(dt, z, x - ROAD.x, Math.abs(vehicle.speed));
    this.leap.step(dt, {
      position,
      airborne: vehicle.grounded === 0,
      speed: Math.abs(vehicle.speed),
      upright: rotate(rotation, UP)[1],
    });
  }

  /** El circuito de aros sigue a lo que se conduce o se pilota. */
  private countRings(dt: number): void {
    const craft = this.riding ?? this.remote;
    if (craft !== this.hooped) this.hoops.reset();
    this.hooped = craft;
    if (craft === null || this.isPaused(craft)) return;
    const pose = this.mechanismOf.get(craft)?.poseOf(craft, 1);
    if (pose) this.hoops.step(dt, pose.position);
  }

  /** Cómo va la vuelta a los aros, y con qué; null si no se vuela por ahí. */
  get rings(): (RingsReading & { readonly craft: EntityId }) | null {
    const craft = this.riding ?? this.remote;
    const position = craft === null ? null : this.poseOf(craft)?.position;
    if (craft === null || !position) return null;
    const reading = this.hoops.readingAt(position);
    const flies = craft === this.remote || Boolean(this.vehicleOf(craft)?.flight);
    const isThere = flies && position[1] > 3 && position[2] > ROAD.from;
    return reading.state !== 'ready' || isThere ? { ...reading, craft } : null;
  }

  /** El último salto, o cuánto falta para la rampa; null si no se va por su pista. */
  get jump(): JumpReading | null {
    const { reading } = this.leap;
    if (this.riding === null || !reading) return null;
    if (reading.state !== 'ready') return reading;
    const [x, , z] = this.poseOf(this.riding)!.position;
    const isThere = Math.abs(x - JUMP.x) < JUMP.halfWidth + 6 && z > ROAD.from;
    return isThere ? reading : null;
  }

  /** Lo que marca el cronómetro; null si no se conduce por la carretera. */
  get sprint(): SprintReading | null {
    const { reading } = this.chrono;
    const isOut = reading !== null && reading.distance > ROAD.from - COURSE.start;
    return this.riding !== null && isOut ? reading : null;
  }

  /** Lo que se pilota, si tiene alas. */
  get flown(): Flown | null {
    const reading = this.riding === null ? null : this.vehicleOf(this.riding);
    if (!reading?.flight) return null;
    const { isPlane, altitude, velocity } = reading.flight;
    const nose = rotate(this.poseOf(this.riding!)!.rotation, [0, 0, -1]);
    const isMoving = reading.speed > ON_COURSE;
    const course = bearingOf(isMoving ? velocity : nose);
    return { isPlane, altitude, course, grounded: reading.grounded };
  }

  private steer(id: EntityId, intent: PlayerIntent): void {
    const { forward, strafe, jump, rockets, dive, aim, stick } = intent;
    const flown = aim ? this.flown : null;
    // En el suelo, la rueda de delante también va hacia donde se apunta.
    const rolls = flown !== null && flown.grounded > 0 && this.vehicleOf(id)!.speed > 0;
    const towards = rolls ? clamp(-2 * shortest(aim!.yaw - flown.course.yaw), -1, 1) : 0;
    const input = {
      ...(aim && { aim }),
      ...(stick && { stick }),
      forward,
      turn: strafe || towards,
      brake: jump,
      boost: rockets === true,
      dive: dive === true,
    };
    this.mechanismOf.get(id)?.drive(id, input);
  }

  /** Altura a la que se dibuja la base de la persiana. */
  get doorLift(): number {
    return this.door.liftAt(this.alpha);
  }

  /** m que ha corrido la puerta de la valla. */
  get gateSlide(): number {
    return this.gate.slideAt(this.alpha);
  }

  /** Ojos del jugador en el instante que se dibuja. */
  get eye(): Vec3 {
    return (this.replay.isOn && this.replay.seen?.eye) || this.player.eyeAt(this.alpha);
  }

  dispose(): void {
    this.physics.dispose();
  }
}

/** s entre dos medidas de los termómetros. */
const MEASURES = 0.099;
/** °C de una llama de madera o de papel. */
const FLAME = 850;
/** Parte del calor del líquido que llega al vidrio seco. */
const DRY_GLASS = 0.4;
/** Lo que irradian el suelo, las paredes y las llamas con su hollín. */
const ROOM_EMISSIVITY = 0.95;
/** m a los que ve un termómetro de infrarrojos, y a los que llega el brazo con una sonda. */
const SIGHT_RANGE = 60;
const ARM = 2.5;
/** Con la que se pregunta por la llama del soplete que se lleva en la mano. */
export const HAND_TORCH = 'hand-torch';
/** m a los que se cruzan la mirada y el cañón de mano si no hay nada delante. */
const GUN_SIGHT = 40;
/** m a los que llega la mano con el soplete, y a los que va su boquilla si no se mira nada cerca. */
const TORCH_ARM = 2.2;
/** m del trozo del que se lee la temperatura con el soplete en la mano, y °C que ya se notan. */
const TORCH_PATCH = 0.01;
const NOTICED = 3;
const TORCH_REST = 1.2;
/** Parte de la llama que queda entre la boquilla y lo que se calienta. */
const TORCH_GAP = 0.45;
/** Lo que se ladea la llama por cada metro que avanza. */
const TORCH_SLANT = 1.2;
/** m de la punta de una sonda, y lo que le puede faltar para tocar. */
const TIP = 0.001;
const TIP_REACH = 0.015;
/** °C de diferencia con el laboratorio que merece la pena repartir. */
const NOTICEABLE = 0.2;
/** m a los que dos piezas ya se tocan. */
const TOUCH = 0.002;
/** W/(m²·K) entre dos caras apoyadas, y entre una y el agua que se mueve a su alrededor. */
const JOINT = 4000;
const WATER_FILM = 2000;
/** m²·K/W de la pared de un vaso. */
const VESSEL_WALL = 0.004;
/** m que abarcan unas pinzas. */
const GRASP = 0.35;

/** m² que comparten dos cajas que se tocan; 0 si no llegan. */
function contactArea(a: Bounds, b: Bounds): number {
  const shared = a.min.map((low, i) => Math.min(a.max[i]!, b.max[i]!) - Math.max(low, b.min[i]!));
  if (shared.some((n) => n < -TOUCH)) return 0;
  // El más estrecho es a través de la junta: los otros dos son su cara.
  const [, ...face] = shared.map((n) => Math.max(n, 1e-3)).sort((x, y) => x - y) as unknown as Vec3;
  return face[0] * face[1]!;
}

/** Parte de su caja que llena una pieza: una bola apoya menos que un cubo. */
function fullness(entity: EntityRecord, boxes: ReadonlyMap<EntityId, Bounds>): number {
  const { min, max } = boxes.get(entity.id)!;
  const box = max.reduce((product, n, i) => product * (n - min[i]!), 1);
  return Math.min(1, solidVolumeOf(entity) / box);
}

/** °C con los que se reconoce lo que sale más frío que el laboratorio. */
const AMBIENT = 20;
/** m de grosor de un metal fundido que se extiende, y m a los que puede caer. */
const FILM = 0.006;
const DROP = 20;

/** Punto de la boca de un recipiente sobre el que se vierte el metal, en su sistema. */
function gateOf(cup: EntityRecord): Vec3 {
  const model = getPart(cup.type).chemical?.(cup.params);
  const [x, z] = (model?.kind === 'mould' && model.gate) || [0, 0];
  return [x, mouthOf(cavityOf(cup)!)[1], z];
}

/** Parte líquida con la que un metal aún se vierte, y con la que ya está duro. */
const SLUSH = 0.5;
const SET = 0.05;
/** Parte de un molde con la que se da por lleno. */
const BRIMMING = 0.95;

/** Metal que ha perdido su forma. */
export interface Casting {
  readonly body: DynamicBody;
  readonly shapes: readonly PlacedShape[];
  readonly height: number;
  /** La pieza que es ahora: con otro volumen, y quizá de otra aleación. */
  readonly entity: EntityRecord;
  /** kg de cada metal puro, y las piezas de las que ha salido. */
  readonly parts: Recipe;
  readonly sources: readonly EntityId[];
  /** Recipiente en el que está, y dónde, en su sistema. */
  cup: { readonly id: EntityId; readonly offset: Vec3 } | null;
  /** Se ha extendido por el suelo. */
  readonly spread: boolean;
}

type Metal = Pick<Casting, 'entity' | 'parts' | 'sources'>;

/** Una pieza con ese metal: su forma da igual, pero no su masa ni su volumen. */
function metalPiece(source: EntityRecord, parts: Recipe): EntityRecord {
  const side = Math.cbrt(volumeOfMix(parts));
  const materialId = alloyOf(parts);
  return {
    ...source,
    type: 'primitive.box',
    name: getMaterial(materialId).name,
    params: { width: side, height: side, depth: side },
    materialId,
  };
}

/** s que dura una colada, y los que se tarda en inclinar el crisol. */
const POURING = 1.6;
const TIPPING = 0.8;
/** m desde los que cae el metal: lo bastante para ver el chorro. */
const POURING_HEIGHT = 0.05;

/** Hielo que se derrite: de 0 a 1, y los litros que han caído fuera de un vaso, y dónde. */
export interface Thaw {
  readonly melted: number;
  readonly spilt: number;
  readonly at: Vec3;
}

/** °C que se deja pasar de largo el termostato de un horno, a un lado y a otro. */
const SLACK = 3;
/** °C por encima de los que prenden algo con los que un horno lo prende en segundos. */
const FLASH = 100;
/** Parte del calor de un horno que se nota por fuera. */
const SHELL = 0.03;

/** Llama encendida: desde dónde, hacia dónde y los m que mide hasta lo que encuentra. */
export interface Flame {
  readonly length: number;
  readonly from: Vec3;
  readonly along: Vec3;
  readonly model: TorchModel;
}

const grown = ({ min, max }: Bounds, by: number): Bounds => ({
  min: subtract(min, [by, by, by]),
  max: add(max, [by, by, by]),
});

const alone = (celsius: number) => ({ patches: [{ celsius, emissivity: 1 }] });

/** Es de vidrio, o de algo que se rompe igual. */
const isBrittle = ({ materialId }: EntityRecord) =>
  ['glass', 'flint-glass', 'mirror', 'acrylic'].includes(materialId);

/** El centro de un recipiente está dentro de otro. */
function isAfloatIn({ pose }: Basin, { pose: outer, interior }: Basin): boolean {
  return isWithinWalls(interior, toLocal(outer, pose.position));
}

const sameItems = <T>(a: readonly T[], b: readonly T[]) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

/** La misma pieza, salvo quizá la opción que se cambia a pie: no hay que rehacerla. */
function isStill(a: EntityRecord, b: EntityRecord): boolean {
  if (a === b) return true;
  const { swaps, params: specs } = getPart(a.type);
  if (!swaps || a.id !== b.id || a.transform !== b.transform) return false;
  if (a.materialId !== b.materialId || a.anchored !== b.anchored) return false;
  const isLive = (key: string) =>
    key === swaps || specs.some((spec) => spec.tunes && spec.key === key);
  return Object.keys({ ...a.params, ...b.params }).every(
    (key) => a.params[key] === b.params[key] || isLive(key),
  );
}

const samePieces = (a: MechanismPlan, b: MechanismPlan) =>
  a.entities.length === b.entities.length &&
  a.entities.every((piece, i) => isStill(piece, b.entities[i]!)) &&
  sameItems(a.connections, b.connections);
