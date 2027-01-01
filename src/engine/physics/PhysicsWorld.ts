import RAPIER from '@dimforge/rapier3d-compat';
import { volumeOf } from '@/core/geometry';
import { outerRadius, rootRadius } from '@/core/gear';
import {
  add,
  compose,
  IDENTITY,
  multiply,
  rotate,
  scale,
  subtract,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { PlacedShape, Shape } from '@/core/shapes';
import { faceAt, triangleOf, type LensSize } from '@/core/lens';
import { convexParts, type Outline } from '@/core/outline';
import { tubeRings, type ShellRing } from '@/core/shell';
import type { MaterialDefinition } from '@/materials/catalog';
import { CharacterBody, type CharacterOptions } from './CharacterBody';
import { DynamicBody, MAX_SPIN } from './DynamicBody';

export type BodyHandle = number;

/** s: nada llega a moverse. */
const INSTANT = 1e-4;
/** Grupos de Rapier: el cristal está en uno propio, y los rayos los ven todos menos ese. */
const PANE = 0x8000ffff;
const SIGHT = 0xffff7fff;

/** Parte de un cuerpo, colocada en el mundo. Todas las de un cuerpo se mueven como una sola. */
export interface BodyPart {
  readonly transform: Transform;
  readonly shapes: readonly PlacedShape[];
  readonly physical: MaterialDefinition['physical'];
  /** Se devuelve al tocarla con un rayo. */
  readonly tag?: string;
}

interface JointBase {
  readonly a: BodyHandle;
  /** null: el escenario. */
  readonly b: BodyHandle | null;
  /** En el mundo, con los cuerpos en su posición inicial. */
  readonly anchor: Vec3;
}

export type JointDescription = JointBase &
  (
    | {
        readonly kind: 'hinge';
        readonly axis: Vec3;
        readonly motor?: JointMotor;
        /** Radianes que puede girar `a` desde donde empieza, hacia atrás y hacia delante. */
        readonly limits?: readonly [number, number];
      }
    /** `limits`: m que puede avanzar `a` a lo largo del eje, hacia atrás y hacia delante. */
    | { readonly kind: 'slider'; readonly axis: Vec3; readonly limits: readonly [number, number] }
    | { readonly kind: 'ball' }
    | {
        readonly kind: 'spring';
        readonly anchorB: Vec3;
        readonly length: number;
        readonly stiffness: number;
        readonly damping: number;
      }
  );

export interface JointMotor {
  /** rad/s de `a` respecto a `b`. */
  readonly speed: number;
  /** Par máximo, en N·m. */
  readonly torque: number;
}

/** Mando de una bisagra o una corredera cuyo impulso cambia sobre la marcha. */
/** m entre las comprobaciones de `reachAlong`. */
const REACH_STEP = 0.02;

export interface JointDrive {
  /** Empuja hacia `speed` (rad/s o m/s) con `gain` N·m o N por cada unidad que le falte. */
  push(speed: number, gain: number): void;
  /** Lleva la bisagra a `angle` radianes y la sostiene ahí, con `torque` N·m como mucho. */
  hold(angle: number, torque: number): void;
}

export interface RayHit {
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly tag: string | null;
  /** El cuerpo en el que da; null, el escenario. */
  readonly body: BodyHandle | null;
}

/** Dos piezas que se aprietan una contra otra. */
export interface Contact {
  /** La del cuerpo por el que se pregunta. */
  readonly tag: string;
  /** null: el escenario. */
  readonly other: string | null;
  /** La otra se mueve. */
  readonly movable: boolean;
  readonly point: Vec3;
  /** Unitaria, de este cuerpo hacia el otro. */
  readonly normal: Vec3;
  /** Con cuánta fuerza, en N·s durante el último paso. */
  readonly impulse: number;
}

let loading: Promise<void> | null = null;

const TUBE_SEGMENTS = 16;
/** Rapier no tiene resistencia a la rodadura: sin esto una bola no se pararía nunca. */
const ANGULAR_DAMPING = 0.15;

// Grupos de colisión: 16 bits de pertenencia y 16 de con qué choca.
const SOLID = 1;
const TEETH = 2;
const GEAR_CORE = 4;
const groups = (membership: number, filter: number) => ((membership << 16) | filter) >>> 0;

/** Cuánto insiste un motor en mantener su velocidad antes de agotar su par. */
const MOTOR_GAIN = 8;
/** N·m por cada rad/s que le falte a un motor que no va por cables. */
export const motorGain = ({ speed, torque }: JointMotor) =>
  (MOTOR_GAIN * torque) / Math.max(Math.abs(speed), 0.5);
/** Pasa del giro que admite Rapier: quien lo empuje debe cuidar de que no supere su par. */
export const isFastMotor = ({ speed }: JointMotor) => Math.abs(speed) > MAX_SPIN;
/** Para Rapier, un motor con ganancia cero no es uno apagado, sino un freno perfecto. */
const MIN_MOTOR_GAIN = 1e-7;
/** Cuánto se mete algo en otra cosa, y hacia dónde sacarlo. */
export interface Overlap {
  readonly tag: string | null;
  readonly depth: number;
  readonly out: Vec3;
}

/** m/s: 1,7 cm por paso, menos que lo más fino que se construye. */
const FAST = 1;
/** m/s a los que se levanta el tope de Rapier, y cuántas veces: hasta 40 km/s. */
const SWIFT = 60;
const UNIT = 100;
/** Pasos entre los que se mira si algo que se mueve se está durmiendo, y a qué velocidad no debe. */
const ROUSES = 10;
const DROWSY = 0.4;
/** Un servo llega a su ángulo en unas décimas de segundo, sin pasarse: amortiguación crítica. */
const SERVO_STIFFNESS = 400;
const SERVO_DAMPING = 40;

const toVector = ([x, y, z]: Vec3): RAPIER.Vector => ({ x, y, z });

function rotateVector(q: RAPIER.Rotation, v: RAPIER.Vector): RAPIER.Vector {
  const [ux, uy, uz, w] = [q.x, q.y, q.z, q.w];
  // t = 2 · (u × v); v' = v + w · t + u × t
  const tx = 2 * (uy * v.z - uz * v.y);
  const ty = 2 * (uz * v.x - ux * v.z);
  const tz = 2 * (ux * v.y - uy * v.x);
  return {
    x: v.x + w * tx + (uy * tz - uz * ty),
    y: v.y + w * ty + (uz * tx - ux * tz),
    z: v.z + w * tz + (ux * ty - uy * tx),
  };
}

function hull(points: readonly number[]): RAPIER.ColliderDesc {
  const description = RAPIER.ColliderDesc.convexHull(new Float32Array(points));
  if (!description) throw new Error('Forma degenerada: no se puede crear su collider');
  return description;
}

/** El hueco de una lente que se hunde en el centro no se nota al tocarla. */
function lensCollider(lens: LensSize): RAPIER.ColliderDesc {
  const points: number[] = [];
  for (const part of lens.curvature > 0 ? [0, 0.4, 0.75, 1] : [1]) {
    const radius = lens.radius * part;
    const y = faceAt(lens, radius);
    for (let i = 0; i < (part ? TUBE_SEGMENTS : 1); i++) {
      const angle = (i / TUBE_SEGMENTS) * Math.PI * 2;
      const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
      points.push(x, y, z, x, -y, z);
    }
  }
  return hull(points);
}

/**
 * Pasos de un gajo. Los de en medio redondean la cara de fuera sin añadir choques: con solo los de
 * los extremos, un aro es un polígono de lados anchos y se queda parado en una cuesta suave.
 */
const arcOf = (i: number): number[] => [0, 0.25, 0.5, 0.75, 1].map((part) => i + part);

/** Un hueco no es convexo: se forma con gajos que sí lo son, y así puede tener masa y moverse. */
function shellColliders(rings: readonly ShellRing[]): RAPIER.ColliderDesc[] {
  return rings.slice(1).flatMap((above, level) =>
    Array.from({ length: TUBE_SEGMENTS }, (_, i) => {
      const points: number[] = [];
      for (const step of arcOf(i)) {
        const angle = (step / TUBE_SEGMENTS) * Math.PI * 2;
        for (const { y, inner, outer } of [rings[level]!, above]) {
          for (const radius of [outer, inner]) {
            points.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
          }
        }
      }
      return hull(points);
    }),
  );
}

/**
 * Partes en las que el peso se reparte por igual: los tramos de una pared pesan lo que miden, y
 * una pieza dibujada se hace con trozos convexos.
 */
function evenParts(shape: Shape): readonly Shape[] {
  if (shape.kind === 'shell') {
    return shape.rings.slice(1).map((ring, i) => ({ ...shape, rings: [shape.rings[i]!, ring] }));
  }
  if (shape.kind === 'extrusion') {
    return convexParts(shape.outline, shape.holes).map((outline) => ({
      ...shape,
      outline,
      holes: [],
    }));
  }
  if (shape.kind === 'revolution') {
    return convexParts(shape.outline).map((outline) => ({ ...shape, outline }));
  }
  return [shape];
}

/** m: lo que está más cerca del eje, está en él. */
const ON_AXIS = 1e-6;

/** Un trozo convexo de contorno, torneado. Si es macizo, de una pieza; si no, en gajos. */
function turnedColliders(outline: Outline): RAPIER.ColliderDesc[] {
  const slice = (steps: readonly number[]) =>
    hull(
      steps.flatMap((step) => {
        const angle = (step / TUBE_SEGMENTS) * Math.PI * 2;
        return outline.flatMap(([r, y]) => [Math.cos(angle) * r, y, Math.sin(angle) * r]);
      }),
    );
  const heights = outline.map(([, y]) => y);
  const isSolid = [Math.min(...heights), Math.max(...heights)].every((end) =>
    outline.some(([r, y]) => r < ON_AXIS && Math.abs(y - end) < ON_AXIS),
  );
  const steps = Array.from({ length: TUBE_SEGMENTS }, (_, i) => i);
  return isSolid
    ? [slice(steps.flatMap((i) => arcOf(i).slice(1)))]
    : steps.map((i) => slice(arcOf(i)));
}

/** Tronco de cono que abajo mide `radius` y se estrecha como el engranaje. */
function bevelHull(shape: Extract<Shape, { kind: 'gear' }>, radius: number): RAPIER.ColliderDesc {
  const points: number[] = [];
  const top = shape.height / 2;
  for (let i = 0; i < TUBE_SEGMENTS; i++) {
    const angle = (i / TUBE_SEGMENTS) * Math.PI * 2;
    const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    points.push(x, -top, z, x * (shape.taper ?? 1), top, z * (shape.taper ?? 1));
  }
  return hull(points);
}

function collidersFor(shape: Shape): RAPIER.ColliderDesc[] {
  if (shape.kind !== 'gear') {
    return solidColliders(shape).map((c) => c.setCollisionGroups(groups(SOLID, 0xffff)));
  }
  // Ante todo lo demás es un disco hasta la punta de los dientes; ante otro engranaje, solo
  // hasta la raíz, para que puedan encajar. El giro lo transmite CouplingSolver.
  const disc = (radius: number) => RAPIER.ColliderDesc.cylinder(shape.height / 2, radius);
  // Los núcleos de dos cónicos chocan entre sí: los dientes se cruzan al engranar, el resto no.
  if (shape.bevel) {
    return [
      bevelHull(shape, outerRadius(shape)).setCollisionGroups(groups(TEETH, SOLID)),
      bevelHull(shape, rootRadius(shape)).setCollisionGroups(groups(GEAR_CORE, GEAR_CORE)),
    ];
  }
  return [
    disc(outerRadius(shape)).setCollisionGroups(groups(TEETH, SOLID)),
    disc(rootRadius(shape)).setCollisionGroups(groups(GEAR_CORE, GEAR_CORE)),
  ];
}

function solidColliders(shape: Exclude<Shape, { kind: 'gear' }>): RAPIER.ColliderDesc[] {
  switch (shape.kind) {
    case 'box':
      return [RAPIER.ColliderDesc.cuboid(shape.width / 2, shape.height / 2, shape.depth / 2)];
    case 'sphere':
      return [RAPIER.ColliderDesc.ball(shape.radius)];
    case 'cylinder':
      return [RAPIER.ColliderDesc.cylinder(shape.height / 2, shape.radius)];
    case 'cone':
      return [RAPIER.ColliderDesc.cone(shape.height / 2, shape.radius)];
    case 'tube':
      return shellColliders(tubeRings(shape));
    case 'shell':
      return shellColliders(shape.rings);
    case 'prism':
      return [
        hull(
          triangleOf(shape.side).flatMap(([x, z]) => [
            ...[x, shape.height / 2, z],
            ...[x, shape.height / -2, z],
          ]),
        ),
      ];
    case 'extrusion':
      return convexParts(shape.outline, shape.holes).map((part) =>
        hull(part.flatMap(([x, z]) => [...[x, shape.height / 2, z], ...[x, shape.height / -2, z]])),
      );
    case 'revolution':
      return convexParts(shape.outline).flatMap(turnedColliders);
    case 'lens':
      return [lensCollider(shape)];
    case 'wedge': {
      const [x, y, z] = [shape.width / 2, shape.height / 2, shape.depth / 2];
      return [hull([-x, -y, z, x, -y, z, x, -y, -z, -x, -y, -z, -x, y, -z, x, y, -z])];
    }
  }
}

/** Única puerta de entrada a Rapier: el resto del juego no conoce el motor de física. */
export class PhysicsWorld {
  private readonly characters = new Set<CharacterBody>();
  /** Hay cuerpos nuevos que todavía no salen en las consultas: lo harán en el siguiente paso. */
  stale = false;
  /** Se reutiliza: los cables preguntan miles de veces. */
  private readonly probe = new RAPIER.Ball(1);
  private readonly tags = new Map<RAPIER.ColliderHandle, string>();
  /** Lo mismo al revés; null si hay que rehacerlo. */
  private byTag: Map<string, RAPIER.ColliderHandle[]> | null = null;
  /** Cuerpo fijo al que se sujeta lo que está unido al escenario. */
  private ground: RAPIER.RigidBody | null = null;

  /** Rozamiento de cada colisionador según su material, antes de multiplicarlo por la regla. */
  private readonly friction = new Map<number, number>();
  private frictionScale = 1;

  private constructor(private readonly world: RAPIER.World) {}

  /** Multiplica el rozamiento de todo, lo que ya está y lo que se añada. */
  setFrictionScale(scale: number): void {
    if (scale === this.frictionScale) return;
    this.frictionScale = scale;
    for (const [handle, base] of this.friction) {
      this.world.getCollider(handle)?.setFriction(base * scale);
    }
  }

  static async create(gravity: Vec3): Promise<PhysicsWorld> {
    // Una sola vez: dos cargas a la vez dejan dos memorias, y lo de una se borra en la otra.
    loading ??= RAPIER.init();
    await loading;
    return new PhysicsWorld(new RAPIER.World({ x: gravity[0], y: gravity[1], z: gravity[2] }));
  }

  /** Cristal: frena lo que choca, pero la luz y las miradas lo atraviesan. */
  addPane(shapes: readonly PlacedShape[], physical: BodyPart['physical']): void {
    const body = this.addBody(RAPIER.RigidBodyDesc.fixed(), [
      { transform: { position: [0, 0, 0], rotation: IDENTITY }, shapes, physical },
    ]);
    for (let i = 0; i < body.numColliders(); i++) body.collider(i).setCollisionGroups(PANE);
  }

  addStaticBody(parts: readonly BodyPart[]): BodyHandle {
    return this.addBody(RAPIER.RigidBodyDesc.fixed(), parts).handle;
  }

  /** `alwaysAwake`: no entra en reposo aunque vaya muy despacio, como un motor lento. */
  addDynamicBody(parts: readonly BodyPart[], alwaysAwake = false): DynamicBody {
    const description = RAPIER.RigidBodyDesc.dynamic()
      .setAngularDamping(ANGULAR_DAMPING)
      .setCanSleep(!alwaysAwake)
      // Detecta choques entre pasos: sin esto, algo pequeño y rápido atraviesa una plancha.
      .setCcdEnabled(true);
    const { Fixed: fixed, Dynamic: dynamic } = RAPIER.RigidBodyType;
    const body = this.addBody(description, parts);
    const initial = { position: parts[0]!.transform.position, rotation: IDENTITY };
    return new DynamicBody(body, initial, { fixed, dynamic });
  }

  /**
   * Une dos cuerpos que aún están en su posición inicial. Desaparece con cualquiera de ellos.
   * Devuelve su mando si es una bisagra o una corredera.
   */
  addJoint(joint: JointDescription): JointDrive | null {
    const a = this.world.getRigidBody(joint.a);
    const b = joint.b === null ? this.getGround() : this.world.getRigidBody(joint.b);
    const local = (body: RAPIER.RigidBody, point: Vec3) => {
      const { x, y, z } = body.translation();
      return toVector(subtract(point, [x, y, z]));
    };
    const data = this.describeJoint(
      joint,
      local(b, joint.anchor),
      local(a, joint.anchor),
      (point) => local(b, point),
    );
    const created = this.world.createImpulseJoint(data, b, a, true);
    // Las piezas articuladas suelen tocarse o atravesarse donde se unen.
    created.setContactsEnabled(joint.kind === 'spring');
    if (joint.kind !== 'hinge' && joint.kind !== 'slider') return null;
    const driven = created as RAPIER.RevoluteImpulseJoint | RAPIER.PrismaticImpulseJoint;
    if (joint.kind === 'hinge' && joint.limits) driven.setLimits(...joint.limits);
    driven.configureMotorModel(RAPIER.MotorModel.ForceBased);
    if (joint.kind === 'hinge' && joint.motor) {
      driven.configureMotorVelocity(joint.motor.speed, motorGain(joint.motor));
      // Con tope de par, Rapier recorta también el giro con el que acaba cada paso.
      if (!isFastMotor(joint.motor)) driven.setMotorMaxForce(joint.motor.torque);
    }
    return {
      push: (speed, gain) => driven.configureMotorVelocity(speed, Math.max(gain, MIN_MOTOR_GAIN)),
      hold: (angle, torque) => {
        // Como un servo: la ganancia no depende de lo que pese lo que mueve.
        driven.configureMotorModel(RAPIER.MotorModel.AccelerationBased);
        driven.configureMotorPosition(angle, SERVO_STIFFNESS, SERVO_DAMPING);
        driven.setMotorMaxForce(torque);
      },
    };
  }

  /** Los cuerpos nacen sin girar, así que el eje es el mismo en el mundo y en los dos. */
  private describeJoint(
    joint: JointDescription,
    onB: RAPIER.Vector,
    onA: RAPIER.Vector,
    localToB: (point: Vec3) => RAPIER.Vector,
  ): RAPIER.JointData {
    switch (joint.kind) {
      case 'hinge':
        // Los topes se ponen al crearla: en la descripción, Rapier no los aplica a las bisagras.
        return RAPIER.JointData.revolute(onB, onA, toVector(joint.axis));
      case 'slider': {
        const data = RAPIER.JointData.prismatic(onB, onA, toVector(joint.axis));
        data.limitsEnabled = true;
        data.limits = [...joint.limits];
        return data;
      }
      case 'ball':
        return RAPIER.JointData.spherical(onB, onA);
      case 'spring': {
        const { length, stiffness, damping, anchorB } = joint;
        return RAPIER.JointData.spring(length, stiffness, damping, localToB(anchorB), onA);
      }
    }
  }

  /**
   * Une dos cuerpos tal como están ahora, como un gancho que agarra lo que toca.
   * Devuelve con qué soltarlos. Si alguno desaparece antes, la unión ya no está.
   */
  attach(a: BodyHandle, b: BodyHandle, point: Vec3): () => void {
    return this.fasten(a, b, point, false);
  }

  /** Lo mismo, pero giran alrededor del punto, como un hombro. */
  articulate(a: BodyHandle, b: BodyHandle, point: Vec3): () => void {
    return this.fasten(a, b, point, true);
  }

  /** Dejan de chocar entre sí, sin quedar unidos. */
  ignore(a: BodyHandle, b: BodyHandle): void {
    const [first, second] = [this.world.getRigidBody(a), this.world.getRigidBody(b)];
    const middle = { x: 0, y: 0, z: 0 };
    // Un muelle que no tira de nada: es lo que Rapier deja decir de una pareja de cuerpos.
    const data = RAPIER.JointData.spring(0, 0, 0, middle, middle);
    this.world.createImpulseJoint(data, first, second, false).setContactsEnabled(false);
  }

  private fasten(a: BodyHandle, b: BodyHandle, point: Vec3, turns: boolean): () => void {
    const [first, second] = [this.world.getRigidBody(a), this.world.getRigidBody(b)];
    // Al sistema de cada cuerpo, girando por la inversa de su rotación. La unión guarda cómo
    // están girados ahora el uno respecto al otro.
    const frameOf = (body: RAPIER.RigidBody) => {
      const { x, y, z, w } = body.rotation();
      return new RAPIER.Quaternion(-x, -y, -z, w);
    };
    const local = (body: RAPIER.RigidBody) => {
      const { x, y, z } = body.translation();
      return rotateVector(frameOf(body), toVector(subtract(point, [x, y, z])));
    };
    const joint = this.world.createImpulseJoint(
      turns
        ? RAPIER.JointData.spherical(local(first), local(second))
        : RAPIER.JointData.fixed(local(first), frameOf(first), local(second), frameOf(second)),
      first,
      second,
      true,
    );
    joint.setContactsEnabled(false);
    const { handle } = joint;
    return () => {
      const current = this.world.getImpulseJoint(handle);
      // Rapier busca por hueco: si la nuestra ya no está, devuelve la que lo ocupa ahora.
      if (current?.handle === handle) this.world.removeImpulseJoint(current, true);
    };
  }

  /** m/s² */
  get gravity(): Vec3 {
    const { x, y, z } = this.world.gravity;
    return [x, y, z];
  }

  private getGround(): RAPIER.RigidBody {
    this.ground ??= this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    return this.ground;
  }

  /** m/s² hacia abajo. */
  get weight(): number {
    return Math.max(0, -this.world.gravity.y);
  }

  /** Despierta a los cuerpos en reposo, que si no ignorarían el cambio. */
  setGravity([x, y, z]: Vec3): void {
    this.world.gravity = { x, y, z };
    this.world.forEachRigidBody((body) => body.wakeUp());
  }

  private addBody(description: RAPIER.RigidBodyDesc, parts: readonly BodyPart[]): RAPIER.RigidBody {
    const origin = parts[0]!.transform.position;
    const body = this.world.createRigidBody(description.setTranslation(...origin));
    this.fill(body, origin, parts);
    return body;
  }

  /** Cambia las formas de una de las piezas de un cuerpo. `transform`: respecto al cuerpo. */
  reshapePart(handle: BodyHandle, part: BodyPart): void {
    this.removePart(handle, part.tag!);
    const body = this.world.getRigidBody(handle);
    this.fill(body, [0, 0, 0], [part]);
    body.recomputeMassPropertiesFromColliders();
    body.wakeUp();
  }

  private fill(body: RAPIER.RigidBody, origin: Vec3, parts: readonly BodyPart[]): void {
    const rolls = body.isDynamic();
    for (const { transform, shapes, physical, tag } of parts) {
      const { density, friction, restitution } = physical;
      const offset = { ...transform, position: subtract(transform.position, origin) };
      for (const placed of shapes) {
        const { position, rotation } = compose(offset, placed);
        const colliders = evenParts(placed.shape).flatMap((part) => {
          const pieces = collidersFor(part);
          const mass = (density * volumeOf(part)) / pieces.length;
          return pieces.map((collider) => collider.setMass(mass));
        });
        for (const collider of colliders) {
          const { handle } = this.world.createCollider(
            collider
              .setTranslation(...position)
              .setRotation({ x: rotation[0], y: rotation[1], z: rotation[2], w: rotation[3] })
              .setFriction(friction * this.frictionScale)
              .setRestitution(restitution)
              .setSensor(rolls && placed.wheel === true),
            body,
          );
          this.stale = true;
          this.byTag = null;
          this.friction.set(handle, friction);
          if (tag !== undefined) this.tags.set(handle, tag);
        }
      }
    }
  }

  /** Una pieza deja de estar para todo lo demás, o vuelve. */
  setPresent(tag: string, present: boolean): void {
    this.stale = true;
    for (const [handle, own] of this.tags) {
      if (own === tag) this.world.getCollider(handle).setEnabled(present);
    }
  }

  /** Quita de un cuerpo una de sus piezas. Devuelve si le queda alguna. */
  removePart(handle: BodyHandle, tag: string): boolean {
    this.stale = true;
    this.byTag = null;
    const body = this.world.getRigidBody(handle);
    const colliders = Array.from({ length: body.numColliders() }, (_, i) => body.collider(i));
    const own = colliders.filter((collider) => this.tags.get(collider.handle) === tag);
    for (const collider of own) {
      this.tags.delete(collider.handle);
      this.friction.delete(collider.handle);
      this.world.removeCollider(collider, true);
    }
    return own.length < colliders.length;
  }

  removeBody(handle: BodyHandle): void {
    this.stale = true;
    this.byTag = null;
    const body = this.world.getRigidBody(handle);
    for (let i = 0; i < body.numColliders(); i++) {
      const { handle } = body.collider(i);
      this.tags.delete(handle);
      this.friction.delete(handle);
    }
    this.world.removeRigidBody(body);
  }

  createCharacter(options: CharacterOptions): CharacterBody {
    const character = new CharacterBody(this.world, options);
    this.characters.add(character);
    return character;
  }

  /**
   * Hay algo fijo a menos de `gap` m del punto: el escenario o una pieza anclada. Recorre los
   * colisionadores en vez de preguntar a la fase ancha, que no conoce los añadidos hasta el paso.
   */
  touchesFixed(point: Vec3, gap: number): boolean {
    const target = { x: point[0], y: point[1], z: point[2] };
    let found = false;
    this.world.colliders.forEach((collider) => {
      if (found || collider.isSensor() || !collider.parent()?.isFixed()) return;
      const projection = collider.projectPoint(target, true);
      if (!projection) return;
      const { x, y, z } = projection.point;
      found = projection.isInside || Math.hypot(x - point[0], y - point[1], z - point[2]) < gap;
    });
    return found;
  }

  /**
   * Metros que se puede avanzar desde `point` en `direction` sin dejar de tocar lo fijo que toca
   * ahora, como un carro que rueda por su viga hasta el final. 0 si no toca nada fijo.
   */
  reachAlong(point: Vec3, direction: Vec3, gap: number, max: number): number {
    const near = (collider: RAPIER.Collider, [x, y, z]: Vec3) => {
      const projection = collider.projectPoint({ x, y, z }, true);
      if (!projection) return false;
      const { x: px, y: py, z: pz } = projection.point;
      return projection.isInside || Math.hypot(px - x, py - y, pz - z) < gap;
    };
    const under: RAPIER.Collider[] = [];
    this.world.colliders.forEach((collider) => {
      if (collider.isSensor() || !collider.parent()?.isFixed()) return;
      if (near(collider, point)) under.push(collider);
    });
    if (under.length === 0) return 0;
    let reached = 0;
    for (let d = REACH_STEP; d <= max; d += REACH_STEP) {
      const ahead = add(point, scale(direction, d));
      if (!under.some((collider) => near(collider, ahead))) break;
      reached = d;
    }
    return reached;
  }

  /**
   * Primer cuerpo que corta el rayo. `direction` es unitario; `people`: también los personajes;
   * `except`: un cuerpo que no cuenta, ni tampoco las ruedas de los demás; `fixed`: solo lo que no
   * se mueve.
   */
  castRay(
    origin: Vec3,
    direction: Vec3,
    maxDistance: number,
    {
      ignored,
      people = false,
      except,
      fixed = false,
    }: {
      ignored?: ReadonlySet<string>;
      people?: boolean;
      except?: BodyHandle;
      fixed?: boolean;
    } = {},
  ): RayHit | null {
    const ray = new RAPIER.Ray(
      { x: origin[0], y: origin[1], z: origin[2] },
      { x: direction[0], y: direction[1], z: direction[2] },
    );
    const own = except === undefined ? undefined : this.world.getRigidBody(except);
    const flags =
      (people ? 0 : RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC) |
      (fixed ? RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC : 0) |
      (own ? RAPIER.QueryFilterFlags.EXCLUDE_SENSORS : 0);
    const cast = (predicate?: (collider: RAPIER.Collider) => boolean) =>
      this.world.castRayAndGetNormal(
        ray,
        maxDistance,
        true,
        flags,
        SIGHT,
        undefined,
        own,
        predicate,
      );
    const skips = ({ handle }: RAPIER.Collider) => ignored?.has(this.tags.get(handle) ?? '');
    // Preguntar por cada colisionador del camino cuesta mucho más que el rayo: casi nunca hace falta.
    const first = cast();
    const hit = first && skips(first.collider) ? cast((collider) => !skips(collider)) : first;
    if (!hit) return null;
    const { x, y, z } = hit.normal;
    return {
      point: add(origin, scale(direction, hit.timeOfImpact)),
      normal: [x, y, z],
      tag: this.tags.get(hit.collider.handle) ?? null,
      body: hit.collider.parent()?.handle ?? null,
    };
  }

  /** Las dos piezas se tocan, o les falta menos de `within` m, aunque estén fijas o soldadas. */
  areTouching(a: string, b: string, within: number): boolean {
    const [own, others] = [this.collidersOf(a), this.collidersOf(b)];
    return own.some((one) =>
      others.some((other) => (one.contactCollider(other, within)?.distance ?? Infinity) <= within),
    );
  }

  private collidersOf(tag: string): RAPIER.Collider[] {
    if (!this.byTag) {
      this.byTag = new Map();
      for (const [handle, own] of this.tags) {
        const known = this.byTag.get(own);
        if (known) known.push(handle);
        else this.byTag.set(own, [handle]);
      }
    }
    return (this.byTag.get(tag) ?? []).map((handle) => this.world.getCollider(handle));
  }

  /** Deja de chocar, pero los rayos lo siguen encontrando; con false, vuelve a ser sólido. */
  setGhost(handle: BodyHandle, ghost: boolean): void {
    const body = this.world.getRigidBody(handle);
    for (let i = 0; i < body.numColliders(); i++) {
      body.collider(i).setCollisionGroups(ghost ? groups(SOLID, 0) : groups(SOLID, 0xffff));
    }
  }

  /** Contra qué aprietan las piezas de un cuerpo. El jugador no cuenta. */
  contactsOf(handle: BodyHandle): Contact[] {
    const body = this.world.getRigidBody(handle);
    const contacts: Contact[] = [];
    for (let i = 0; i < body.numColliders(); i++) {
      const collider = body.collider(i);
      const tag = this.tags.get(collider.handle);
      if (tag === undefined) continue;
      this.world.contactPairsWith(collider, (against) => {
        const owner = against.parent();
        if (owner?.isKinematic()) return;
        this.world.contactPair(collider, against, (manifold, flipped) => {
          let impulse = 0;
          for (let k = 0; k < manifold.numContacts(); k++) impulse += manifold.contactImpulse(k);
          const point = manifold.numSolverContacts() > 0 && manifold.solverContactPoint(0);
          if (!point || impulse <= 0) return;
          const { x, y, z } = manifold.normal();
          const side = flipped ? -1 : 1;
          contacts.push({
            tag,
            other: this.tags.get(against.handle) ?? null,
            movable: owner?.isDynamic() ?? false,
            point: [point.x, point.y, point.z],
            normal: [x * side, y * side, z * side],
            impulse,
          });
        });
      });
    }
    return contacts;
  }

  /** Punto de una pieza más cercano a otro; null si ese otro está dentro. */
  nearestOn(tag: string, point: Vec3): Vec3 | null {
    let best: Vec3 | null = null;
    let least = Infinity;
    for (const collider of this.collidersOf(tag)) {
      const found = collider.projectPoint(toVector(point), true);
      if (!found || found.isInside) return null;
      const at: Vec3 = [found.point.x, found.point.y, found.point.z];
      const away = Math.hypot(...subtract(at, point));
      if (away < least) [best, least] = [at, away];
    }
    return best;
  }

  /** N·s que ha recibido una pieza en el último paso, hacia abajo, de lo que se apoya en ella. */
  pressOn(tag: string): number {
    let down = 0;
    for (const collider of this.collidersOf(tag)) {
      const own = collider.parent();
      this.world.contactPairsWith(collider, (against) => {
        const owner = against.parent();
        // Ni el suelo que la sostiene ni las demás formas de su propio cuerpo.
        if (!owner?.isDynamic() || owner.handle === own?.handle) return;
        this.world.contactPair(collider, against, (manifold, flipped) => {
          const up = Math.max(0, manifold.normal().y * (flipped ? -1 : 1));
          for (let k = 0; k < manifold.numContacts(); k++) down += manifold.contactImpulse(k) * up;
        });
      });
    }
    return down;
  }

  /**
   * Lo que más se mete en algo ya colocado de unas formas, en el mundo: cuánto y en qué (su etiqueta;
   * null, el escenario). Solo cuenta lo que chocaría al simular: los dientes de dos engranajes se
   * cruzan. Tocar no es meterse. null si no pasa de `tolerance`.
   */
  deepestOverlap(
    shapes: readonly PlacedShape[],
    ignored: ReadonlySet<string>,
    tolerance: number,
  ): Overlap | null {
    let deepest: Overlap | null = null;
    for (const placed of shapes) {
      for (const part of evenParts(placed.shape)) {
        for (const description of collidersFor(part)) {
          const { shape, translation: t, rotation: r } = description;
          const offset = rotate(placed.rotation, [t.x, t.y, t.z]);
          const position = toVector(add(placed.position, offset));
          const [x, y, z, w] = multiply(placed.rotation, [r.x, r.y, r.z, r.w]);
          const turn = { x, y, z, w };
          this.world.intersectionsWithShape(
            position,
            turn,
            shape,
            (collider) => {
              const tag = this.tags.get(collider.handle) ?? null;
              if (tag !== null && ignored.has(tag)) return true;
              const contact = collider.contactShape(shape, position, turn, 0);
              const depth = contact ? -contact.distance : 0;
              if (contact && depth > tolerance && depth > (deepest?.depth ?? 0)) {
                const { x, y, z } = contact.normal1;
                deepest = { tag, depth, out: [x, y, z] };
              }
              return true;
            },
            RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
            description.collisionGroups,
          );
        }
      }
    }
    return deepest;
  }

  /**
   * Superficies sólidas a menos de `reach` de un punto, o que lo tienen dentro: por dónde pasan y
   * hacia dónde miran. No cuentan los personajes ni la persiana.
   */
  surfacesNear(point: Vec3, reach: number): { point: Vec3; normal: Vec3 }[] {
    const at = toVector(point);
    const found: { point: Vec3; normal: Vec3 }[] = [];
    this.probe.radius = reach;
    this.world.intersectionsWithShape(
      at,
      { x: 0, y: 0, z: 0, w: 1 },
      this.probe,
      (collider) => {
        const projection = collider.projectPoint(at, false);
        if (!projection) return true;
        const { x, y, z } = projection.point;
        const out = scale(subtract(point, [x, y, z]), projection.isInside ? -1 : 1);
        const gap = Math.hypot(...out);
        found.push({ point: [x, y, z], normal: gap > 1e-7 ? scale(out, 1 / gap) : [0, 1, 0] });
        return true;
      },
      RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    );
    return found;
  }

  /** Hay algo, sea lo que sea, dentro de una caja. */
  isOccupied(center: Vec3, size: Vec3, except: BodyHandle | null): boolean {
    const overlap = this.world.intersectionWithShape(
      toVector(center),
      { x: 0, y: 0, z: 0, w: 1 },
      new RAPIER.Cuboid(size[0] / 2, size[1] / 2, size[2] / 2),
      undefined,
      undefined,
      undefined,
      except === null ? undefined : this.world.getRigidBody(except),
    );
    return overlap !== null;
  }

  private lifted = false;
  private tolerances: readonly [number, number] | null = null;
  private sinceLifted = 0;

  step(dt: number): void {
    this.world.timestep = dt;
    const speed = this.fastest();
    this.world.integrationParameters.maxCcdSubsteps = speed > FAST ? 1 : 0;
    this.liftSpeedLimit(speed > SWIFT);
    this.world.step();
    this.stale = false;
  }

  /** Pone al día las consultas sin que pase el tiempo. */
  refresh(): void {
    // Con cero, Rapier se cae si después se quitan cuerpos antes de dar un paso de verdad.
    this.world.timestep = INSTANT;
    this.world.step();
    this.stale = false;
  }

  /**
   * Buscar choques entre un paso y el siguiente cuesta más de 10 ms si hay una rueda atravesada por
   * su eje, aunque nada corra. Solo hace falta cuando algo avanza bastante en un paso.
   */
  private fastest(): number {
    let most = 0;
    this.world.bodies.forEach((body) => {
      if (!body.isDynamic() || body.isSleeping()) return;
      const { x, y, z } = body.linvel();
      most = Math.max(most, Math.hypot(x, y, z));
    });
    return most;
  }

  /**
   * Rapier recorta toda velocidad a 400 m/s por su unidad de longitud. Mientras algo corre mucho se
   * agranda esa unidad, y se encogen igual las tolerancias que dependen de ella: así los contactos
   * siguen como estaban.
   */
  private liftSpeedLimit(lifted: boolean): void {
    const unit = lifted ? UNIT : 1;
    const { integrationParameters: rules } = this.world;
    if (lifted !== this.lifted) {
      this.lifted = lifted;
      this.tolerances ??= [rules.normalizedAllowedLinearError, rules.normalizedPredictionDistance];
      rules.lengthUnit = unit;
      rules.normalizedAllowedLinearError = this.tolerances[0] / unit;
      rules.normalizedPredictionDistance = this.tolerances[1] / unit;
      this.sinceLifted = 0;
    }
    // También crece la velocidad por debajo de la que se duerme lo que aún se mueve: se le despierta.
    if (!lifted || this.sinceLifted++ % ROUSES !== 0) return;
    this.world.bodies.forEach((body) => {
      if (!body.isDynamic() || body.isSleeping()) return;
      const [{ x, y, z }, spin] = [body.linvel(), body.angvel()];
      const isMoving = Math.hypot(x, y, z) > DROWSY || Math.hypot(spin.x, spin.y, spin.z) > DROWSY;
      if (isMoving) body.wakeUp();
    });
  }

  /** Rapier vive en memoria WASM: el recolector de basura no la libera por nosotros. */
  dispose(): void {
    for (const character of this.characters) character.dispose();
    this.characters.clear();
    this.world.free();
  }
}
