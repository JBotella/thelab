import type RAPIER from '@dimforge/rapier3d-compat';
import {
  add,
  clamp,
  cross,
  dot,
  interpolate,
  invert,
  multiply,
  quatAround,
  rotate,
  scale,
  subtract,
  type Quat,
  type Transform,
  ZERO,
  type Vec3,
} from '@/core/math';

const toVec3 = ({ x, y, z }: RAPIER.Vector): Vec3 => [x, y, z];
const toVector = ([x, y, z]: Vec3): RAPIER.Vector => ({ x, y, z });

/**
 * rad/s que se le dejan a Rapier: recorta a un octavo de vuelta por paso, 47 rad/s, el giro con el
 * que empieza cada uno.
 */
export const MAX_SPIN = 40;

/** kg de más de una plataforma que se mueve sola. */
const LEADER = 200_000;

/** Radianes que no se ven. */
const NEGLIGIBLE = 1e-7;

/** Carga que no es una pieza. */
export interface Ballast {
  readonly mass: number;
  readonly center: Vec3;
  /** Alrededor de los ejes X, Y y Z que pasan por su centro. */
  readonly inertia: Vec3;
}

/** Cuerpo que se mueve por la física. Guarda las dos últimas poses para interpolar el render. */
export class DynamicBody {
  private previous: Transform;
  private current: Transform;
  /** Velocidades guardadas mientras está congelado. */
  private frozen: { linear: RAPIER.Vector; angular: RAPIER.Vector } | null = null;

  /** N que se le están aplicando con `push`. */
  private force: Vec3 = [0, 0, 0];
  private pushing = false;

  /** Eje fijo en el que gira, y un punto suyo, en el mundo; null si no lo tiene. */
  private axis: Vec3 | null = null;
  private pivot: Vec3 = ZERO;
  /** Giro de más con el que se dibuja, al empezar y al acabar el último paso. */
  private trimmed: readonly [Vec3, Vec3] = [ZERO, ZERO];
  /** En el sistema del cuerpo. */
  private trimPoint: Vec3 = ZERO;
  /** Radianes que ha girado en ese eje en el último paso, con sus vueltas. */
  private swept = 0;
  /** rad/s alrededor del eje que Rapier no sabe que lleva. */
  private extra = 0;

  constructor(
    private readonly body: RAPIER.RigidBody,
    private readonly initial: Transform,
    /** Tipos de cuerpo de Rapier, que este módulo no importa en ejecución. */
    private readonly types: { fixed: RAPIER.RigidBodyType; dynamic: RAPIER.RigidBodyType },
  ) {
    // No se lee de Rapier: con precisión simple no sería exactamente la del documento.
    this.previous = this.current = initial;
  }

  get handle(): number {
    return this.body.handle;
  }

  /** Pesa tanto que nada la mueve, y ni cae ni gira: solo va a donde se le diga con `glide`. */
  leads(): void {
    this.body.setGravityScale(0, false);
    // No con su prioridad en los choques: Rapier la trataría como quieta y no arrastraría nada.
    this.body.setAdditionalMass(LEADER, false);
    this.body.lockRotations(true, false);
  }

  /** Solo se mueve a lo largo de Z, y no gira. */
  private isOnRails = false;

  /** Desde ahora solo se mueve a lo largo de Z: ni cae, ni se aparta, ni gira. */
  slideAlongZ(): void {
    this.body.setEnabledTranslations(false, false, true, true);
    this.body.lockRotations(true, true);
    this.isOnRails = true;
  }

  /** m/s a los que va durante el próximo paso, pase lo que pase. */
  glide(velocity: Vec3): void {
    if (!this.frozen) this.body.setLinvel(toVector(velocity), true);
  }

  get isFrozen(): boolean {
    return this.frozen !== null;
  }

  /** kg */
  get mass(): number {
    return this.body.mass();
  }

  /** m/s */
  get velocity(): Vec3 {
    return toVec3(this.frozen?.linear ?? this.body.linvel());
  }

  /** rad/s */
  get angularVelocity(): Vec3 {
    const known = toVec3(this.frozen?.angular ?? this.body.angvel());
    return this.axis && this.extra ? add(known, scale(this.axis, this.extra)) : known;
  }

  /**
   * Gira en un eje fijo: ahí puede pasar del tope de Rapier. Lo que sobra se lleva aparte, y como
   * las fuerzas dependen de diferencias de velocidad, el resultado es el mismo.
   */
  spinAround(axis: Vec3, pivot: Vec3): void {
    this.axis = axis;
    this.pivot = pivot;
  }

  /** rad/s alrededor de un eje que Rapier no tiene en cuenta. */
  hiddenSpin(axis: Vec3): number {
    return this.axis ? this.extra * dot(this.axis, axis) : 0;
  }

  /**
   * Desde ahora se dibuja con este giro de más (eje por radianes) alrededor de un punto del mundo.
   * No cambia dónde está: solo encaja a la vista los dientes de una transmisión.
   */
  trim(turn: Vec3, point: Vec3): void {
    const { position, rotation } = this.current;
    this.trimmed = [this.trimmed[1], turn];
    this.trimPoint = rotate(invert(rotation), subtract(point, position));
  }

