import type { Bearing, StickInput } from '@/systems/flight/aim';
import { machDrag } from './sonic';
import {
  add,
  clamp,
  compose,
  cross,
  distance,
  dot,
  quatAround,
  rotate,
  scale,
  subtract,
  toLocal,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import type { VehicleModel, VehicleWheel } from '@/entities/types';
import { toWorld } from '@/systems/electricity/terminals';
import type { Powertrain } from './powertrain';

/** Lo que hace quien conduce. */
export interface DriverInput {
  /** De -1, atrás, a 1, adelante. */
  readonly forward: number;
  /** -1 izquierda, 1 derecha. */
  readonly turn: number;
  readonly brake: boolean;
  /** Enciende los cohetes. */
  readonly boost: boolean;
  /** Baja el morro en el aire; subirlo es la tecla del freno. */
  readonly dive: boolean;
  /** Volando, hacia dónde se quiere ir; las teclas mandan sobre él. */
  readonly aim?: Bearing;
  /** Lo lleva una palanca: la tecla del freno solo frena. */
  readonly stick?: StickInput;
}

export interface WheelState {
  /** m que ha subido respecto a su sitio con el coche parado. */
  readonly lift: number;
  /** rad que está girada para tomar la curva. */
  readonly steer: number;
  /** rad que ha rodado. */
  readonly roll: number;
}

export interface VehicleReading {
  /** m/s; negativa, marcha atrás. */
  readonly speed: number;
  /** m, L y J de la batería desde que se puso en marcha. */
  readonly distance: number;
  readonly used: number;
  readonly energy: number;
  /** L/s y W de ahora mismo. */
  readonly burning: number;
  readonly watts: number;
  /** Los motores que lleva puestos. */
  readonly motors: readonly Powertrain['kind'][];
  /** rad/s del que más gira. */
  readonly spin: number;
  readonly wheels: readonly WheelState[];
  /** Ruedas que tocan algo. */
  readonly grounded: number;
}

const GRAVITY = 9.81;
/** 1/s con los que se corrige una desviación, y rad a partir de los que ya no es eso. */
const HEADING_HOLD = 3;
const KNOCKED = 0.1;
/** En el aire: lo que baja el morro con la trayectoria, y 1/s² y 1/s con los que se endereza. */
const NOSE_FOLLOWS = 0.4;
const AIR_STIFFNESS = 12;
const AIR_DAMPING = 6;
/** m que se hunde la suspensión con el peso del propio coche. */
const SAG = 0.06;
/** m que puede subir una rueda antes de llegar al tope, que es mucho más duro. */
const TRAVEL = 0.07;
const STOP_STIFFNESS = 4;
/** Parte del amortiguamiento crítico. */
const DAMPING = 0.5;
/** m/s a los que se mueve la suspensión, como mucho: un bordillo es un salto entre dos pasos. */
const FASTEST_BUMP = 1.5;
/** Veces el peso que le toca que aguanta una rueda. */
const HARDEST = 6;
/** m por encima de la rueda desde donde se busca el suelo. */
const LOOK_ABOVE = 0.15;
/** Por delante, debajo y por detrás del eje, en radios: así la rueda sube a un bordillo. */
const PROBES = [-0.6, 0, 0.6];

/** Rozamiento de la goma con el suelo, y su resistencia a rodar. */
const GRIP = 0.9;
const ROLLING = 0.015;
/** Parte del deslizamiento que corrige un neumático en cada paso, y cuánto insiste en volver. */
const SLIP_DAMPING = 0.3;
const SLIP_STIFFNESS = 0.08;
/** m que tiene que rodar para olvidar lo que se había deformado. */
const RELAXATION = 0.3;

const MAX_STEER = 0.55;
/** m/s a los que solo se gira la mitad: a mucha velocidad volcaría. */
const STEER_HALF = 7;
/** rad/s a los que gira el volante. */
const STEER_RATE = 2.2;
/** Parte de su peso que ha de seguir llevando el eje de delante para empujar con todo. */
const FRONT_LOAD = 0.45;
/** Parte del agarre que se puede gastar en empujar: el resto es para seguir recto. */
const TRACTION = 0.7;
/** Lo que insiste el control de estabilidad en que el coche gire lo que pide el volante, en 1/s. */
const STABILITY = 4;
/** m/s a los que actúa del todo. */
const STABLE_FROM = 12;
/** Acelerador en marcha atrás. */
const REVERSE = 0.4;
/** Lo que le frena el aire, en partes del cuadrado de lo que mide de largo: m² por coeficiente. */
const AIR_DRAG = 0.13;
/** m/s por debajo de los que la otra marcha ya no es frenar. */
const SHIFT_SPEED = 0.4;

interface Wheel extends VehicleWheel {
  /** N que le tocan con el coche quieto y en llano. */
  readonly load: number;
  lift: number;
  steer: number;
  roll: number;
  /** m que está deformado el neumático, a lo largo y de lado. */
  long: number;
  side: number;
  touching: boolean;
}

/**
 * Coche con ruedas independientes, dos a dos o en triciclo. Cada una busca el suelo con rayos y empuja como un muelle
 * con amortiguador; el neumático agarra hasta donde le deja el peso que lleva encima.
 */
export class Vehicle {
  driver: DriverInput | null = null;
  /** Sus alas ya casi lo sostienen: la tecla del freno levanta el morro, y se frena con la de atrás. */
  lifted = false;
  /** Lleva alas: en el aire manda quien conduce. */
  winged = false;
  private readonly wheels: Wheel[];
  /** m² */
  private readonly airDrag: number;
  private steering = 0;
  /** rad que se ha desviado desde que se soltó el volante. */
  private astray = 0;
  private speed = 0;
  private distance = 0;
  private used = 0;
  private energy = 0;

  constructor(
    private readonly model: VehicleModel,
    private readonly body: DynamicBody,
    private readonly offset: Transform,
    private readonly motors: readonly Powertrain[],
  ) {
    const lengths = model.wheels.map(({ at }) => at[2]);
    this.airDrag = AIR_DRAG * (Math.max(...lengths) - Math.min(...lengths)) ** 2;
    // El reparto entre delante y detrás, según dónde quede el centro de masas con lo que lleve.
    const center = toLocal(this.frame, body.center);
    const ends = model.wheels.map(({ at }) => at[2]);
    const [front, rear] = [Math.min(...ends), Math.max(...ends)];
    const behind = clamp((center[2] - front) / (rear - front), 0.15, 0.85);
    const weight = body.mass * GRAVITY;
    this.wheels = model.wheels.map((wheel) => ({
      ...wheel,
      load:
        (weight * (wheel.at[2] === front ? 1 - behind : behind)) /
        ends.filter((z) => z === wheel.at[2]).length,
      lift: 0,
      steer: 0,
      roll: 0,
      long: 0,
      side: 0,
      touching: true,
    }));
  }

  get reading(): VehicleReading {
    const { speed, distance, used, energy, wheels, motors } = this;
    const uses = motors.map(({ use }) => use);
    const grounded = wheels.filter(({ touching }) => touching).length;
    return {
      speed,
      distance,
      used,
      energy,
      burning: uses.reduce((sum, { burning }) => sum + burning, 0),
      watts: uses.reduce((sum, { watts }) => sum + watts, 0),
      motors: motors.map(({ kind }) => kind),
      spin: uses.reduce((most, { spin }) => Math.max(most, spin), 0),
      grounded,
      wheels: wheels.map(({ lift, steer, roll }) => ({ lift, steer, roll })),
    };
  }

  private get frame(): Transform {
    return compose(this.body.poseAt(1), this.offset);
  }

  /** `friction`: multiplica el agarre. */
  step(dt: number, physics: PhysicsWorld, friction: number, air: number, sound = Infinity): void {
    const { frame, body, driver } = this;
    const up = rotate(frame.rotation, [0, 1, 0]);
    const ahead = rotate(frame.rotation, [0, 0, -1]);
    this.speed = dot(body.velocity, ahead);
    this.distance += Math.abs(this.speed) * dt;

    const wantsBack = (driver?.forward ?? 0) < 0;
    const wantsAhead = (driver?.forward ?? 0) > 0;
    const isBraking =
      !driver ||
      (driver.brake && (!this.lifted || driver.stick !== undefined)) ||
      (wantsAhead && this.speed < -SHIFT_SPEED) ||
      (wantsBack && this.speed > SHIFT_SPEED);
    const push = this.runMotors(dt, air, isBraking);
    this.turnWheels(dt);

    for (const wheel of this.wheels) {
      const heading = rotate(
        frame.rotation,
        rotate(quatAround([0, 1, 0], wheel.steer), [0, 0, -1]),
      );
      const ground = this.findGround(wheel, frame, up, heading, physics);
      const before = wheel.lift;
      wheel.lift = ground ? ground.lift : -SAG;
      wheel.touching = ground !== null;
      if (!ground) {
        wheel.long = wheel.side = 0;
        wheel.roll += (this.speed / wheel.radius) * dt;
        continue;
      }
      const mass = wheel.load / GRAVITY;
      const stiffness = wheel.load / SAG;
      const sinking = clamp((wheel.lift - before) / dt, -FASTEST_BUMP, FASTEST_BUMP);
      const pressed =
        stiffness * (wheel.lift + SAG) +
        stiffness * STOP_STIFFNESS * Math.max(0, wheel.lift - TRAVEL) +
        2 * DAMPING * Math.sqrt(stiffness * mass) * sinking;
      const normal = clamp(pressed, 0, wheel.load * HARDEST);

      const arm = subtract(ground.point, body.center);
      const velocity = add(body.velocity, cross(body.angularVelocity, arm));
      const along = unit(subtract(heading, scale(ground.normal, dot(heading, ground.normal))));
      const across = cross(along, ground.normal);
      const [rolling, sliding] = [dot(velocity, along), dot(velocity, across)];
      wheel.roll += (rolling / wheel.radius) * dt;

      const grip = GRIP * friction * normal;
      /** Fuerza que frena un deslizamiento, y que también sujeta parado en una cuesta. */
      const hold = (strain: number, slip: number) =>
        -mass * ((SLIP_STIFFNESS * strain) / (dt * dt) + (SLIP_DAMPING * slip) / dt);
      const most = (grip * dt * dt) / Math.max(SLIP_STIFFNESS * mass, 1e-9);
      const fading = Math.exp((-Math.abs(rolling) * dt) / RELAXATION);
      wheel.side = clamp(wheel.side * fading + sliding * dt, -most, most);
      let lengthwise = wheel.drives ? clamp(push, -TRACTION * grip, TRACTION * grip) : 0;
      if (isBraking) {
        wheel.long = clamp(wheel.long * fading + rolling * dt, -most, most);
        lengthwise += hold(wheel.long, rolling);
      } else {
        wheel.long = 0;
        const slowing = Math.min(ROLLING * normal, (SLIP_DAMPING * mass * Math.abs(rolling)) / dt);
        lengthwise -= Math.sign(rolling) * slowing;
      }
      const sideways = hold(wheel.side, sliding);
      // El agarre se reparte: lo que se gasta en frenar no queda para girar.
      const share = Math.min(1, grip / Math.max(Math.hypot(lengthwise, sideways), 1e-9));
      const force = add(
        scale(ground.normal, normal),
        add(scale(along, lengthwise * share), scale(across, sideways * share)),
      );
      body.push(force, cross(arm, force));
    }
    this.steady(dt, up, friction);
    this.balance(rotate(frame.rotation, [0, 0, -1]), up);
    const { velocity } = body;
    const speed = Math.hypot(...velocity);
    const drag = -0.5 * air * this.airDrag * machDrag(speed / sound) * speed;
    body.push(scale(velocity, drag), [0, 0, 0]);
    this.standUp(up);
  }

  /** N con los que empuja cada rueda motriz. */
  private runMotors(dt: number, air: number, braking: boolean): number {
    const { driver, model, speed, motors } = this;
    const { radius } = model.wheels[0]!;
    const forward = driver?.forward ?? 0;
    let throttle = 0;
    if (!braking && forward !== 0) throttle = forward > 0 ? forward : REVERSE;
    const driven = model.wheels.filter(({ drives }) => drives).length;
    const demand = { throttle, braking, reverse: forward < 0, manned: driver !== null, air };
    let push = 0;
    for (const motor of motors) {
      const torque = motor.run(dt, demand, Math.abs(speed) / radius, radius);
      const gear = torque > 0 ? Math.sign(forward) : Math.sign(speed);
      push += (gear * torque) / radius / driven;
      this.used += motor.use.burning * dt;
      this.energy += motor.use.watts * dt;
    }
    return push > 0 && speed > 0 ? push * this.frontGrip : push;
  }

  /** De 0 a 1: con mucha potencia, el coche se alzaría sobre las ruedas de atrás hasta volcar. */
  private get frontGrip(): number {
    const lifts = this.wheels.filter(({ steers }) => steers).map(({ lift }) => lift);
    const mean = lifts.reduce((sum, lift) => sum + lift, 0) / Math.max(lifts.length, 1);
    return clamp((mean + SAG) / (SAG * FRONT_LOAD), 0, 1);
  }

  private turnWheels(dt: number): void {
    const most = MAX_STEER / (1 + (this.speed / STEER_HALF) ** 2);
    const wanted = -(this.driver?.turn ?? 0) * most;
    this.steering += clamp(wanted - this.steering, -STEER_RATE * dt, STEER_RATE * dt);
    for (const wheel of this.wheels) if (wheel.steers) wheel.steer = this.steering;
  }

  private findGround(
    { at, radius }: Wheel,
    frame: Transform,
    up: Vec3,
    heading: Vec3,
    physics: PhysicsWorld,
  ): { lift: number; point: Vec3; normal: Vec3 } | null {
    const top = add(toWorld(frame, at), scale(up, LOOK_ABOVE));
    let found: { lift: number; point: Vec3; normal: Vec3 } | null = null;
    for (const probe of PROBES) {
      const from = add(top, scale(heading, probe * radius));
      const below = radius * Math.sqrt(1 - probe * probe);
      const hit = physics.castRay(from, scale(up, -1), LOOK_ABOVE + below + SAG, {
        except: this.body.handle,
      });
      if (!hit) continue;
      const lift = LOOK_ABOVE + below - distance(from, hit.point);
      // Una pared, o algo en lo que ya está metido, no es suelo.
      if (dot(hit.normal, up) < 0.3 || (found && lift <= found.lift)) continue;
      found = { lift, point: hit.point, normal: hit.normal };
    }
    return found;
  }

  /** Control de estabilidad: a velocidad, corrige el giro que no pide el volante. */
  private steady(dt: number, up: Vec3, friction: number): void {
    const { body, driver, model, speed, steering, wheels } = this;
    const pace = Math.abs(speed);
    if (!driver || pace < 1 || wheels.filter(({ touching }) => touching).length < 3) {
      this.astray = 0;
      return;
    }
    const turning = dot(body.angularVelocity, up);
    // Con el volante suelto, quien conduce sigue recto; si algo lo ha girado de verdad, no.
    this.astray += turning * dt;
    if (driver.turn !== 0 || steering !== 0 || Math.abs(this.astray) > KNOCKED) this.astray = 0;
    const ends = model.wheels.map(({ at }) => at[2]);
    const base = Math.max(...ends) - Math.min(...ends);
    const most = (GRIP * friction * GRAVITY) / pace;
    const course = (speed * Math.tan(steering)) / base - HEADING_HOLD * this.astray;
    const wanted = clamp(course, -most, most);
    const excess = turning - wanted;
    const strength = STABILITY * Math.min(1, pace / STABLE_FROM) ** 2;
    const inertia = (body.mass * base ** 2) / 4;
    body.push([0, 0, 0], scale(up, -excess * strength * inertia));
  }

  /**
   * En un salto, el morro sigue la trayectoria. Sin esto, al dejar la rampa primero las ruedas de
   * delante, cabecearía hasta caer de morro. Con alas lo lleva quien conduce.
   */
  private balance(nose: Vec3, up: Vec3): void {
    const { body, driver, model, wheels } = this;
    const [vx, vy, vz] = body.velocity;
    if (!driver || this.winged || wheels.some(({ touching }) => touching)) return;
    if (Math.hypot(vx, vz) < STABLE_FROM / 2) return;
    // Marcha atrás, lo que sigue la trayectoria es la cola.
    const along = scale(unit([vx, vy * NOSE_FOLLOWS, vz]), this.speed < 0 ? -1 : 1);
    const level = unit(subtract([0, 1, 0], scale(along, along[1])));
    const ends = model.wheels.map(({ at }) => at[2]);
    const base = Math.max(...ends) - Math.min(...ends);
    const error = add(cross(up, level), cross(nose, along));
    const wanted = subtract(scale(error, AIR_STIFFNESS), scale(body.angularVelocity, AIR_DAMPING));
    body.push([0, 0, 0], scale(wanted, (body.mass * base ** 2) / 4));
  }

  /** Si vuelca, quien lo conduce lo pone otra vez de pie. */
  private standUp(up: Vec3): void {
    const { body, driver } = this;
    if (!driver || up[1] > 0.35 || Math.hypot(...body.velocity) > 1.5) return;
    if (Math.hypot(...body.angularVelocity) > 2) return;
    const across = cross(up, [0, 1, 0]);
    // Boca abajo da igual hacia qué lado: a lo largo, que es más estrecho.
    const axis =
      Math.hypot(...across) > 0.2 ? unit(across) : rotate(this.frame.rotation, [0, 0, 1]);
    body.push([0, 0, 0], scale(axis, body.mass * GRAVITY * 0.9));
  }
}

const unit = (v: Vec3): Vec3 => scale(v, 1 / Math.max(Math.hypot(...v), 1e-9));
