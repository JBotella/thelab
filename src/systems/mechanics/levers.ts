import { add, cross, dot, scale, subtract, type Quat, type Vec3 } from '@/core/math';
import type { PulledBody } from './RopeSolver';

/** Lo que hace falta de un cuerpo de la física para saber cómo responde a un tirón. */
export interface RigidBody extends PulledBody {
  readonly mass: number;
  /** Inercia en el mundo, alrededor del centro de masas: m11, m12, m13, m22, m23, m33. */
  readonly inertia: Matrix;
  /** Alrededor de un eje que pasa por un punto, en kg·m². */
  inertiaAround(axis: Vec3, point: Vec3): number;
}

type Matrix = readonly [number, number, number, number, number, number];

const times = ([m11, m12, m13, m22, m23, m33]: Matrix, [x, y, z]: Vec3): Vec3 => [
  m11 * x + m12 * y + m13 * z,
  m12 * x + m22 * y + m23 * z,
  m13 * x + m23 * y + m33 * z,
];

/** Inversa de una matriz simétrica, guardada como sus seis valores de arriba. */
function inverseOf([a, b, c, d, e, f]: Matrix): Matrix {
  const [A, B, C] = [d * f - e * e, c * e - b * f, b * e - c * d];
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return [0, 0, 0, 0, 0, 0];
  return [
    A / det,
    B / det,
    C / det,
    (a * f - c * c) / det,
    (b * c - a * e) / det,
    (a * d - b * b) / det,
  ];
}

/** Inercia alrededor de otro punto (teorema de Steiner). */
function shifted(inertia: Matrix, mass: number, [x, y, z]: Vec3): Matrix {
  const [m11, m12, m13, m22, m23, m33] = inertia;
  return [
    m11 + mass * (y * y + z * z),
    m12 - mass * x * y,
    m13 - mass * x * z,
    m22 + mass * (x * x + z * z),
    m23 - mass * y * z,
    m33 + mass * (x * x + y * y),
  ];
}

/**
 * Cuerpo que gira alrededor de un eje fijo, como un tambor en un motor o un brazo con una bisagra
 * al suelo. Para la cuerda, su centro es el del eje y no puede desplazarse.
 */
export function pivoted(body: RigidBody, pivot: Vec3, axis: Vec3): PulledBody {
  // Se pregunta cada vez: un depósito que se llena cuesta cada vez más de girar.
  const inverse = () => 1 / Math.max(body.inertiaAround(axis, pivot), 1e-12);
  const spinOf = (v: Vec3) => scale(axis, dot(v, axis));
  return {
    get rotation() {
      return body.rotation;
    },
    velocity: [0, 0, 0],
    get angularVelocity() {
      return spinOf(body.angularVelocity);
    },
    center: pivot,
    inverseMass: 0,
    applyInverseInertia: (v) => scale(spinOf(v), inverse()),
    addVelocity: (_, angular) => {
      body.addVelocity(cross(angular, subtract(body.center, pivot)), angular);
    },
  };
}

/** Cuerpo que gira en cualquier dirección alrededor de un punto fijo: una rótula al suelo. */
export function swiveled(body: RigidBody, pivot: Vec3): PulledBody {
  const around = () => inverseOf(shifted(body.inertia, body.mass, subtract(body.center, pivot)));
  return {
    get rotation() {
      return body.rotation;
    },
    velocity: [0, 0, 0],
    get angularVelocity() {
      return body.angularVelocity;
    },
    center: pivot,
    inverseMass: 0,
    applyInverseInertia: (v) => times(around(), v),
    addVelocity: (_, angular) => {
      body.addVelocity(cross(angular, subtract(body.center, pivot)), angular);
    },
  };
}

/** Cuerpo que solo se desplaza en una dirección, sin girar: un carro en su viga. */
export function slid(body: RigidBody, rail: Vec3): PulledBody {
  return {
    get rotation() {
      return body.rotation;
    },
    get velocity() {
      return scale(rail, dot(body.velocity, rail));
    },
    angularVelocity: [0, 0, 0],
    get center() {
      return body.center;
    },
    get inverseMass() {
      return body.inverseMass;
    },
    get pushed() {
      return body.pushed;
    },
    applyInverseInertia: () => [0, 0, 0],
    addVelocity: (linear) => body.addVelocity(scale(rail, dot(linear, rail)), [0, 0, 0]),
    rail,
  };
}

/** Dos cuerpos que se mueven como uno: un gancho y lo que tiene agarrado. */
export function joined(first: RigidBody, second: RigidBody): PulledBody {
  const massOf = () => first.mass + second.mass;
  const centerOf = () =>
    scale(add(scale(first.center, first.mass), scale(second.center, second.mass)), 1 / massOf());
  const pushed = () =>
    scale(
      add(
        scale(first.pushed ?? [0, 0, 0], first.mass),
        scale(second.pushed ?? [0, 0, 0], second.mass),
      ),
      1 / massOf(),
    );
  const inverse = () => {
    const center = centerOf();
    const [a, b] = [first, second].map((body) =>
      shifted(body.inertia, body.mass, subtract(body.center, center)),
    );
    return inverseOf(a!.map((value, i) => value + b![i]!) as unknown as Matrix);
  };
  return {
    get rotation(): Quat {
      return first.rotation;
    },
    get velocity() {
      const momentum = add(scale(first.velocity, first.mass), scale(second.velocity, second.mass));
      return scale(momentum, 1 / massOf());
    },
    get angularVelocity() {
      return first.angularVelocity;
    },
    get center() {
      return centerOf();
    },
    get inverseMass() {
      return 1 / massOf();
    },
    get pushed() {
      return pushed();
    },
    applyInverseInertia: (v) => times(inverse(), v),
    addVelocity: (linear, angular) => {
      const center = centerOf();
      for (const body of [first, second]) {
        body.addVelocity(add(linear, cross(angular, subtract(body.center, center))), angular);
      }
    },
  };
}
