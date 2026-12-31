import {
  add,
  compose,
  cross,
  distance,
  dot,
  inverse,
  invert,
  multiply,
  quatFromEuler,
  rotate,
  subtract,
  scale,
  ZERO,
  type Quat,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import { isFastMotor, motorGain } from '@/engine/physics/PhysicsWorld';
import type {
  BodyHandle,
  BodyPart,
  JointDrive,
  JointMotor,
  PhysicsWorld,
} from '@/engine/physics/PhysicsWorld';
import {
  connectionFrame,
  linkedPieces,
  type ConnectionId,
  type ConnectionRecord,
} from '@/entities/connections';
import { getEntityShapes, getPart } from '@/entities/registry';
import { rulesOf } from '@/entities/simulation';
import { boundsOf } from '@/core/geometry';
import type { PlacedShape } from '@/core/shapes';
import type {
  EntityId,
  EntityRecord,
  PartParams,
  PropellerModel,
  TailModel,
  WingModel,
} from '@/entities/types';
import { getMaterial } from '@/materials/catalog';
import { Circuit, type Failure, type Settings } from '@/systems/electricity/Circuit';
import type { ElectricalReading } from '@/systems/electricity/devices';
import { controlOf, toWorld } from '@/systems/electricity/terminals';
import { Glassware } from '@/systems/chemistry/Glassware';
import type { Mixture, Portion } from '@/systems/chemistry/Mixture';
import { CombustionEngine, type EngineReading } from '@/systems/engines/CombustionEngine';
import { Turbojet } from '@/systems/engines/Turbojet';
import { Rocket, type RocketReading } from '@/systems/engines/Rocket';
import { ElectricTrain, PetrolTrain, type Powertrain } from '@/systems/vehicles/powertrain';
import { Sled, type SledReading } from '@/systems/vehicles/Sled';
import { machDrag, soundSpeed, type Mover } from '@/systems/vehicles/sonic';
import { Vehicle, type DriverInput, type VehicleReading } from '@/systems/vehicles/Vehicle';
import { Parachute, type ParachuteReading } from '@/systems/flight/Parachute';
import type { RotorSite } from '@/systems/flight/allocation';
import { Autopilot, type FlightCommand } from '@/systems/flight/Autopilot';
import { Propeller, ratedSpin, staticThrust, twistOf } from '@/systems/flight/Propeller';
import { stickTorque } from '@/systems/flight/stick';
import { halvesOf, wingLoad } from '@/systems/flight/wing';
import { FuelLines, type FuelStore } from '@/systems/engines/fuel';
import type { HydraulicReading } from '@/systems/fluids/devices';
import { Plumbing, type Jet } from '@/systems/fluids/Plumbing';
import { buildAssemblies } from '@/systems/mechanics/assemblies';
import { CouplingSolver } from '@/systems/mechanics/CouplingSolver';
import { combineLoads, liquidLoad, type Load } from '@/systems/mechanics/liquid';
import { interiorOf } from '@/entities/interior';
import { getEntityMass, solidVolumeOf } from '@/entities/mass';
import {
  Orrery,
  tablesOf,
  type AstroReading,
  type Sighting,
  type TableReading,
} from '@/systems/astronomy/Orrery';
import { NECK } from '@/entities/chemistry/balloon';
import { ATMOSPHERE } from '@/systems/gases/pressure';
import { Balloon, type BalloonReading } from '@/systems/gases/Balloon';
import { buildHull, type Hull } from '@/systems/fluids/buoyancy';
import { Turbine } from '@/systems/mechanics/Turbine';
import { bladeTorque, windOf } from '@/systems/mechanics/wind';
import type { MechanismPlan } from '@/systems/mechanics/mechanisms';
import { findClashes, type Jam } from '@/systems/mechanics/jams';
import {
  RopeSolver,
  type PulledBody,
  type RopeReading,
  type RopeSetup,
} from '@/systems/mechanics/RopeSolver';
import { joined, pivoted, slid, swiveled } from '@/systems/mechanics/levers';
import { ropeStops, type RopeShape } from '@/systems/mechanics/ropes';
import { findCouplings, isCoaxial } from '@/systems/mechanics/transmission';
import { hiddenSpinOf, JamWatch, meanSpinOf, spinOf, type Drive, type Ram } from './JamWatch';

/** Por debajo, una pieza ha salido del laboratorio y deja de simularse. */
const FALL_LIMIT = -30;
/** N por m/s. Por encima, un cilindro cerrado ya es rígido y Rapier pierde precisión. */
const MAX_PISTON_GAIN = 1e8;

interface Member {
  readonly entity: EntityRecord;
  readonly body: DynamicBody;
  /** Colocación respecto al cuerpo del que forma parte. */
  readonly offset: Transform;
}

/** Un golpe: una pieza frena o rebota de repente. */
export interface Impact {
  readonly point: Vec3;
  /** Cuánto ha cambiado su velocidad de golpe, en m/s. */
  readonly speed: number;
  readonly materialId: string;
}

/** Una deriva es un ala de pie. */
const STANDING = quatFromEuler(0, 0, Math.PI / 2);
const SYMMETRIC = { camber: 0 } as const;
/** Coeficiente de sustentación que gana una cola al mover su timón a tope. */
const DEFLECTS = 0.8;
/** m de brazo de unos alerones, por cada m de envergadura. */
const AILERON = 0.05;

/** m/s que tiene que cambiar la velocidad en un paso para que suene: menos es rodar o arrastrarse. */
const IMPACT_SPEED = 1.2;

/** Lo que ve quien vuela. */
export interface FlightReading {
  /** m hasta lo que tiene debajo, y m/s a los que sube. */
  readonly altitude: number;
  readonly climb: number;
  readonly stalled: boolean;
  /** A un avión le falta esto para que sus mandos hagan algo. */
  readonly lacks: 'tail' | 'ailerons' | null;
  /** Es un avión, y no un coche con alas. */
  readonly isPlane: boolean;
  /** m/s */
  readonly velocity: Vec3;
}

/** rad por encima del horizonte a los que hay que apuntar para levantar el morro en la carrera. */
const ROTATES = 0.05;

/** `charge` y `rockets`, de 0 a 1, o null si no lleva: baterías y cohetes. */
export interface CarReading extends VehicleReading {
  readonly charge: number | null;
  readonly rockets: number | null;
  /** Vueltas de sus motores a reacción, de 0 a 1; null si no lleva. */
  readonly jets: number | null;
  /** Cuántos lleva. */
  readonly propellers: number;
  readonly parachutes: number;
  /** null si no lleva alas. */
  readonly flight: FlightReading | null;
}

/** Lo que le cuenta un dron a quien lo pilota. */
export interface DroneReading {
  /** m hasta lo que tiene debajo, m/s a los que sube y m/s de lado. */
  readonly altitude: number;
  readonly climb: number;
  readonly speed: number;
  /** De 0 a 1; null si no le llega ninguna batería. */
  readonly charge: number | null;
  /** W que gastan sus rotores, y s que aguantaría así su batería. */
  readonly watts: number;
  readonly left: number;
  /** Los que lleva, y los que funcionan. */
  readonly rotors: number;
  readonly working: number;
  /** Parte de su tensión que le llega a la controladora, de 0 a 1. */
  readonly supply: number;
  /** Veces su peso que podrían levantar ahora; Infinity si no pesa. */
  readonly strength: number;
  readonly flying: boolean;
  readonly manual: boolean;
}

/** Hacia donde empuja una hélice si no dice otra cosa. */
const FORWARD: Vec3 = [0, 0, -1];
/** Parte de lo que gasta un rotor que llega a su hélice, y W de la propia controladora. */
const ROTOR_EFFICIENCY = 0.8;
const OWN_USE = 5;

/** m a los que se busca el suelo desde el aire. */
const HIGHEST = 5000;
/** Ruedas que tocan el suelo por debajo de las que mandan los mandos de vuelo. */
const ON_GROUND = 3;
/** Parte de su peso que han de llevar ya las alas para poder levantar el morro en la pista. */
const ROTATING = 0.5;
/** m por debajo de los que ya no se avisa de que el ala no sostiene: se está posando. */
const SKIMMING = 2;
/** m/s de caída a los que un paracaídas se abre solo, si no va en un coche. */
const FALLING = 5;
/** m sobre el centro de masas de un coche de donde tiran las cinchas de su paracaídas. */
const HARNESS = 1.2;
/** Acelerador de una hélice sin tocar el pedal. */
const TICKING = 0.2;

/** kg/m³ de aire por debajo de los que nada arde y un globo no aguanta. */
const THIN_AIR = 0.05;
/** m a los que un globo suelto revienta: arriba, el aire aprieta menos. */
const THIN_HEIGHT = 400;
/** Coeficiente de arrastre de una bola. */
const ROUND_DRAG = 0.47;
/** Parte llena por debajo de la que la goma está floja y no se pincha. */
const SLACK = 0.1;
/** m/s que da como mucho una explosión. */
const FASTEST_BLAST = 25;

export interface Motion {
  /** m/s */
  readonly speed: number;
  /** rad/s */
  readonly spin: number;
}

/** Pieza que mueve una unión según lo que le llegue: un motor con cables o un cilindro. */
interface Actuator {
  readonly id: EntityId;
  readonly drive: JointDrive;
  readonly a: DynamicBody | null;
  readonly b: DynamicBody | null;
  /** Eje de la unión al empezar, en el mundo. */
  readonly axis: Vec3;
  /** 1 si la unión y la pieza van en el mismo sentido; si no, -1. */
  readonly sense: number;
}

/** rad/s que gana en un segundo lo que mueve un motor por cada N·m. */
function easeOf({ a, b, axis }: Pick<Actuator, 'a' | 'b' | 'axis'>): number {
  const along = rotate((a ?? b)!.rotation, axis);
  const ease = (body: DynamicBody | null) =>
    body ? 1 / body.inertiaAround(along, body.center) : 0;
  return ease(a) + ease(b);
}

/** Ganancia con la que un motor hace, como mucho, su par durante el próximo paso. */
function gainWithin(motor: Actuator & JointMotor, dt: number): number {
  const { speed, sense, torque } = motor;
  const lag = Math.abs(speed * sense - spinOf(motor));
  // Lo que le faltaría al acabar si hiciera todo su par: con lo que empuja entonces, es su par.
  const left = lag - torque * dt * easeOf(motor);
  return left > 0 ? Math.min(motorGain(motor), torque / left) : motorGain(motor);
}

export const describePart = (entity: EntityRecord): BodyPart => ({
  transform: entity.transform,
  shapes: getEntityShapes(entity),
  physical: physicalOf(entity),
  tag: entity.id,
});

/** Lo hueco pesa lo que dice su pieza, repartido en sus formas. */
function physicalOf(entity: EntityRecord): BodyPart['physical'] {
  const { physical } = getMaterial(entity.materialId);
  if (!getPart(entity.type).mass) return physical;
  return { ...physical, density: getEntityMass(entity) / solidVolumeOf(entity) };
}

interface PistonActuator extends Actuator {
  /** m que ha salido su vástago, y m/s a los que sale. */
  extension: number;
  speed: number;
}

/** Un mecanismo en funcionamiento: sus cuerpos, sus uniones y su transmisión. */
/** m entre una unión y el escenario para que lo agarre. */
const SCENERY_GAP = 0.03;
/** Coeficiente de arrastre de una pieza cualquiera: entre el de una esfera y el de un cubo. */
const DRAG_COEFFICIENT = 0.8;
/** m/s por debajo de las que el aire no frena: así lo que está quieto puede dormirse. */
const MIN_DRAG_SPEED = 0.05;

/** Caja que envuelve una pieza: sus medidas y cómo está girada respecto al cuerpo. */
interface Box {
  readonly id: EntityId;
  readonly size: Vec3;
  readonly rotation: Quat;
}

function boxOf(entity: EntityRecord, body: Transform): Box {
  // Las palas de una hélice no hacen pared: el aire pasa entre ellas.
  const isHollow = getPart(entity.type).propeller !== undefined;
  const shapes = getEntityShapes(entity).filter(({ wheel }) => !isHollow || !wheel);
  const { min, max } = boundsOf(shapes);
  const rotation = multiply(invert(body.rotation), entity.transform.rotation);
  return { id: entity.id, size: subtract(max, min), rotation };
}

/** m² que la caja presenta a quien la mira desde `heading`, unitario y en el sistema del cuerpo. */
function areaFacing({ size: [x, y, z], rotation }: Box, heading: Vec3): number {
  const [hx, hy, hz] = rotate(invert(rotation), heading);
  return Math.abs(hx) * y * z + Math.abs(hy) * x * z + Math.abs(hz) * x * y;
}
/** Parte que tiene que cambiar el peso del líquido para volver a contarlo. */
const LIQUID_STEP = 1e-3;
/** kg de quien conduce. */
const DRIVER = 80;
/** m del centro de quien va sentado, por debajo de sus ojos. */
const BELOW_EYES = 0.45;

function driverLoad({ entity, offset }: Member): Load {
  const [x, y, z] = getPart(entity.type).vehicle!(entity.params).seat;
  return {
    mass: DRIVER,
    center: toWorld(offset, [x, y - BELOW_EYES, z]),
    inertia: [7, 4, 7],
  };
}

/** N por cada m/s que le falte a un carro: casi frena en seco. */
const TROLLEY_GAIN = 2e4;
/** m que puede recorrer un carro en cada sentido, como mucho. */
const TROLLEY_RANGE = 40;
/** Distancia del centro a los ejes de las ruedas, en largos del carro. */
const TROLLEY_WHEELS = 0.3;

/** rad/s² que pierde lo que lleva un motor apagado: el roce de sus cojinetes. */
const BEARING_DRAG = 3;
/** rad/s por debajo de los que se da por parado. */
const AT_REST = 0.05;
/** Segundos que se espera, como mucho, a que se pare lo que se apaga. */
const LONGEST_COAST = 60;

/**
 * on: todo funciona. idle: los motores sin cables esperan a que los enciendan. cut: se ha apagado, y
 * lo que giraba se va parando solo.
 */
export type Power = 'on' | 'idle' | 'cut';

const meanOf = (values: readonly number[]): number | null =>
  values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

export class Mechanism {
  private readonly handles: BodyHandle[] = [];
  private readonly bodies: DynamicBody[] = [];
  /** Solo las piezas que se pueden mover. */
  private readonly members = new Map<EntityId, Member>();
  private readonly solver: CouplingSolver;
  private readonly ropes: RopeSolver;
  private readonly circuit: Circuit;
  private readonly plumbing: Plumbing;
  private readonly glassware: Glassware;
  private readonly motors: Actuator[] = [];
  /** Los que no van por cables: su velocidad y su fuerza no cambian. */
  private readonly steady: (Actuator & JointMotor)[] = [];
  /** Lo que piden las máquinas de vapor en este paso. */
  private readonly commands = new Map<
    EntityId,
    { readonly speed: number; readonly gain: number }
  >();
  /** Lo que van a empujar los motores en este paso. */
  private pushes: { shaft: Actuator; speed: number; gain: number }[] = [];
  private readonly pistons: PistonActuator[] = [];
  /** Carros de viga, con el sentido de su eje en el que avanzan. */
  /** Cuerpos que frena el aire, con lo que miden de frente, en m². */
  private readonly drags: { body: DynamicBody; boxes: Box[] }[] = [];
  /** Velocidad de cada cuerpo en el paso anterior, y de qué es, para oír los golpes. */
  private readonly lastVelocity = new Map<DynamicBody, Vec3>();
  private readonly materials = new Map<DynamicBody, string>();
  private impacts: Impact[] = [];
  private readonly trolleys: { id: EntityId; drive: JointDrive; speed: number }[] = [];
  /** Bisagras en el eje de un servo: van al ángulo de su mando. */
  private readonly servos: {
    servo: EntityRecord;
    drive: JointDrive;
    sense: number;
    torque: number;
  }[] = [];
  /** Bisagras que mueven el agua de una turbina o un motor de combustión. */
  private readonly shafts: Actuator[] = [];
  private readonly engines = new Map<
    EntityId,
    { entity: EntityRecord; engine: CombustionEngine }
  >();
  /** Coches, con su cuerpo; los que están fijos no andan. */
  private readonly vehicles = new Map<
    EntityId,
    { vehicle: Vehicle | Sled; member: Member; isPlane: boolean }
  >();
  /** Motores que mueven un coche: no los mueve su mando, sino quien conduce. */
  private readonly propelling = new Set<EntityId>();
  /** Máquinas estropeadas por el calor, y las que aún no se han anunciado. */
  private readonly scorched = new Set<EntityId>();
  private readonly heatFailures: Failure[] = [];
  private readonly fuelLines: FuelLines;
  /** Todo lo que gira en el eje de un motor, del tipo que sea. */
  private readonly outputs: Omit<Actuator, 'drive'>[] = [];
  /** Cuerpos con depósitos o recipientes, y los kg de líquido con los que cuenta la física. */
  private readonly carriers: { body: DynamicBody; vessels: Member[]; counted: number }[] = [];
  /** Lo que el agua necesita saber de cada cuerpo para empujarlo. */
  private readonly rockets = new Map<
    EntityId,
    { member: Member; length: number; rocket: Rocket | Turbojet }
  >();
  /** Alas, hélices y paracaídas, cada una con lo que la lleva. */
  private readonly wings: { model: WingModel; member: Member }[] = [];
  private readonly tails: { model: TailModel; member: Member }[] = [];
  private readonly propellers = new Map<
    EntityId,
    { model: PropellerModel; member: Member | null; propeller: Propeller }
  >();
  private readonly parachutes = new Map<
    EntityId,
    { member: Member; parachute: Parachute; falling: boolean }
  >();
  /** Controladoras de vuelo, con los rotores que llevan. */
  private readonly drones = new Map<
    EntityId,
    {
      member: Member;
      autopilot: Autopilot;
      rotors: EntityId[];
      command: FlightCommand | null;
      reading: DroneReading | null;
    }
  >();
  /** Coches con alas: a qué altura van y si el ala ha entrado en pérdida. */
  private readonly flights = new Map<EntityId, FlightReading>();
  /** N·m que hacen en este paso los cohetes, las hélices y las alas de cada cuerpo. */
  private readonly moments = new Map<DynamicBody, Vec3>();
  readonly floaters: { readonly body: DynamicBody; hull: Hull }[] = [];
  /** Globos, y el recipiente en cuya boca están. */
  private readonly balloons = new Map<EntityId, { balloon: Balloon; vessel: EntityId | null }>();
  /** Lo que se ha quemado, roto o reventado: ya no está. */
  readonly gone = new Set<EntityId>();
  /** Globos que se han ido demasiado alto. */
  private burst: EntityId[] = [];
  private readonly handleOf = new Map<EntityId, BodyHandle>();
  /** Dónde está cada pieza en su cuerpo, también en los fijos. */
  private readonly seats = new Map<EntityId, Transform>();
  /** Aspas que mueve el viento. */
  private readonly rotors: { radius: number; member: Member }[] = [];
  /** Mesas de órbitas. Sus astros no son cuerpos: solo los mueve la gravedad de los demás. */
  private readonly orreries: Orrery[];
  private readonly watch: JamWatch;
  private frozen = false;
  private supply: Power = 'on';
  /** Segundos desde que se apagó. */
  private sinceCut = 0;
  /** Lo que tiene agarrado cada gancho, aunque sea de otro mecanismo. */
  private readonly held = new Map<EntityId, DynamicBody>();

  constructor(
    private readonly physics: PhysicsWorld,
    /** Puede pasar a estar siempre en marcha, o dejar de estarlo, sin rehacerse. */
    public plan: MechanismPlan,
    private settings: Settings,
    fuel: FuelStore,
  ) {
    this.circuit = new Circuit(plan.entities, plan.connections);
    this.circuit.configure(settings);
    this.plumbing = new Plumbing(plan.entities, plan.connections);
    const { temperature, air } = rulesOf(settings.rules ?? {});
    this.glassware = new Glassware(plan.entities, temperature, air > THIN_AIR);
    const tables = tablesOf(plan.entities);
    this.orreries = [...new Set(tables.values())].map(
      (table) =>
        new Orrery(
          table,
          plan.entities.filter(({ id }) => tables.get(id) === table),
        ),
    );
    const links = plan.connections.filter(
      (link) => !linkedPieces(link).some((id) => tables.has(id)),
    );
    const entities = Object.fromEntries(
      plan.entities.filter(({ id }) => !tables.has(id)).map((entity) => [entity.id, entity]),
    );
    const connections = Object.fromEntries(links.map((link) => [link.id, link]));
    this.fuelLines = new FuelLines(entities, plan.connections, fuel);
    const assemblies = buildAssemblies({ entities, connections });
    const couplings = findCouplings({ entities, connections }, assemblies);
    const motorized = plan.entities.some(({ type, params }) => {
      const {
        drive,
        engine,
        rocket,
        propeller,
        parachute,
        wing,
        hydraulic,
        trolley,
        servo,
        vehicle,
        balloon,
      } = getPart(type);
      const kind = hydraulic?.(params).model.kind;
      return (
        vehicle ||
        balloon ||
        drive ||
        engine ||
        rocket ||
        propeller ||
        parachute ||
        wing ||
        trolley ||
        servo ||
        kind === 'cylinder' ||
        kind === 'turbine'
      );
    });
    for (const entity of plan.entities) {
      const model = getPart(entity.type).engine?.(entity.params);
      if (model)
        this.engines.set(entity.id, {
          entity,
          engine: new CombustionEngine(model, fuel.tankOf(entity)!),
        });
    }

    const hasRopes = plan.connections.some(({ kind }) => kind === 'rope');
    const bodyOf = new Map<
      EntityId,
      { handle: BodyHandle; fixed: boolean; body: DynamicBody | null }
    >();
    const byAssembly = assemblies.map(({ entities: pieces, fixed }) => {
      const parts = pieces.map(describePart);
      // Una cuerda no deja que la carga se duerma: si se durmiera, no notaría que la sueltan.
      const awake = motorized || couplings.length > 0 || hasRopes;
      const shakes = pieces.some((piece) => isShaker(piece));
      const body = fixed && !shakes ? null : physics.addDynamicBody(parts, awake || shakes);
      if (shakes) body?.leads();
      const handle = body?.handle ?? physics.addStaticBody(parts);
      this.handles.push(handle);
      if (body) {
        this.bodies.push(body);
        this.materials.set(body, pieces[0]!.materialId);
        this.drags.push({
          body,
          boxes: pieces
            // A un ala y a una cola las frena el aire según cómo lo corten: ver `wingLoad`.
            // y a un globo, en `rise`.
            .filter(({ type, params }) => {
              const { wing, tail, balloon } = getPart(type);
              // A una vagoneta, en `Sled`.
              const isOpen = getPart(type).vehicle?.(params).onRails;
              return !wing && !tail && !balloon && !isOpen;
            })
            .map((piece) => boxOf(piece, parts[0]!.transform)),
        });
      }
      const placed: Member[] = [];
      for (const entity of pieces) {
        bodyOf.set(entity.id, { handle, fixed, body });
        this.handleOf.set(entity.id, handle);
        const { position, rotation } = entity.transform;
        const offset = { position: subtract(position, parts[0]!.transform.position), rotation };
        this.seats.set(entity.id, offset);
        if (!body) continue;
        const member = { entity, body, offset };
        this.members.set(entity.id, member);
        placed.push(member);
      }
      if (body) this.floaters.push({ body, hull: buildHull(placed) });
      return body;
    });

    for (const member of this.members.values()) {
      const { entity } = member;
      const { vehicle, rocket } = getPart(entity.type);
      const model = rocket?.(entity.params);
      if (model) {
        this.rockets.set(entity.id, {
          member,
          length: model.length,
          rocket: model.fan ? new Turbojet(model) : new Rocket(model),
        });
      }
      if (!vehicle && !rocket && !interiorOf(entity)) continue;
      const known = this.carriers.find(({ body }) => body === member.body);
      if (known) known.vessels.push(member);
      else this.carriers.push({ body: member.body, vessels: [member], counted: 0 });
    }
    this.weighLiquids();
    for (const { id, type, params, transform: at } of plan.entities) {
      const model = getPart(type).turbine?.(params);
      if (model) this.turbines.set(id, { turbine: new Turbine(model), hub: model.hub, at });
    }
    for (const member of this.members.values()) {
      const { type, params } = member.entity;
      const blades = getPart(type).blades?.(params);
      if (blades) this.rotors.push({ ...blades, member });
      const wing = getPart(type).wing?.(params);
      if (wing) this.wings.push({ model: wing, member });
      const tail = getPart(type).tail?.(params);
      if (tail) this.tails.push({ model: tail, member });
      const canopy = getPart(type).parachute?.(params);
      if (canopy) {
        const parachute = new Parachute(canopy.radius);
        this.parachutes.set(member.entity.id, { member, parachute, falling: false });
      }
    }
    for (const { id, type, params } of plan.entities) {
      const model = getPart(type).propeller?.(params);
      if (!model) continue;
      const member = this.members.get(id) ?? null;
      this.propellers.set(id, { model, member, propeller: new Propeller(model) });
    }

    this.buildDrones();

    for (const { id, type, params } of plan.entities) {
      const model = getPart(type).balloon?.(params);
      if (!model) continue;
      const link = plan.connections.find(({ kind, a }) => kind === 'weld' && a === id);
      const holder = link?.b && this.glassware.mixtureOf(link.b) ? link.b : null;
      this.balloons.set(id, { balloon: new Balloon(model, temperature), vessel: holder });
    }

    const drives: Drive[] = [];
    const rams: Ram[] = [];
    const mounted = new Set<DynamicBody>();
    for (const link of links) {
      const a = bodyOf.get(link.a)!;
      const b = link.b === null ? null : bodyOf.get(link.b)!;
      // Nada que articular: ya son un mismo cuerpo, o ninguno se mueve.
      if (a.handle === b?.handle || (a.fixed && (b?.fixed ?? true))) continue;
      // Sujeta al escenario por un punto que no toca nada: no sujeta, y la pieza cae.
      if (!b && !this.restsOnScenery(link, entities)) continue;
      const drive = this.addJoint(link, entities, a.handle, b?.handle ?? null);
      if (!drive) continue;
      const bodies = { drive, a: a.body, b: b?.body ?? null };
      if (link.kind === 'hinge' && (!bodies.a || !bodies.b)) {
        const body = (bodies.a ?? bodies.b)!;
        mounted.add(body);
        const { axis, anchor } = connectionFrame(link, entities[link.a]!);
        body.spinAround(axis, anchor);
      }
      const motor = link.kind === 'hinge' && findDriver(link, entities, isMotor);
      if (motor) {
        this.outputs.push({ ...motor, a: bodies.a, b: bodies.b });
        const { id, sense } = motor;
        const wired = this.circuit.has(id);
        if (wired) this.motors.push({ ...motor, ...bodies });
        else this.steady.push({ ...motor, ...bodies, ...driveOf(entities[id]!) });
        const own = driveOf(entities[id]!).speed;
        const target = () => {
          if (this.supply === 'cut' || (this.supply === 'idle' && !wired)) return 0;
          const asked = this.commands.get(id)?.speed ?? own;
          return sense * (wired ? this.circuit.motorCommand(id).speed : asked);
        };
        drives.push({ ...bodies, axis: motor.axis, target });
      }
      const shaft = link.kind === 'hinge' && findDriver(link, entities, turnsShaft);
      if (shaft) {
        const { id, sense } = shaft;
        this.shafts.push({ ...shaft, ...bodies });
        this.outputs.push({ ...shaft, a: bodies.a, b: bodies.b });
        const engine = this.engines.get(id)?.engine;
        const target = () => sense * engine!.command.speed;
        if (engine) drives.push({ ...bodies, axis: shaft.axis, target });
      }
      const servo = link.kind === 'hinge' && servoOn(link, entities);
      if (servo) this.servos.push({ ...servo, drive });
      const trolley = link.kind === 'slider' && getPart(entities[link.a]!.type).trolley;
      if (trolley) this.trolleys.push({ id: link.a, drive, ...trolley(entities[link.a]!.params) });
      const piston = pistonOf(link, entities);
      if (piston) {
        const actuator = { ...piston, ...bodies, extension: 0, speed: 0 };
        this.pistons.push(actuator);
        rams.push(this.ramOf(actuator, link.a, piston.stroke));
      }
    }
    this.buildVehicles();
    this.solver = new CouplingSolver(couplings, (index) => byAssembly[index] ?? null);
    this.ropes = new RopeSolver(
      this.ropeSetups(entities, bodyOf),
      (id) => this.poseOf(id, 1) ?? entities[id]!.transform,
      () => physics.gravity,
    );
    this.watch = new JamWatch({
      drives,
      rams,
      clashes: findClashes(couplings),
      bodies: this.bodies,
      mounted,
      isMember: (id) => bodyOf.has(id),
      contactsOf: ({ handle }) => physics.contactsOf(handle),
    });
  }

  /** Cada controladora manda en los rotores eléctricos de su mismo cuerpo. */
  private buildDrones(): void {
    const taken = new Set<DynamicBody>();
    for (const member of this.members.values()) {
      const { entity, body } = member;
      if (!getPart(entity.type).autopilot || taken.has(body)) continue;
      taken.add(body);
      const rotors = [...this.propellers].flatMap(([id, { model, member: own }]) =>
        model.electric && own?.body === body ? [id] : [],
      );
      const autopilot = new Autopilot();
      this.drones.set(entity.id, { member, autopilot, rotors, command: null, reading: null });
    }
  }

  /** A cada coche lo mueven los motores que lleva soldados, si no tienen nada en su eje. */
  private buildVehicles(): void {
    const busy = new Set(this.outputs.map(({ id }) => id));
    for (const member of this.members.values()) {
      const { entity, body, offset } = member;
      const model = getPart(entity.type).vehicle?.(entity.params);
      if (!model || !body) continue;
      const motors = [...this.members.values()].flatMap(
        ({ entity: piece, body: own }): Powertrain[] => {
          const { id } = piece;
          if (own !== body || busy.has(id) || this.propelling.has(id)) return [];
          const { drive, engine, propeller } = getPart(piece.type);
          // Una hélice empuja el aire, no las ruedas.
          if (propeller) return [];
          const petrol = this.engines.get(id)?.engine;
          const topSpin = Math.abs((engine ?? drive)?.(piece.params).speed ?? 0);
          if (topSpin === 0) return [];
          this.propelling.add(id);
          return [
            petrol
              ? new PetrolTrain(petrol, topSpin)
              : new ElectricTrain(this.circuit, id, topSpin),
          ];
        },
      );
      this.vehicles.set(entity.id, {
        member,
        isPlane: model.tail !== undefined,
        vehicle: model.onRails
          ? new Sled(model, body, offset, entity.params.size!)
          : new Vehicle(model, body, offset, motors),
      });
    }
  }

  get power(): Power {
    return this.supply;
  }

  setPower(power: Power): void {
    if (power === 'cut' && this.supply !== 'cut') this.sinceCut = 0;
    this.supply = power;
  }

  /** Apagado, pero lo que llevaban sus motores todavía gira. */
  get coasting(): boolean {
    return (
      this.sinceCut < LONGEST_COAST &&
      this.outputs.some((output) => Math.abs(spinOf(output)) > AT_REST)
    );
  }

  get moving(): boolean {
    return this.bodies.some((body) => body.moving);
  }

  beforeStep(dt: number): void {
    if (this.frozen) return;
    this.runCircuit(dt);
    this.runPlumbing(dt);
    this.runEngines(dt);
    this.glassware.step(
      dt,
      (entity) => {
        const powered = (this.supplyOf(entity) ?? 1) > 0.5;
        return powered ? controlOf(this.settings, entity) / 100 : 0;
      },
      (id) => this.vacuumOf(id),
    );
    if (this.supply === 'on') {
      for (const orrery of this.orreries) {
        orrery.step(dt, controlOf(this.settings, orrery.table));
      }
    }
    this.inflate(dt);
    this.weighLiquids();
    this.moments.clear();
    this.fireRockets(dt);
    for (const { servo, drive, sense, torque } of this.servos) {
      const angle = (controlOf(this.settings, servo) * Math.PI) / 180;
      drive.hold(sense * angle, this.scorched.has(servo.id) ? 0 : torque);
    }
    for (const { id, drive, speed } of this.trolleys) {
      const entity = this.plan.entities.find((piece) => piece.id === id)!;
      const asked = this.scorched.has(id) ? 0 : controlOf(this.settings, entity);
      drive.push(asked * speed, TROLLEY_GAIN);
    }
    this.brakeInAir(dt);
    this.fly(dt);
    this.rise(dt);
    this.solver.beforeStep(dt);
    this.ropes.beforeStep(dt);
    this.driveShafts(dt);
    this.watch.step(dt);
  }

  /** Qué le impide moverse, si un motor o un cilindro no pueden con él. */
  get jams(): readonly Jam[] {
    return this.watch.jams;
  }

  /** Aplica la posición de los mandos sin rehacer nada. */
  configure(settings: Settings): void {
    this.settings = settings;
    this.circuit.configure(settings);
    const { temperature, air } = rulesOf(settings.rules ?? {});
    this.glassware.ambient = temperature;
    this.glassware.air = air > THIN_AIR;
    for (const { balloon } of this.balloons.values()) balloon.temperature = temperature;
  }

  /** Pa que hay donde está una pieza, si está en una campana de vacío; si no, null. */
  private vacuumOf(id: EntityId): number | null {
    const { vacuumAt } = this.settings;
    const pose = vacuumAt && this.poseOf(id, 1);
    return pose ? vacuumAt(pose.position) : null;
  }

  /** Parte del aire normal que hay en un punto. */
  private airShareAt(point: Vec3): number {
    const pascals = this.settings.vacuumAt?.(point) ?? null;
    return pascals === null ? 1 : pascals / ATMOSPHERE;
  }

  /** Mueve el eje de una pieza que no es un motor eléctrico, como una máquina de vapor. */
  command(id: EntityId, command: { readonly speed: number; readonly gain: number } | null): void {
    if (command) this.commands.set(id, command);
    else this.commands.delete(id);
  }

  /** Lleva una mesa vibratoria a `offset` m de su sitio, a lo largo de su X. */
  shake(id: EntityId, offset: number, dt: number): void {
    const member = this.members.get(id);
    if (!member) return;
    const { position, rotation } = member.entity.transform;
    const wanted = add(position, rotate(rotation, [offset, 0, 0]));
    const now = compose(member.body.poseAt(1), member.offset).position;
    member.body.glide(scale(subtract(wanted, now), 1 / dt));
  }

  /** El gas que suelta un recipiente entra en el globo que tiene puesto. */
  private inflate(dt: number): void {
    for (const { balloon, vessel } of this.balloons.values()) {
      const mixture = vessel && this.glassware.mixtureOf(vessel);
      if (!mixture) continue;
      balloon.add('hydrogen', mixture.hydrogen * dt);
      balloon.add('carbonic', (mixture.gas - mixture.hydrogen) * dt);
    }
  }

  /** El aire empuja los globos hacia arriba, y los frena. */
  private rise(dt: number): void {
    const { air, wind } = rulesOf(this.settings.rules ?? {});
    const windAt = this.settings.windAt ?? (() => windOf(wind));
    for (const [id, { balloon }] of this.balloons) {
      const member = this.members.get(id);
      if (!member || this.gone.has(id)) continue;
      const { body, offset } = member;
      const pose = compose(body.poseAt(1), offset);
      balloon.share = this.airShareAt(pose.position);
      const { radius } = balloon.reading;
      const { mouth, radius: full } = balloon.model;
      const center = toWorld(pose, [0, mouth + full * NECK + radius, 0]);
      const up = scale(this.physics.gravity, -balloon.lift(air * balloon.share));
      const turning = cross(body.angularVelocity, subtract(center, body.center));
      const flow = subtract(add(body.velocity, turning), windAt(center));
      const drag = 0.5 * air * ROUND_DRAG * Math.PI * radius ** 2 * Math.hypot(...flow);
      // Implícito: pesa tan poco que en un paso podría frenar más de lo que va.
      const slowing = scale(flow, -drag / (1 + drag * body.inverseMass * dt));
      this.pushAt(body, add(up, slowing), center);
      if (pose.position[1] > THIN_HEIGHT) this.burst.push(id);
    }
  }

  /** Globos que no aguantan más: llenos de más, sin aire que los apriete o contra una punta. */
  takeBursts(): EntityId[] {
    const { air } = rulesOf(this.settings.rules ?? {});
    const found = new Set(this.burst);
    this.burst = [];
    for (const [id, { balloon }] of this.balloons) {
      if (this.gone.has(id)) continue;
      const isFull = balloon.reading.fill > SLACK;
      if (balloon.bursting || (air < THIN_AIR && isFull) || (isFull && this.isPricked(id)))
        found.add(id);
    }
    return [...found].filter((id) => !this.gone.has(id));
  }

  /** Lo toca la punta de un cono. */
  private isPricked(id: EntityId): boolean {
    const body = this.members.get(id)?.body;
    if (!body) return false;
    return this.physics
      .contactsOf(body.handle)
      .some(({ tag, other }) => tag === id && other !== null && this.settings.isSharp?.(other));
  }

  balloonOf(id: EntityId): BalloonReading | null {
    return this.gone.has(id) ? null : (this.balloons.get(id)?.balloon.reading ?? null);
  }

  balloonAt(id: EntityId): Balloon | null {
    return this.balloons.get(id)?.balloon ?? null;
  }

  /** Tiene un globo en la boca. */
  isCapped(id: EntityId): boolean {
    return [...this.balloons].some(([own, { vessel }]) => vessel === id && !this.gone.has(own));
  }

  get blasts() {
    return this.frozen ? [] : this.glassware.blasts;
  }

  /** Onda expansiva: empuja los cuerpos con lo que da de lleno en cada uno, menos cuanto más lejos. */
  shove(from: Vec3, impulseAt: (to: Vec3) => number): void {
    if (this.frozen) return;
    for (const body of this.bodies) {
      const away = subtract(body.center, from);
      const far = Math.max(Math.hypot(...away), 0.05);
      const heading = scale(away, 1 / far);
      const boxes = this.drags.find((drag) => drag.body === body)?.boxes ?? [];
      const facing = rotate(invert(body.rotation), heading);
      const area = boxes.reduce((sum, box) => sum + areaFacing(box, facing), 0);
      const change = Math.min(impulseAt(body.center) * area * body.inverseMass, FASTEST_BLAST);
      if (change < 0.01) continue;
      // El suelo devuelve parte de la onda: también levanta.
      const [x, y, z] = heading;
      const lifted: Vec3 = [x, y + 0.35, z];
      body.addVelocity(scale(lifted, change / Math.hypot(...lifted)), ZERO);
    }
  }

  /** La pieza desaparece. Lo demás sigue como estaba, sin volver a donde se construyó. */
  destroy(id: EntityId): void {
    const handle = this.handleOf.get(id);
    if (handle === undefined || this.gone.has(id)) return;
    this.gone.add(id);
    this.glassware.empty(id);
    this.ropes.cut(id);
    const remains = this.physics.removePart(handle, id);
    const body = this.members.get(id)?.body;
    if (!body) return;
    const drag = this.drags.find((known) => known.body === body);
    if (drag) drag.boxes = drag.boxes.filter((box) => box.id !== id);
    const left = [...this.members.values()].filter(
      ({ entity, body: own }) => own === body && !this.gone.has(entity.id),
    );
    const floater = this.floaters.find((known) => known.body === body);
    if (floater) floater.hull = buildHull(left);
    const wing = this.wings.findIndex(({ member }) => member.entity.id === id);
    if (wing >= 0) this.wings.splice(wing, 1);
    const tail = this.tails.findIndex(({ member }) => member.entity.id === id);
    if (tail >= 0) this.tails.splice(tail, 1);
    if (!remains) body.disable();
  }

  /** El líquido pesa: se añade al cuerpo de su recipiente, y se actualiza cuando cambia. */
  private weighLiquids(): void {
    for (const carrier of this.carriers) {
      const loads = carrier.vessels.flatMap(({ entity, offset }): Load[] => {
        if (getPart(entity.type).vehicle) {
          const car = this.vehicles.get(entity.id);
          return car?.vehicle.driver ? [driverLoad(car.member)] : [];
        }
        const fired = this.rockets.get(entity.id);
        if (fired) {
          const mass = fired.rocket.propellant;
          const spread = (mass * fired.length ** 2) / 12;
          return [{ mass, center: offset.position, inertia: [spread, spread, spread] }];
        }
        const level = this.levelOf(entity.id) ?? this.mixtureOf(entity.id)?.level ?? 0;
        const load = liquidLoad(interiorOf(entity)!, level, offset);
        return load ? [load] : [];
      });
      const total = combineLoads(loads);
      if (Math.abs(total.mass - carrier.counted) <= carrier.counted * LIQUID_STEP) continue;
      carrier.counted = total.mass;
      carrier.body.setBallast(total);
    }
  }

  /**
   * Resistencia del aire, y empuje del viento: F = ½ · ρ · Cd · A · v², contra la velocidad. Nunca la frena más de lo
   * que va, ni la hace ir hacia atrás.
   */
  private brakeInAir(dt: number): void {
    const { air, wind, temperature } = rulesOf(this.settings.rules ?? {});
    if (air === 0) return;
    const sound = soundSpeed(temperature);
    const windAt = this.settings.windAt ?? (() => windOf(wind));
    const isCalm = wind === 0 && !this.settings.isBlowing?.();
    for (const { body, boxes } of this.drags) {
      // Lo que cuenta es cuánto se mueve respecto al aire.
      const flow: Vec3 = isCalm ? ZERO : windAt(body.poseAt(1).position);
      const velocity = subtract(body.velocity, flow);
      const speed = Math.hypot(...velocity);
      if (speed < MIN_DRAG_SPEED || body.inverseMass === 0) continue;
      // De frente a la marcha: una plancha que cae de plano frena más que de canto.
      const heading = rotate(invert(body.rotation), scale(velocity, 1 / speed));
      const area = boxes.reduce((sum, box) => sum + areaFacing(box, heading), 0);
      const dense = air * this.airShareAt(body.poseAt(1).position);
      const resistance = DRAG_COEFFICIENT * machDrag(speed / sound);
      const slowing = 0.5 * dense * resistance * area * speed * speed * body.inverseMass * dt;
      const change = scale(velocity, -Math.min(slowing, speed) / speed);
      if (flow.every((n) => n === 0)) body.addVelocity(change, ZERO);
      else body.push(scale(change, 1 / (body.inverseMass * dt)), ZERO);
    }
    if (isCalm) return;
    for (const { radius, member } of this.rotors) {
      const { body, offset } = member;
      const { position, rotation } = compose(body.poseAt(1), offset);
      const axis = rotate(rotation, [0, 1, 0]);
      const flow = { radius, air, wind: windAt(position), spin: body.angularVelocity };
      body.push(ZERO, bladeTorque(flow, axis));
    }
  }

  /** En un coche los enciende quien conduce; si no, funcionan mientras el mecanismo esté en marcha. */
  private fireRockets(dt: number): void {
    if (this.rockets.size === 0) return;
    const cars = [...this.vehicles.values()];
    const lit =
      this.supply === 'on' &&
      (cars.length === 0 ||
        cars.some(({ vehicle }) =>
          vehicle instanceof Sled ? vehicle.launched : vehicle.driver?.boost,
        ));
    for (const {
      vehicle,
      member: { body },
    } of cars) {
      if (!(vehicle instanceof Sled)) continue;
      vehicle.loaded = this.isLoaded(body);
      vehicle.pushing = [...this.rockets.values()].some(
        ({ rocket, member }) => member.body === body && rocket.reading.power > 0,
      );
    }
    const { air, temperature } = rulesOf(this.settings.rules ?? {});
    // Un reactor se lleva con el acelerador, además de con la tecla de los cohetes.
    const gas = Math.max(
      0,
      ...cars.map(({ vehicle }) => (vehicle instanceof Sled ? 0 : (vehicle.driver?.forward ?? 0))),
    );
    for (const { member, rocket } of this.rockets.values()) {
      const { entity, body, offset } = member;
      if (rocket instanceof Turbojet) {
        const { position, rotation } = compose(body.poseAt(1), offset);
        const ahead = rotate(rotation, [0, 1, 0]);
        const mach = Math.max(0, dot(body.velocity, ahead)) / soundSpeed(temperature);
        const share = lit ? 1 : this.supply === 'on' ? gas : 0;
        const asked = (share * controlOf(this.settings, entity)) / 100;
        const thrust = rocket.step(dt, asked, air * this.airShareAt(position), mach);
        if (thrust > 0) this.pushAt(body, scale(ahead, thrust), position);
        continue;
      }
      const isLit = lit || rocket.isAblaze;
      const thrust = rocket.step(dt, isLit ? controlOf(this.settings, entity) / 100 : 0);
      if (thrust === 0) continue;
      const { position, rotation } = compose(body.poseAt(1), offset);
      this.pushAt(body, rotate(rotation, [0, thrust, 0]), position);
    }
  }

  /** Empuja un cuerpo en un punto, y apunta lo que eso lo hace girar. */
  pushAt(body: DynamicBody, force: Vec3, point: Vec3, twist: Vec3 = ZERO): void {
    const torque = add(cross(subtract(point, body.center), force), twist);
    body.push(force, torque);
    this.moments.set(body, add(this.moments.get(body) ?? ZERO, torque));
  }

  /** Alas, hélices, paracaídas y, al final, los mandos de quien vuela. */
  private fly(dt: number): void {
    const { wings: allWings, tails: allTails, propellers, parachutes } = this;
    if (allWings.length + allTails.length + propellers.size + parachutes.size === 0) return;
    const { air, wind } = rulesOf(this.settings.rules ?? {});
    const windAt = this.settings.windAt ?? (() => windOf(wind));
    /** m/s de un punto de un cuerpo respecto al aire. */
    const flowAt = (body: DynamicBody) => (point: Vec3) => {
      const turning = cross(body.angularVelocity, subtract(point, body.center));
      return subtract(add(body.velocity, turning), windAt(point));
    };
    const poseOf = ({ body, offset }: Member) => compose(body.poseAt(1), offset);
    const planes = new Set(
      [...this.vehicles.values()].flatMap(({ isPlane, member }) => (isPlane ? [member.body] : [])),
    );
    const wings = allWings.flatMap(({ model, member }) => {
      const { body } = member;
      const slender = model.span / model.chord;
      return (planes.has(body) ? halvesOf(model) : [model]).map((part) => {
        const load = wingLoad(part, poseOf(member), air, flowAt(body), { slender });
        this.pushAt(body, load.force, load.point);
        return { ...load, body, area: part.span * part.chord, model };
      });
    });
    const tails = allTails.map(({ model: { flat, fin }, member }) => {
      const { body } = member;
      const pose = poseOf(member);
      const upright = {
        position: toWorld(pose, fin.at),
        rotation: multiply(pose.rotation, STANDING),
      };
      const level = wingLoad({ ...flat, tilt: 0 }, pose, air, flowAt(body), SYMMETRIC);
      const side = wingLoad(
        { ...fin, at: [0, 0, 0], tilt: 0 },
        upright,
        air,
        flowAt(body),
        SYMMETRIC,
      );
      for (const { force, point } of [level, side]) this.pushAt(body, force, point);
      return { body, flat, fin, point: level.point };
    });
    /** Lo que pueden sus timones y alerones, por cada m² de ala. */
    const leversOf = (body: DynamicBody, area: number) => {
      const own = tails.filter((tail) => tail.body === body);
      const pull = (key: 'flat' | 'fin') =>
        own.reduce((sum, { point, [key]: { span, chord } }) => {
          return sum + span * chord * DEFLECTS * Math.hypot(...subtract(point, body.center));
        }, 0) / area;
      const roll = wings.reduce((sum, { body: on, model: { ailerons, span } }) => {
        return on === body && ailerons ? Math.max(sum, span * AILERON) : sum;
      }, 0);
      return { pitch: pull('flat'), roll, yaw: pull('fin') };
    };
    const asked = this.stabilize(dt, air);
    for (const [id, { model, member, propeller }] of this.propellers) {
      const pose = member && poseOf(member);
      const ahead = pose ? rotate(pose.rotation, model.axis ?? FORWARD) : ZERO;
      const point = pose ? toWorld(pose, model.at) : ZERO;
      const advance = member ? dot(flowAt(member.body)(point), ahead) : 0;
      const { radius, electric: power } = model;
      const engine = this.engines.get(id)?.engine;
      if (engine) propeller.step(dt, radius, engine.command, advance, air);
      else if (power) {
        const { thrust, share } = asked.get(id) ?? {
          thrust: this.rotorLimit(id, air) * this.throttleOf(id),
          share: 1,
        };
        propeller.drive(dt, { radius, power, share }, thrust, advance, air);
      }
      if (!member) continue;
      // El motor empuja la hélice hacia un lado, y ella a él hacia el otro.
      const twist = scale(ahead, -model.sense * propeller.drag);
      this.pushAt(member.body, scale(ahead, propeller.thrust), point, twist);
    }
    for (const canopy of this.parachutes.values()) this.openParachute(canopy, dt, air, flowAt);

    for (const [id, { vehicle, member, isPlane }] of this.vehicles) {
      const { body } = member;
      const own = wings.filter((wing) => wing.body === body);
      const { driver, reading } = vehicle;
      if (own.length === 0) continue;
      const isFlying = reading.grounded < ON_GROUND;
      const hit = isFlying
        ? this.physics.castRay(body.center, [0, -1, 0], HIGHEST, { except: body.handle })
        : null;
      const hangs = [...this.parachutes.values()].some(
        ({ parachute, member: pack }) => pack.body === body && parachute.reading.inflation > 0,
      );
      const altitude = hit ? body.center[1] - hit.point[1] : 0;
      const area = own.reduce((sum, wing) => sum + wing.area, 0);
      const levers = isPlane ? leversOf(body, area) : undefined;
      const lacks = levers?.pitch === 0 ? 'tail' : levers?.roll === 0 ? 'ailerons' : null;
      this.flights.set(id, {
        altitude,
        climb: body.velocity[1],
        lacks,
        isPlane,
        velocity: body.velocity,
        stalled: !hangs && altitude > SKIMMING && own.some(({ stalled }) => stalled),
      });
      const lifting = own.reduce((sum, { force }) => sum + force[1], 0);
      vehicle.winged = own.length > 0;
      vehicle.lifted = lifting > body.mass * this.physics.weight * ROTATING;
      const isRising = driver?.stick
        ? driver.stick.pitch > ROTATES
        : driver?.brake || (driver?.aim?.pitch ?? 0) > ROTATES;
      if (!driver || !(isFlying || (isRising && vehicle.lifted))) continue;
      const frame = poseOf(member);
      const torque = stickTorque(body, frame, driver, {
        ...(levers && { levers }),
        area,
        angle: meanOf(own.map(({ angle }) => angle))!,
        air,
        velocity: flowAt(body)(body.center),
        gravity: this.physics.weight,
        altitude: this.flights.get(id)!.altitude,
        moment: this.moments.get(body) ?? ZERO,
      });
      body.push(ZERO, torque);
    }
  }

  /** N que puede dar un rotor eléctrico: con el mando a la mitad, la mitad. */
  private rotorLimit(id: EntityId, air: number): number {
    const known = this.propellers.get(id)!;
    const entity = this.plan.entities.find((piece) => piece.id === id)!;
    if (this.supply !== 'on' || this.scorched.has(id) || this.gone.has(id)) return 0;
    const { electric, radius } = known.model;
    return (staticThrust(electric!, radius, air) * controlOf(this.settings, entity)) / 100;
  }

  /** Las controladoras miran cómo va cada dron, y deciden lo que ha de dar cada rotor. */
  private stabilize(dt: number, air: number): Map<EntityId, { thrust: number; share: number }> {
    const asked = new Map<EntityId, { thrust: number; share: number }>();
    for (const [id, drone] of this.drones) {
      const { member, autopilot, rotors, command } = drone;
      const { body, entity } = member;
      const known = rotors.map((rotor) => this.propellers.get(rotor)!);
      const used = known.reduce((sum, { propeller }) => sum + propeller.power, 0);
      const watts = OWN_USE + used / ROTOR_EFFICIENCY;
      const share = this.supply === 'on' ? this.circuit.askPower(id, watts) : 0;
      const sites = rotors.map((rotor, i): RotorSite => {
        const { model, member: own } = known[i]!;
        const pose = compose(own!.body.poseAt(1), own!.offset);
        return {
          arm: subtract(toWorld(pose, model.at), body.center),
          axis: rotate(pose.rotation, model.axis ?? FORWARD),
          sense: model.sense,
          most: this.rotorLimit(rotor, air) * share ** 2,
          twist: twistOf(model.radius),
        };
      });
      const { center, velocity } = body;
      const own = new Set(this.plan.entities.map((piece) => piece.id));
      const load = this.loadOf(body);
      const below = (except?: BodyHandle) => {
        const hit = this.physics.castRay(center, [0, -1, 0], HIGHEST, { ignored: own, except });
        return hit ? center[1] - hit.point[1] : 0;
      };
      const altitude = below(load?.handle);
      // Con una carga en el gancho, lo que llega antes al suelo es ella.
      const clearance = load ? altitude - below() : altitude;
      const push = known.reduce<Vec3>(
        (sum, { propeller }, i) => add(sum, scale(sites[i]!.axis, propeller.thrust)),
        ZERO,
      );
      // Posado sobre su carga, él apenas la roza: lo que se apoya en el suelo es ella.
      const rests = ({ handle, center: [, middle] }: DynamicBody) =>
        this.physics.contactsOf(handle).some(({ point }) => point[1] < middle);
      const manual = controlOf(this.settings, entity) > 0;
      autopilot.step(
        dt,
        {
          frame: compose(body.poseAt(1), member.offset),
          center,
          velocity,
          push,
          spin: body.angularVelocity,
          mass: body.mass,
          gravity: this.physics.weight,
          clearance,
          touching: rests(body) || (load !== null && rests(load)),
          inertiaAround: (axis) => body.inertiaAround(axis, body.center),
        },
        sites,
        command,
        manual,
      );
      rotors.forEach((rotor, i) => asked.set(rotor, { thrust: autopilot.thrusts[i] ?? 0, share }));
      const reading = this.circuit.readingOf(id);
      const charges = this.plan.entities.flatMap(
        (piece) => this.circuit.readingOf(piece.id)?.charge ?? [],
      );
      const watching = reading ? Math.abs(reading.voltage * reading.current) : 0;
      const stored = this.plan.entities.reduce((sum, { id: piece, type, params }) => {
        const model = getPart(type).electrical?.(params).model;
        if (model?.kind !== 'battery') return sum;
        const full = model.voltage * model.capacity * 3600;
        return sum + full * (this.circuit.readingOf(piece)?.charge ?? 0);
      }, 0);
      drone.reading = {
        altitude,
        climb: velocity[1],
        speed: Math.hypot(velocity[0], velocity[2]),
        charge: reading ? meanOf(charges) : null,
        watts: watching,
        left: watching > 0 ? stored / watching : Infinity,
        rotors: rotors.length,
        working: sites.filter(({ most }) => most > 0).length,
        supply: share,
        strength:
          sites.reduce((sum, { most }) => sum + most, 0) / (body.mass * this.physics.weight),
        flying: autopilot.isFlying,
        manual,
      };
    }
    return asked;
  }

  /** Lo que lleva agarrado con un gancho un cuerpo. */
  private loadOf(body: DynamicBody): DynamicBody | null {
    for (const [hook, load] of this.held) {
      if (this.members.get(hook)?.body === body) return load;
    }
    return null;
  }

  /** Quien pilota un dron con el mando; null al soltarlo, y entonces se posa. */
  pilot(id: EntityId, command: FlightCommand | null): boolean {
    const drone = this.drones.get(id);
    if (drone) drone.command = command;
    return drone !== undefined;
  }

  /** null si no es una controladora que pueda volar. */
  droneOf(id: EntityId): DroneReading | null {
    return this.drones.get(id)?.reading ?? null;
  }

  /** La controladora que manda en una pieza; null si no va en un dron. */
  droneAround(id: EntityId): EntityId | null {
    const body = this.members.get(id)?.body;
    const found = [...this.drones].find(([, { member }]) => member.body === body);
    return found?.[0] ?? null;
  }

  private openParachute(
    canopy: { member: Member; parachute: Parachute; falling: boolean },
    dt: number,
    air: number,
    flowAt: (body: DynamicBody) => (point: Vec3) => Vec3,
  ): void {
    const { member, parachute } = canopy;
    const { body, entity, offset } = member;
    const car = [...this.vehicles.values()].find((other) => other.member.body === body);
    // En un coche decide quien conduce; lo que va solo no tiene quien lo abra.
    if (!car && body.velocity[1] < -FALLING) canopy.falling = true;
    const isOpen = canopy.falling || controlOf(this.settings, entity) > 0;
    const pose = compose(body.poseAt(1), offset);
    // De un coche tiran cinchas desde sus cuatro esquinas, para que baje de pie.
    const point = car
      ? add(
          body.center,
          rotate(compose(body.poseAt(1), car.member.offset).rotation, [0, HARNESS, 0]),
        )
      : pose.position;
    const pull = parachute.step(dt, isOpen, flowAt(body)(body.center), air, body.inverseMass);
    this.pushAt(body, pull, point);
  }

  /** rad que ha girado una hélice. */
  bladeAngleOf(id: EntityId): number {
    const known = this.propellers.get(id);
    return known ? known.propeller.angle * known.model.sense : 0;
  }

  /** rad/s de una hélice, y parte de los que da a toda su potencia; null si no lo es. */
  bladesOf(id: EntityId): { readonly spin: number; readonly pace: number } | null {
    const known = this.propellers.get(id);
    if (!known) return null;
    const { electric, radius } = known.model;
    const top = electric ? ratedSpin(electric, radius) : this.engines.get(id)!.engine.command.speed;
    const { spin } = known.propeller;
    return { spin, pace: top > 0 ? Math.min(1, spin / top) : 0 };
  }

  /** null si no es un paracaídas. */
  parachuteOf(id: EntityId): ParachuteReading | null {
    return this.parachutes.get(id)?.parachute.reading ?? null;
  }

  /** Parte de su potencia que se le pide a una hélice: en un coche, la pide quien conduce. */
  private throttleOf(id: EntityId): number {
    const cars = [...this.vehicles.values()];
    if (!this.propellers.has(id) || cars.length === 0) return 1;
    const forward = cars.find(({ vehicle }) => vehicle.driver)?.vehicle.driver?.forward;
    if (forward === undefined || forward < 0) return 0;
    return forward > 0 ? TICKING + (1 - TICKING) * forward : TICKING;
  }

  /** El fuego llega al combustible de un cohete. Devuelve si no ardía ya y le quedaba. */
  lightRocket(id: EntityId): boolean {
    const rocket = this.rockets.get(id)?.rocket;
    if (!rocket || rocket instanceof Turbojet || rocket.isAblaze || rocket.propellant <= 0)
      return false;
    rocket.isAblaze = true;
    return true;
  }

  /** rad que ha girado el ventilador de un motor a reacción. */
  fanOf(id: EntityId): number {
    const jet = this.rockets.get(id)?.rocket;
    return jet instanceof Turbojet ? jet.angle : 0;
  }

  /** null si no es un cohete. */
  rocketOf(id: EntityId): RocketReading | null {
    return this.rockets.get(id)?.rocket.reading ?? null;
  }

  /** Quien va dentro; null al bajarse. Devuelve si hay algo que conducir. */
  drive(id: EntityId, input: DriverInput | null): boolean {
    const car = this.vehicles.get(id);
    if (car) car.vehicle.driver = input;
    return car !== undefined;
  }

  /** null si no es un coche que pueda andar. */
  vehicleOf(id: EntityId): CarReading | null {
    const reading = this.vehicles.get(id)?.vehicle.reading;
    if (!reading) return null;
    const charges = this.plan.entities.flatMap(
      (piece) => this.circuit.readingOf(piece.id)?.charge ?? [],
    );
    const left = [...this.rockets.values()].map(({ rocket }) => rocket.reading.left);
    const paces = [...this.rockets.values()].flatMap(({ rocket }) => rocket.reading.pace ?? []);
    const props = [...this.propellers.keys()].flatMap(
      (piece) => this.engines.get(piece)?.engine.reading ?? [],
    );
    const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);
    return {
      ...reading,
      charge: meanOf(charges),
      rockets: meanOf(left),
      jets: meanOf(paces),
      burning: reading.burning + total(props.map(({ burning }) => burning)),
      used: reading.used + total(props.map(({ burnt }) => burnt)),
      spin: Math.max(reading.spin, ...props.map(({ speed }) => speed)),
      propellers: props.length,
      parachutes: this.parachutes.size,
      flight: this.flights.get(id) ?? null,
    };
  }

  /** Lleva algún cohete con combustible y con el mando abierto. */
  private isLoaded(body: DynamicBody): boolean {
    return [...this.rockets.values()].some(
      ({ rocket, member }) =>
        member.body === body &&
        rocket.propellant > 0 &&
        controlOf(this.settings, member.entity) > 0,
    );
  }

  /** Enciende los cohetes de una vagoneta sin nadie dentro. Devuelve si le quedaba combustible. */
  launch(id: EntityId): boolean {
    const sled = this.vehicles.get(id)?.vehicle;
    if (!(sled instanceof Sled) || !sled.trial.onRails) return false;
    if (!this.isLoaded(this.vehicles.get(id)!.member.body)) return false;
    sled.launched = true;
    return true;
  }

  /** null si no es una vagoneta en uso. */
  sledOf(id: EntityId): SledReading | null {
    const sled = this.vehicles.get(id)?.vehicle;
    return sled instanceof Sled ? sled.trial : null;
  }

  motorsOf(car: EntityId): EntityRecord[] {
    const body = this.vehicles.get(car)?.member.body;
    return [...this.propelling, ...this.propellers.keys()].flatMap((id) => {
      const member = this.members.get(id);
      return member?.body === body ? [member!.entity] : [];
    });
  }

  setLight(id: EntityId, light: number): void {
    this.circuit.setLight(id, light);
  }

  setDemanded(id: EntityId, demanded: boolean): void {
    this.circuit.setDemanded(id, demanded);
  }

  setDetecting(id: EntityId, detecting: boolean): void {
    this.circuit.setDetecting(id, detecting);
  }

  /** null si no está conectada. */
  readingOf(id: EntityId): ElectricalReading | null {
    return this.supply === 'cut' ? null : this.circuit.readingOf(id);
  }

  /** A que lleva un cable; null si se ha fundido. */
  cableCurrent(id: ConnectionId): number | null {
    return this.circuit.cableCurrent(id);
  }

  /** null si no es un motor de combustión. */
  engineOf(id: EntityId): EngineReading | null {
    return this.engines.get(id)?.engine.reading ?? null;
  }

  /** rad/s del eje de un motor: los de lo que lleva o, si no lleva nada, a los que gira en vacío. */
  outputSpin(id: EntityId): number {
    const spins = this.outputs.filter((output) => output.id === id).map(spinOf);
    if (spins.length === 0) return this.freeSpin(id);
    return spins.reduce((most, spin) => Math.max(most, Math.abs(spin)), 0);
  }

  private freeSpin(id: EntityId): number {
    if (this.propelling.has(id)) return this.propelledSpin(id);
    const engine = this.engines.get(id)?.engine;
    if (engine) return Math.abs(engine.reading.speed);
    const entity = this.plan.entities.find((piece) => piece.id === id);
    if (this.supply === 'cut' || !entity || !getPart(entity.type).drive) return 0;
    if (this.circuit.has(id)) return Math.abs(this.circuit.motorCommand(id).speed);
    const turns = this.supply === 'on' && !this.scorched.has(id);
    const asked = this.commands.get(id);
    return turns ? Math.abs(asked?.speed ?? driveOf(entity).speed) : 0;
  }

  /** rad/s del eje de un motor que mueve un coche. */
  private propelledSpin(id: EntityId): number {
    const engine = this.engines.get(id)?.engine;
    if (engine) return Math.abs(engine.reading.speed);
    const own = this.members.get(id)!.body;
    const car = [...this.vehicles.values()].find(({ member }) => member.body === own);
    return car?.vehicle.reading.spin ?? 0;
  }

  /** W que puede dar una central, por lo que hace su aparato. */
  generate(id: EntityId, watts: number): void {
    this.circuit.setWatts(id, watts);
  }

  /** null si no es una pieza con agua. */
  fluidOf(id: EntityId): HydraulicReading | null {
    return this.plumbing.readingOf(id);
  }

  /** Parte llena de un depósito; null si no lo es. */
  levelOf(id: EntityId): number | null {
    return this.plumbing.levelOf(id);
  }

  /** Lo que contiene un recipiente; null si no lo es. */
  mixtureOf(id: EntityId): Mixture | null {
    return this.glassware.mixtureOf(id);
  }

  /** A un depósito solo le importa cuánto: en las tuberías todo es agua. */
  pour(id: EntityId, portion: Portion): void {
    this.plumbing.pour(id, portion.volume / 1000);
    this.glassware.pour(id, portion);
  }

  displace(id: EntityId, volume: number): void {
    this.plumbing.displace(id, volume);
  }

  /** Saca m³ de agua de un depósito. */
  drain(id: EntityId, volume: number): void {
    this.plumbing.pour(id, -volume);
  }

  /** Calienta un recipiente con tantos julios. */
  heat(id: EntityId, energy: number): void {
    if (!this.frozen) this.glassware.heat(id, energy);
  }

  get paused(): boolean {
    return this.frozen;
  }

  pipeFlow(id: ConnectionId): number {
    return this.plumbing.pipeFlow(id);
  }

  /** Agua que sale de los caños. */
  get jets(): Jet[] {
    return this.frozen ? [] : this.plumbing.jets;
  }

  /** Líquido que ha caído de las buretas en el último paso. */
  get poured() {
    return this.frozen ? [] : this.glassware.poured;
  }

  /** Se ha estropeado, por la corriente o por el calor. */
  isBroken(id: EntityId): boolean {
    return this.scorched.has(id) || this.circuit.isBroken(id);
  }

  repair(id: EntityId): void {
    this.scorched.delete(id);
    const engine = this.engines.get(id)?.engine;
    if (engine) engine.seized = false;
    this.circuit.repair(id);
  }

  /** Empapa un aparato, o lo seca. */
  setWet(id: EntityId, isWet: boolean): void {
    this.circuit.setWet(id, isWet);
  }

  /** A esos °C ya no funciona, hasta que se repare. */
  scorch(id: EntityId, celsius: number): void {
    if (this.isBroken(id)) return;
    this.spoil(id);
    this.heatFailures.push({ entity: id, celsius });
  }

  /** Deja de funcionar, hasta que se repare. */
  spoil(id: EntityId): void {
    this.scorched.add(id);
    const engine = this.engines.get(id)?.engine;
    if (engine) engine.seized = true;
    this.circuit.spoil(id);
  }

  takeFailures(): Failure[] {
    return [...this.heatFailures.splice(0), ...this.circuit.takeFailures()];
  }

  afterStep(dt: number): void {
    for (const body of this.bodies) {
      body.capture(dt);
      this.listen(body);
      if (body.moving && body.height < FALL_LIMIT) body.disable();
    }
    if (this.frozen) return;
    if (this.supply === 'cut') this.sinceCut += dt;
    this.solver.afterStep(dt);
    this.ropes.afterStep(dt);
  }

  /** Un cambio brusco de velocidad es un golpe: contra el suelo, contra otra pieza o al tensarse. */
  private listen(body: DynamicBody): void {
    const velocity = body.velocity;
    const before = this.lastVelocity.get(body);
    this.lastVelocity.set(body, velocity);
    if (!before || this.frozen) return;
    const change = Math.hypot(...subtract(velocity, before));
    if (change < IMPACT_SPEED) return;
    this.impacts.push({ point: body.center, speed: change, materialId: this.materials.get(body)! });
  }

  /** Los golpes desde la última vez que se preguntó. */
  takeImpacts(): Impact[] {
    const impacts = this.impacts;
    this.impacts = [];
    return impacts;
  }

  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
    for (const body of this.bodies) {
      if (frozen) body.freeze();
      else body.unfreeze();
    }
  }

  /** La mesa en la que está un astro. */
  private orreryOf(id: EntityId): Orrery | undefined {
    return this.orreries.find((orrery) => orrery.has(id));
  }

  private frameOf({ table }: Orrery, alpha: number): Transform {
    return this.poseOf(table.id, alpha) ?? table.transform;
  }

  astroOf(id: EntityId): AstroReading | null {
    return this.orreryOf(id)?.readingOf(id) ?? null;
  }

  /** El cielo que se ve desde un astro. `watched`: lo mira alguien, y los eclipses van despacio. */
  skyFrom(id: EntityId, watched = false): readonly Sighting[] | null {
    const orrery = this.orreryOf(id);
    if (!orrery) return null;
    orrery.watched = watched ? id : null;
    return orrery.skyFrom(id);
  }

  /** m/s de un astro alrededor de su centro. */
  headingOf(id: EntityId): Vec3 | null {
    const orrery = this.orreryOf(id);
    return orrery ? orrery.headingOf(id, this.frameOf(orrery, 1)) : null;
  }

  /** Ese astro se ha estrellado, o se ha ido de la mesa. */
  isAstray(id: EntityId): boolean {
    return this.orreryOf(id)?.isGone(id) ?? false;
  }

  tableOf(id: EntityId): TableReading | null {
    return this.orreries.find(({ table }) => table.id === id)?.reading ?? null;
  }

  /** El astro que se ve en una dirección, y a cuántos m. */
  pickAstro(origin: Vec3, direction: Vec3): { id: EntityId; far: number } | null {
    const radiusOf = (id: EntityId) =>
      this.plan.entities.find((entity) => entity.id === id)!.params.radius!;
    const found = this.orreries.flatMap(
      (orrery) => orrery.pick(origin, direction, this.frameOf(orrery, 1), radiusOf) ?? [],
    );
    return found.sort((a, b) => a.far - b.far)[0] ?? null;
  }

  /** null si la pieza está fija. */
  poseOf(id: EntityId, alpha: number): Transform | null {
    const orrery = this.orreryOf(id);
    if (orrery) return orrery.poseOf(id, this.frameOf(orrery, alpha), alpha);
    const member = this.members.get(id);
    if (!member) return null;
    const { entity, body, offset } = member;
    return body.untouched ? entity.transform : compose(body.poseAt(alpha), offset);
  }

  motionOf(id: EntityId): Motion {
    const body = this.members.get(id)?.body;
    if (!body) return { speed: 0, spin: 0 };
    return { speed: Math.hypot(...body.velocity), spin: Math.hypot(...body.angularVelocity) };
  }

  private readonly reaches = new Map<DynamicBody, { id: EntityId; reach: number }>();

  /** Los cuerpos que van más deprisa que eso. Lleva el nombre de su vehículo, si tiene. */
  fastMovers(speed: number, alpha: number): Mover[] {
    return this.bodies.flatMap((body) => {
      if (Math.hypot(...body.velocity) < speed) return [];
      let known = this.reaches.get(body);
      if (!known) {
        const members = [...this.members.values()].filter((member) => member.body === body);
        if (members.length === 0) return [];
        const main = members.find(({ entity }) => this.vehicles.has(entity.id)) ?? members[0]!;
        const reach = Math.max(
          ...members.map(({ entity, offset }) => {
            const { min, max } = boundsOf(getEntityShapes(entity));
            return Math.hypot(...offset.position) + Math.hypot(...subtract(max, min)) / 2;
          }),
        );
        known = { id: main.entity.id, reach };
        this.reaches.set(body, known);
      }
      return [{ ...known, position: body.poseAt(alpha).position, velocity: body.velocity }];
    });
  }

  /** Tensión de una cuerda; null si no es de este mecanismo. */
  ropeReading(id: ConnectionId): RopeReading | null {
    return this.ropes.readingOf(id);
  }

  ropeShape(id: ConnectionId): RopeShape | null {
    return this.ropes.shapeOf(id);
  }

  setFlux(id: EntityId, flux: number): void {
    this.circuit.setFlux(id, flux);
  }

  /** Cuerpo de una pieza que se mueve; null si está fija. */
  /** Su cuerpo físico, se mueva o no. */
  solidOf(id: EntityId): BodyHandle | null {
    return this.handleOf.get(id) ?? null;
  }

  /** Le falta metal: desde ahora choca y pesa como estas formas. */
  reshape(id: EntityId, shapes: readonly PlacedShape[], density?: number): void {
    const [handle, transform] = [this.handleOf.get(id), this.seats.get(id)];
    const entity = this.plan.entities.find((piece) => piece.id === id);
    if (handle === undefined || !transform || !entity || this.gone.has(id)) return;
    const part = describePart(entity);
    const physical = density === undefined ? part.physical : { ...part.physical, density };
    this.physics.reshapePart(handle, { ...part, transform, shapes, physical });
    if (density === undefined || shapes.length === 0) return;
    // Con menos cuerpo, el aire y las ondas también lo empujan menos.
    const { min, max } = boundsOf(shapes);
    for (const drag of this.drags)
      drag.boxes = drag.boxes.map((box) =>
        box.id === id ? { ...box, size: subtract(max, min) } : box,
      );
  }

  bodyOf(id: EntityId): DynamicBody | null {
    return this.members.get(id)?.body ?? null;
  }

  /** La deja quieta en otro sitio. Solo para lo que no está unido a nada. */
  putDown(id: EntityId, pose: Transform): void {
    const member = this.members.get(id);
    member?.body.place(compose(pose, inverse(member.offset)));
  }

  /** Un gancho agarra, o suelta, otro cuerpo: la cuerda tira de los dos juntos. */
  setHeld(hook: EntityId, body: DynamicBody | null): void {
    if (body) this.held.set(hook, body);
    else this.held.delete(hook);
  }

  dispose(): void {
    for (const handle of this.handles) this.physics.removeBody(handle);
  }

  /** rad/s medios del eje de un motor o una turbina, en su sentido; null si no lleva nada. */
  private shaftSpin(id: EntityId, dt: number): number | null {
    const own = this.shafts.filter((shaft) => shaft.id === id);
    if (own.length === 0) return null;
    return own.reduce((sum, shaft) => sum + meanSpinOf(shaft, dt) * shaft.sense, 0) / own.length;
  }

  /** Empuja lo que haya en el eje; si son varias cosas, se reparte entre ellas. */
  private turnShaft(id: EntityId, speed: number, gain: number): void {
    const own = this.shafts.filter((shaft) => shaft.id === id);
    for (const shaft of own) this.pushShaft(shaft, speed, gain / own.length);
  }

  private pushShaft(shaft: Actuator, speed: number, gain: number): void {
    this.pushes.push({ shaft, speed, gain });
  }

  /** Al final, cuando ya se sabe con qué giro empieza el paso cada eje. */
  private driveShafts(dt: number): void {
    for (const motor of this.supply === 'cut' ? this.motors : []) this.coast(motor, dt);
    for (const motor of this.steady) {
      if (this.supply !== 'on' || this.scorched.has(motor.id)) {
        this.coast(motor, dt);
        continue;
      }
      const asked = this.commands.get(motor.id);
      if (asked) {
        this.pushShaft(motor, asked.speed, asked.gain);
        continue;
      }
      const gain = isFastMotor(motor) ? gainWithin(motor, dt) : motorGain(motor);
      this.pushShaft(motor, motor.speed, gain);
    }
    for (const { shaft, speed, gain } of this.pushes) {
      shaft.drive.push(speed * shaft.sense - hiddenSpinOf(shaft), gain);
    }
    this.pushes = [];
  }

  /** Sin corriente, un motor no frena en seco: solo roza, y lo que lleva sigue por su inercia. */
  private coast(motor: Actuator, dt: number): void {
    const torque = BEARING_DRAG / easeOf(motor);
    this.pushShaft(motor, 0, gainWithin({ ...motor, speed: 0, torque }, dt));
  }

  private runEngines(dt: number): void {
    this.fuelLines.step(dt);
    const { air, friction, temperature } = rulesOf(this.settings.rules ?? {});
    const sound = soundSpeed(temperature);
    for (const { vehicle } of this.vehicles.values()) {
      if (this.supply !== 'on') vehicle.driver = null;
      vehicle.step(dt, this.physics, friction, air, sound);
    }
    for (const [id, { entity, engine }] of this.engines) {
      if (this.propelling.has(id)) continue;
      const asked = (controlOf(this.settings, entity) / 100) * this.throttleOf(id);
      const throttle = this.supply === 'on' ? asked : 0;
      const propeller = this.propellers.get(id)?.propeller;
      engine.step(dt, throttle, propeller?.spin ?? this.shaftSpin(id, dt), air);
      if (propeller) continue;
      this.turnShaft(id, engine.command.speed, engine.command.gain);
    }
  }

  private readonly turbines = new Map<EntityId, { turbine: Turbine; hub: Vec3; at: Transform }>();

  turbineOf(id: EntityId): Turbine | null {
    return this.turbines.get(id)?.turbine ?? null;
  }

  /** El viento vuelve la cabeza de los aerogeneradores, gira sus palas y les da potencia. */
  private turnTurbines(dt: number): void {
    if (this.turbines.size === 0) return;
    const { air, wind } = rulesOf(this.settings.rules ?? {});
    const windAt = this.settings.windAt ?? (() => windOf(wind));
    for (const [id, { turbine, hub, at }] of this.turbines) {
      if (this.gone.has(id)) continue;
      const pose = this.poseOf(id, 1) ?? at;
      const flow = windAt(toWorld(pose, hub));
      this.circuit.setWatts(id, turbine.step(dt, flow, air, pose.rotation));
    }
  }

  private runCircuit(dt: number): void {
    const loaded = new Map<EntityId, { total: number; count: number }>();
    for (const motor of this.motors) {
      const { total, count } = loaded.get(motor.id) ?? { total: 0, count: 0 };
      loaded.set(motor.id, {
        total: total + meanSpinOf(motor, dt) * motor.sense,
        count: count + 1,
      });
    }
    for (const { id } of this.plan.entities) {
      if (this.propelling.has(id)) continue;
      const load = loaded.get(id);
      this.circuit.setSpin(id, load ? load.total / load.count : null);
    }
    if (this.supply === 'cut') return;
    this.turnTurbines(dt);
    this.circuit.step(dt);
    for (const motor of this.motors) {
      const { id } = motor;
      const { speed, gain } = this.circuit.motorCommand(id);
      // Si mueve varias cosas, se reparte entre ellas.
      this.pushShaft(motor, speed, gain / loaded.get(id)!.count);
    }
  }

  /** Parte de su tensión nominal que recibe una pieza; null si no tiene cables. */
  private supplyOf({ id, type, params }: EntityRecord): number | null {
    const reading = this.circuit.readingOf(id);
    const nominal = getPart(type).supply?.(params);
    return reading && nominal ? Math.abs(reading.voltage) / nominal : null;
  }

  private runPlumbing(dt: number): void {
    for (const piston of this.pistons) {
      const { a, b, axis, sense } = piston;
      const along = rotate((a ?? b)!.rotation, axis);
      const advance = sense * dot(subtract(a?.advance ?? ZERO, b?.advance ?? ZERO), along);
      piston.extension += advance;
      piston.speed = advance / dt;
    }
    const speeds = new Map(this.pistons.map(({ id, speed }) => [id, speed]));
    this.plumbing.step(dt, {
      gravity: this.physics.weight,
      heightOf: ({ id, transform }, point) => toWorld(this.poseOf(id, 1) ?? transform, point)[1],
      controlOf: (entity) => controlOf(this.settings, entity),
      supplyOf: (entity) => this.supplyOf(entity),
      speedOf: ({ id }) => speeds.get(id) ?? this.shaftSpin(id, dt) ?? 0,
    });
    for (const [id, watts] of this.plumbing.plants) this.circuit.setWatts(id, watts);
    for (const { id, drive, sense } of this.pistons) {
      const { speed, gain } = this.plumbing.pistonCommand(id);
      drive.push(speed * sense, Math.min(gain, MAX_PISTON_GAIN));
    }
    for (const { id } of this.shafts) {
      if (this.engines.has(id)) continue;
      const { speed, gain } = this.plumbing.pistonCommand(id);
      this.turnShaft(id, speed, gain);
    }
  }

  private ramOf(piston: PistonActuator, load: EntityId, stroke: number): Ram {
    const { id, a, b, axis, sense } = piston;
    const body = (a ?? b)!;
    // Con la carga fija, lo que se mueve es el cilindro, y hacia el otro lado.
    const side = a ? sense : -sense;
    return {
      cylinder: id,
      load,
      body,
      stroke,
      state: () => {
        const { force } = this.plumbing.pistonCommand(id);
        const out = scale(rotate(body.rotation, axis), side);
        return { out, extension: piston.extension, force };
      },
      free: () => this.plumbing.freeSpeed(id),
    };
  }

  /**
   * Un carro llega hasta donde se acaba lo que lo sostiene, sin que sus ruedas se salgan. null si
   * no es un carro.
   */
  private trolleyLimits(
    link: ConnectionRecord,
    entities: Readonly<Record<EntityId, EntityRecord>>,
  ): [number, number] | null {
    const piece = entities[link.a]!;
    if (!getPart(piece.type).trolley) return null;
    const { anchor, axis } = connectionFrame(link, piece);
    const wheels = piece.params.size! * TROLLEY_WHEELS;
    const reach = (direction: Vec3) =>
      Math.max(0, this.physics.reachAlong(anchor, direction, SCENERY_GAP, TROLLEY_RANGE) - wheels);
    return [-reach(scale(axis, -1)), reach(axis)];
  }

  /** Una unión al escenario solo vale si se apoya en él, o en algo anclado. */
  private restsOnScenery(
    link: ConnectionRecord,
    entities: Readonly<Record<EntityId, EntityRecord>>,
  ): boolean {
    if (!['hinge', 'slider', 'ball', 'spring'].includes(link.kind)) return true;
    const point =
      link.kind === 'spring' ? link.anchorB : connectionFrame(link, entities[link.a]!).anchor;
    return this.physics.touchesFixed(point, SCENERY_GAP);
  }

  private addJoint(
    link: ConnectionRecord,
    entities: Readonly<Record<EntityId, EntityRecord>>,
    a: BodyHandle,
    b: BodyHandle | null,
  ): JointDrive | null {
    const pieceA = entities[link.a]!;
    const pieceB = link.b === null ? null : entities[link.b]!;
    const { anchor, axis } = connectionFrame(link, pieceA);
    const { params } = link;
    switch (link.kind) {
      case 'hinge':
        return this.physics.addJoint({
          kind: 'hinge',
          a,
          b,
          anchor,
          axis,
          motor: this.motorFor(pieceA, pieceB, axis),
          limits: hingeLimits(params),
        });
      case 'slider':
        return this.physics.addJoint({
          kind: 'slider',
          a,
          b,
          anchor,
          axis,
          limits: pistonOf(link, entities)?.limits ??
            this.trolleyLimits(link, entities) ?? [-params.travel!, params.travel!],
        });
      case 'ball':
        return this.physics.addJoint({ kind: 'ball', a, b, anchor });
      case 'spring': {
        const anchorB = pieceB
          ? compose(pieceB.transform, { position: link.anchorB, rotation: [0, 0, 0, 1] }).position
          : link.anchorB;
        const { stiffness, damping } = params;
        return this.physics.addJoint({
          kind: 'spring',
          a,
          b,
          anchor,
          anchorB,
          // En reposo tal como se construyó.
          length: distance(anchor, anchorB),
          stiffness: stiffness!,
          damping: damping!,
        });
      }
      // La soldadura ya está en los cuerpos, la correa en CouplingSolver, la cuerda en RopeSolver,
      // los cables en Circuit, las tuberías en Plumbing y las mangueras en FuelLines.
      case 'weld':
      case 'belt':
      case 'rope':
      case 'wire':
      case 'cord':
      case 'pipe':
      case 'hose':
        return null;
    }
  }

  /** Qué cuerpo lleva cada parada de las cuerdas, y respecto a qué gira cada tambor. */
  private ropeSetups(
    entities: Readonly<Record<EntityId, EntityRecord>>,
    bodyOf: ReadonlyMap<EntityId, { handle: BodyHandle; fixed: boolean; body: DynamicBody | null }>,
  ): RopeSetup[] {
    const links = this.plan.connections;
    const hinges = links.filter(({ kind }) => kind === 'hinge');
    const sidesOf = (link: ConnectionRecord) =>
      [link.a, link.b].map((id) => (id === null ? null : bodyOf.get(id)!));
    /** El cuerpo que sostiene el eje de una rueda (null, si no se mueve); undefined si no hay. */
    const carrierOf = (wheel: EntityRecord): DynamicBody | null | undefined => {
      const own = bodyOf.get(wheel.id)!.handle;
      for (const link of hinges) {
        if (!isCoaxial(link, entities[link.a]!, wheel)) continue;
        const sides = sidesOf(link);
        const [mine, other] = sides[0]?.handle === own ? sides : [sides[1], sides[0]];
        if (mine?.handle !== own || other?.handle === own) continue;
        return other?.body ?? null;
      }
      return undefined;
    };
    // Cómo puede moverse cada cuerpo: si gira sujeto a algo fijo, la cuerda solo puede girarlo.
    const movers = new Map<DynamicBody, PulledBody>();
    const moverOf = (body: DynamicBody): PulledBody => {
      const known = movers.get(body);
      if (known) return known;
      const toGround = links.filter((link) => {
        if (link.kind !== 'hinge' && link.kind !== 'ball' && link.kind !== 'slider') return false;
        const [a, b] = sidesOf(link);
        const fixed = (side: typeof a) => !side || side.fixed;
        return (a?.body === body && fixed(b)) || (b?.body === body && fixed(a));
      });
      const frames = toGround.map((link) => ({
        kind: link.kind,
        ...connectionFrame(link, entities[link.a]!),
      }));
      const [first] = frames;
      const coaxial =
        first?.kind === 'hinge' &&
        frames.every(
          ({ kind, axis }) => kind === 'hinge' && Math.abs(dot(axis, first.axis)) > 0.999,
        );
      const mover =
        frames.length === 1 && first!.kind === 'slider'
          ? slid(body, first!.axis)
          : frames.length === 1 && first!.kind === 'ball'
            ? swiveled(body, first!.anchor)
            : coaxial
              ? pivoted(body, first!.anchor, first!.axis)
              : body;
      movers.set(body, mover);
      return mover;
    };
    const clusters = new Map<string, PulledBody>();

    return links.flatMap((link) => {
      if (link.kind !== 'rope') return [];
      const stops = ropeStops(link, entities);
      const pieces = stops.map(({ entity }) => (entity === null ? null : entities[entity]!));
      const own = pieces.map((piece) => (piece && bodyOf.get(piece.id)!.body) ?? null);
      // Una polea en un eje no gira por la cuerda: el tirón va a lo que sostiene su eje.
      const pulled = pieces.map((piece, k): PulledBody | null => {
        const wheel = stops[k]!.wheel;
        if (piece && wheel && !wheel.winch) {
          const carrier = carrierOf(piece);
          if (carrier !== undefined) return carrier && moverOf(carrier);
        }
        return own[k] ? moverOf(own[k]) : null;
      });
      return {
        id: link.id,
        stops,
        strength: link.params.strength!,
        bodies: own,
        bodyAt: (k) => {
          const piece = pieces[k];
          const held = piece && this.held.get(piece.id);
          if (!held || !own[k]) return pulled[k]!;
          const key = `${piece.id}:${held.handle}`;
          if (!clusters.has(key)) clusters.set(key, joined(own[k], held));
          return clusters.get(key)!;
        },
        carriers: pieces.map((piece, k) =>
          piece && stops[k]!.wheel?.winch ? carrierOf(piece) : undefined,
        ),
        axes: pieces.map((piece) =>
          piece ? rotate(piece.transform.rotation, [0, 1, 0]) : ([0, 1, 0] as Vec3),
        ),
      };
    });
  }

  /** Impulso propio de un motor sin cables. */
  private motorFor(a: EntityRecord, b: EntityRecord | null, axis: Vec3): JointMotor | undefined {
    const found = driverOn(a, b, axis, isMotor);
    if (!found || this.circuit.has(found.motor.id)) return undefined;
    const { speed, torque } = driveOf(found.motor);
    // Sin par propio lo manda su aparato en cada paso: un tope de 0 N·m no lo dejaría.
    return torque > 0 ? { speed: speed * found.sense, torque } : undefined;
  }
}