  /** Lo gira sin cambiar su velocidad: lo que Rapier no ha girado. */
  private turn(angle: number, axis: Vec3, point: Vec3): void {
    if (this.frozen || angle === 0) return;
    const by = quatAround(axis, angle);
    const { position, rotation } = this.current;
    const turned = multiply(by, rotation);
    // Sin esto, el error de cada giro se iría sumando.
    const length = Math.hypot(...turned);
    const [x, y, z, w] = turned.map((n) => n / length) as unknown as Quat;
    const moved = add(point, rotate(by, subtract(position, point)));
    this.body.setTranslation(toVector(moved), true);
    this.body.setRotation({ x, y, z, w }, true);
    this.current = { position: moved, rotation: [x, y, z, w] };
    if (this.axis) this.swept += angle * dot(axis, this.axis);
  }

  private setSpin(spin: Vec3): void {
    let known = spin;
    if (this.axis) {
      const along = dot(spin, this.axis);
      this.extra = along - clamp(along, -MAX_SPIN, MAX_SPIN);
      known = add(spin, scale(this.axis, -this.extra));
    }
    this.body.setAngvel(toVector(known), true);
  }

  get center(): Vec3 {
    return toVec3(this.body.worldCom());
  }

  get rotation(): Quat {
    return this.current.rotation;
  }

  /** Altura del centro, en metros. */
  get height(): number {
    return this.current.position[1];
  }

  /** Cambió de sitio en el último paso. */
  get moving(): boolean {
    return this.previous !== this.current;
  }

  /** Lo que ha avanzado en el último paso. Más fiel que la velocidad, que incluye correcciones. */
  get advance(): Vec3 {
    return subtract(this.current.position, this.previous.position);
  }

  /**
   * rad/s de media en el último paso alrededor de un eje. No es la velocidad del final: lo que frena
   * de golpe al empezar un paso, como una cuerda, ya puede haberse recuperado cuando acaba.
   */
  meanSpin(axis: Vec3, dt: number): number {
    if (!this.moving) return dot(this.angularVelocity, axis);
    const along = this.axis ? dot(this.axis, axis) : 0;
    if (Math.abs(along) > 0.999) return (this.swept * along) / dt;
    return this.angleSince(axis, dt) / dt;
  }

  /** Radianes entre las dos últimas poses, según Rapier. */
  private angleSince(axis: Vec3, dt: number): number {
    const last = dot(toVec3(this.body.angvel()), axis);
    const [x, y, z, w] = multiply(this.current.rotation, invert(this.previous.rotation));
    const angle = 2 * Math.atan2(dot([x, y, z], axis), w);
    // Un giro y el mismo más una vuelta son la misma pose: vale el más parecido a la velocidad.
    return angle + Math.round((last * dt - angle) / (2 * Math.PI)) * 2 * Math.PI;
  }

  /** Aún no se ha movido desde que se creó. */
  get untouched(): boolean {
    return this.previous === this.initial && this.current === this.initial;
  }

  /** Después de cada paso de física. */
  capture(dt: number): void {
    this.previous = this.current;
    this.swept = 0;
    if (!this.frozen && this.body.isEnabled() && !this.body.isSleeping()) {
      this.current = this.read();
    }
    if (this.axis && !this.frozen) {
      if (this.moving) this.swept = this.angleSince(this.axis, dt);
      this.turn(this.extra * dt, this.axis, this.pivot);
      // El roce con el aire que Rapier aplica a lo que conoce.
      if (this.extra) this.extra /= 1 + dt * this.body.angularDamping();
      const spin = this.angularVelocity;
      if (this.extra || Math.abs(dot(spin, this.axis)) > MAX_SPIN) this.setSpin(spin);
    }
  }

  poseAt(alpha: number): Transform {
    const pose = this.simulatedAt(alpha);
    const [before, now] = this.trimmed;
    const turn = add(scale(before, 1 - alpha), scale(now, alpha));
    const angle = Math.hypot(...turn);
    if (angle < NEGLIGIBLE) return pose;
    const by = quatAround(scale(turn, 1 / angle), angle);
    const arm = rotate(pose.rotation, this.trimPoint);
    const rotation = multiply(by, pose.rotation);
    const position = add(pose.position, subtract(arm, rotate(by, arm)));
    return { position, rotation };
  }

  private simulatedAt(alpha: number): Transform {
    if (!this.moving) return this.current;
    if (!this.axis || this.swept === 0) return interpolate(this.previous, this.current, alpha);
    // Entre dos poses, una rueda rápida puede haber dado más de media vuelta: se deshace la que ha dado.
    const back = quatAround(this.axis, (alpha - 1) * this.swept);
    const { position, rotation } = this.current;
    return {
      position: add(this.pivot, rotate(back, subtract(position, this.pivot))),
      rotation: multiply(back, rotation),
    };
  }

  track(initialPoint: Vec3): Vec3 {
    const { position, rotation } = this.current;
    return add(position, rotate(rotation, subtract(initialPoint, this.initial.position)));
  }

