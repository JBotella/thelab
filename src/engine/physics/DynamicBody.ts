import type RAPIER from '@dimforge/rapier3d-compat';
import {
  add,
  clamp,
  cross,
  dot,
  interpolate,
  invert,
  multiply,
  rotate,
  scale,
  subtract,
  type Quat,
  type Transform,
  type Vec3,
} from '@/core/math';

const toVec3 = ({ x, y, z }: RAPIER.Vector): Vec3 => [x, y, z];
const toVector = ([x, y, z]: Vec3): RAPIER.Vector => ({ x, y, z });

/**
 * rad/s que se le dejan a Rapier: recorta a un octavo de vuelta por paso, 47 rad/s, el giro con el
 * que empieza cada uno.
 */
export const MAX_SPIN = 40;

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

  /** Eje fijo en el que gira, en el mundo; null si no lo tiene. */
  private axis: Vec3 | null = null;
  /** rad/s alrededor del eje que Rapier no sabe que lleva. */
  private extra = 0;
  /** Los que llevaba durante el último paso. */
  private carried = 0;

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
  spinAround(axis: Vec3): void {
    this.axis = axis;
  }

  /** rad/s alrededor de un eje que Rapier no tiene en cuenta. */
  hiddenSpin(axis: Vec3): number {
    return this.axis ? this.extra * dot(this.axis, axis) : 0;
  }

  /** Lo mismo durante el último paso: lo que su pose no ha girado. */
  unseenSpin(axis: Vec3): number {
    return this.axis ? this.carried * dot(this.axis, axis) : 0;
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
    const unseen = this.unseenSpin(axis);
    const last = dot(toVec3(this.body.angvel()), axis);
    if (!this.moving) return last + unseen;
    const [x, y, z, w] = multiply(this.current.rotation, invert(this.previous.rotation));
    const angle = 2 * Math.atan2(dot([x, y, z], axis), w);
    // Un giro y el mismo más una vuelta son la misma pose: vale el más parecido a la velocidad.
    const turns = Math.round((last * dt - angle) / (2 * Math.PI));
    return (angle + turns * 2 * Math.PI) / dt + unseen;
  }

  /** Aún no se ha movido desde que se creó. */
  get untouched(): boolean {
    return this.previous === this.initial && this.current === this.initial;
  }

  /** Después de cada paso de física. */
  capture(dt: number): void {
    this.previous = this.current;
    if (this.axis && !this.frozen) {
      this.carried = this.extra;
      // El roce con el aire que Rapier aplica a lo que conoce.
      if (this.extra) this.extra /= 1 + dt * this.body.angularDamping();
      const spin = this.angularVelocity;
      if (this.extra || Math.abs(dot(spin, this.axis)) > MAX_SPIN) this.setSpin(spin);
    }
    if (!this.frozen && this.body.isEnabled() && !this.body.isSleeping())
      this.current = this.read();
  }

  poseAt(alpha: number): Transform {
    return this.moving ? interpolate(this.previous, this.current, alpha) : this.current;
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
    this.body.setLinvel(toVector(add(this.velocity, linear)), true);
    this.setSpin(add(this.angularVelocity, angular));
  }

  addSpin(amount: number, axis: Vec3, point: Vec3): void {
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

  /** Del punto al centro de masas. */
  private fromCenter(point: Vec3): Vec3 {
    return subtract(this.center, point);
  }

  private read(): Transform {
    const { x, y, z, w } = this.body.rotation();
    return { position: toVec3(this.body.translation()), rotation: [x, y, z, w] };
  }
}