const driveOf = ({ type, params }: EntityRecord) => getPart(type).drive!(params);

/** El cilindro sobre cuyo vástago está montada una corredera, y lo que la deja avanzar. */
function pistonOf(link: ConnectionRecord, entities: Readonly<Record<EntityId, EntityRecord>>) {
  const cylinder = link.kind === 'slider' && link.b !== null ? entities[link.b]! : null;
  const model = cylinder && getPart(cylinder.type).hydraulic?.(cylinder.params).model;
  if (model?.kind !== 'cylinder') return null;
  const { axis } = connectionFrame(link, entities[link.a]!);
  const along = rotate(invert(cylinder!.transform.rotation), axis)[1];
  if (Math.abs(along) < 0.99) return null;
  const limits = along > 0 ? ([0, model.stroke] as const) : ([-model.stroke, 0] as const);
  return { id: cylinder!.id, axis, sense: Math.sign(along), limits, stroke: model.stroke };
}

/** Topes de una bisagra en radianes; sin topes, si deja dar la vuelta entera. */
function hingeLimits({ from = -180, to = 180 }: PartParams): [number, number] | undefined {
  if (from <= -180 && to >= 180) return undefined;
  return [(from * Math.PI) / 180, (to * Math.PI) / 180];
}

/** El servo en cuyo eje gira una bisagra, el sentido en que la mueve y su par. */
function servoOn(link: ConnectionRecord, entities: Readonly<Record<EntityId, EntityRecord>>) {
  const [a, b] = [entities[link.a]!, link.b === null ? null : entities[link.b]!];
  const { axis } = connectionFrame(link, a);
  for (const [servo, sign] of [[b, 1] as const, [a, -1] as const]) {
    const model = servo && getPart(servo.type).servo;
    if (!model) continue;
    const along = rotate(invert(servo!.transform.rotation), axis)[1];
    if (Math.abs(along) < 0.99) continue;
    return { servo: servo!, sense: sign * Math.sign(along), torque: model(servo!.params).torque };
  }
  return null;
}