  inertiaAround(axis: Vec3, point: Vec3): number {
    const { m11, m12, m13, m22, m23, m33 } = this.body.effectiveAngularInertia();
    const [x, y, z] = axis;
    const own =
      m11 * x * x + m22 * y * y + m33 * z * z + 2 * (m12 * x * y + m13 * x * z + m23 * y * z);
    // Teorema de Steiner: el eje puede no pasar por el centro de masas.
    const arm = cross(axis, this.fromCenter(point));
    return own + this.mass * dot(arm, arm);
  }

  /** En el mundo, alrededor del centro de masas. */
  get inertia(): readonly [number, number, number, number, number, number] {
    const { m11, m12, m13, m22, m23, m33 } = this.body.effectiveAngularInertia();
    return [m11, m12, m13, m22, m23, m33];
  }

  /** 0 si está congelado. */
  get inverseMass(): number {
    return this.frozen ? 0 : this.body.invMass();
  }

  applyInverseInertia([x, y, z]: Vec3): Vec3 {
    if (this.frozen) return [0, 0, 0];
    const { m11, m12, m13, m22, m23, m33 } = this.body.effectiveWorldInvInertia();
    return [m11 * x + m12 * y + m13 * z, m12 * x + m22 * y + m23 * z, m13 * x + m23 * y + m33 * z];
  }

  /**
   * Peso que se añade al de sus piezas, como el líquido de un depósito. `center` e `inertia`,
   * alrededor de él, en el sistema del cuerpo.
   */
  setBallast({ mass, center, inertia }: Ballast): void {
    const frame = { x: 0, y: 0, z: 0, w: 1 };
    this.body.setAdditionalMassProperties(mass, toVector(center), toVector(inertia), frame, true);
    this.body.recomputeMassPropertiesFromColliders();
  }

  /** m/s² que le dan ahora las fuerzas de `push`, además de la gravedad. */
  get pushed(): Vec3 {
    return scale(this.force, this.inverseMass);
  }

  /**
   * Fuerza y par durante el próximo paso, además de los que ya tuviera. A diferencia de un cambio
   * de velocidad, actúan a la vez que la gravedad: lo que flota no da un tirón en cada paso.
   */
  push(force: Vec3, torque: Vec3): void {
    if (this.frozen) return;
    this.pushing = true;
    this.force = add(this.force, force);
    this.body.addForce(toVector(force), true);
    this.body.addTorque(toVector(torque), true);
  }

  stopPushing(): void {
    if (!this.pushing) return;
    this.pushing = false;
    this.force = [0, 0, 0];
    this.body.resetForces(false);
    this.body.resetTorques(false);
  }

  addVelocity(linear: Vec3, angular: Vec3): void {
    if (this.frozen) return;
    // Rapier solo frena lo que le llega de un choque: una velocidad puesta a mano se la saltaría.
    if (this.isOnRails) {
      this.body.setLinvel(toVector([0, 0, this.velocity[2] + linear[2]]), true);
      return;
    }
    this.body.setLinvel(toVector(add(this.velocity, linear)), true);
    this.setSpin(add(this.angularVelocity, angular));
  }

  addSpin(amount: number, axis: Vec3, point: Vec3): void {
    if (this.isOnRails) return;
    const spin = scale(axis, amount);
    this.setSpin(add(this.angularVelocity, spin));
    const push = cross(spin, this.fromCenter(point));
    this.body.setLinvel(toVector(add(this.velocity, push)), true);
  }

  /** Lo detiene en el sitio, como parte del escenario, sin perder su velocidad. */
  freeze(): void {
    if (this.frozen) return;
    this.frozen = { linear: this.body.linvel(), angular: this.body.angvel() };
    this.body.setBodyType(this.types.fixed, false);
    this.previous = this.current;
  }

  unfreeze(): void {
    if (!this.frozen) return;
    const { linear, angular } = this.frozen;
    this.frozen = null;
    this.body.setBodyType(this.types.dynamic, true);
    this.body.setLinvel(linear, true);
    this.body.setAngvel(angular, true);
  }

  /** Deja de simularlo, por ejemplo si ha caído fuera del laboratorio. */
  disable(): void {
    this.body.setEnabled(false);
  }

  /** Lo deja quieto en otro sitio, y desde ahí vuelve a simularse. */
  place({ position, rotation }: Transform): void {
    const [x, y, z, w] = rotation;
    this.body.setEnabled(true);
    this.body.setTranslation(toVector(position), true);
    this.body.setRotation({ x, y, z, w }, true);
    this.body.setLinvel(toVector(ZERO), true);
    this.body.setAngvel(toVector(ZERO), true);
    this.previous = this.current = { position, rotation };
  }

  /** Del punto al centro de masas. */
  private fromCenter(point: Vec3): Vec3 {
    return subtract(this.center, point);
  }

  private read(): Transform {
    const { x, y, z, w } = this.body.rotation();
    return { position: toVec3(this.body.translation()), rotation: [x, y, z, w] };
  }
}