const isShaker = ({ type, params }: EntityRecord) =>
  getPart(type).apparatus?.(params).kind === 'shaker';
const isMotor = ({ type }: EntityRecord) => getPart(type).drive !== undefined;
/** Turbina o motor de combustión: el par de su eje cambia en cada paso. */
const turnsShaft = ({ type, params }: EntityRecord) => {
  const { engine, hydraulic } = getPart(type);
  return engine !== undefined || hydraulic?.(params).model.kind === 'turbine';
};

/** El motor en cuyo eje está una bisagra. */
function findDriver(
  link: ConnectionRecord,
  entities: Readonly<Record<EntityId, EntityRecord>>,
  isDriver: (entity: EntityRecord) => boolean,
): { id: EntityId; axis: Vec3; sense: number } | null {
  const [a, b] = [entities[link.a]!, link.b === null ? null : entities[link.b]!];
  const { axis } = connectionFrame(link, a);
  const found = driverOn(a, b, axis, isDriver);
  return found && { id: found.motor.id, axis, sense: found.sense };
}

/** Si una de las dos piezas es un motor y la bisagra está en su eje, cuál y en qué sentido. */
function driverOn(
  a: EntityRecord,
  b: EntityRecord | null,
  axis: Vec3,
  isDriver: (entity: EntityRecord) => boolean,
): { motor: EntityRecord; sense: number } | null {
  for (const [motor, sign] of [[b, 1] as const, [a, -1] as const]) {
    if (!motor || !isDriver(motor)) continue;
    // Componente del eje de la bisagra a lo largo del eje del motor, su Y.
    const along = rotate(invert(motor.transform.rotation), axis)[1];
    if (Math.abs(along) >= 0.99) return { motor, sense: sign * Math.sign(along) };
  }
  return null;
}
