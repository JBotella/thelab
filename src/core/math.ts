/**
 * Convenciones del proyecto: metros, kilogramos, segundos y radianes.
 * Sistema diestro con Y hacia arriba; "delante" es -Z.
 */
export type Vec3 = readonly [x: number, y: number, z: number];
export type Quat = readonly [x: number, y: number, z: number, w: number];

export interface Transform {
  readonly position: Vec3;
  readonly rotation: Quat;
}

export const ZERO: Vec3 = [0, 0, 0];
export const IDENTITY: Quat = [0, 0, 0, 1];

/** Euler XYZ intrínseco (el mismo orden que usa Three.js por defecto) a cuaternión. */
export function quatFromEuler(x: number, y: number, z: number): Quat {
  const c1 = Math.cos(x / 2);
  const c2 = Math.cos(y / 2);
  const c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2);
  const s2 = Math.sin(y / 2);
  const s3 = Math.sin(z / 2);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Factor de suavizado exponencial independiente del framerate. */
export const dampFactor = (lambda: number, dt: number) => 1 - Math.exp(-lambda * dt);

export const IDENTITY_TRANSFORM: Transform = { position: ZERO, rotation: IDENTITY };

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Rotación inversa (para cuaterniones unitarios). */
export const invert = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];

export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Aplica primero `b` y después `a`. */
export function multiply(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

export function rotate(q: Quat, v: Vec3): Vec3 {
  const [x, y, z] = multiply(multiply(q, [v[0], v[1], v[2], 0]), invert(q));
  return [x, y, z];
}

/** Giro de un ángulo alrededor de un eje unitario. */
export function quatAround(axis: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
}

/** Giro más corto que lleva una dirección unitaria a otra. */
export function rotationBetween(from: Vec3, to: Vec3): Quat {
  const w = 1 + dot(from, to);
  if (w < 1e-6) {
    // Opuestas: media vuelta alrededor de cualquier perpendicular.
    const side = cross(from, Math.abs(from[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
    const [x, y, z] = scale(side, 1 / Math.hypot(...side));
    return [x, y, z, 0];
  }
  const [x, y, z] = cross(from, to);
  const length = Math.hypot(x, y, z, w);
  return [x / length, y / length, z / length, w / length];
}

/** Encadena transformaciones: `child` está expresada en el sistema de `parent`. */
export const compose = (parent: Transform, child: Transform): Transform => ({
  position: add(parent.position, rotate(parent.rotation, child.position)),
  rotation: multiply(parent.rotation, child.rotation),
});

/** La que deshace otra. */
export const inverse = ({ position, rotation }: Transform): Transform => {
  const back = invert(rotation);
  return { position: rotate(back, scale(position, -1)), rotation: back };
};

/** Coordenadas en el sistema de una pieza de un punto del mundo. */
export const toLocal = ({ position, rotation }: Transform, point: Vec3): Vec3 =>
  rotate(invert(rotation), subtract(point, position));

/**
 * Ángulos para mostrar al jugador, como [x, y, z]. Se componen en orden Y, X, Z: así girar una
 * pieza apoyada solo cambia Y, de -180° a 180°, sin alterar los otros dos.
 */
export function quatFromAngles([x, y, z]: Vec3): Quat {
  return multiply(quatFromEuler(0, y, 0), quatFromEuler(x, 0, z));
}

/** Inversa de `quatFromAngles`. */
export function anglesFromQuat([x, y, z, w]: Quat): Vec3 {
  const sinX = clamp(2 * (w * x - y * z), -1, 1);
  // Con X a ±90° los otros dos ejes coinciden: todo el giro se atribuye a Y.
  if (Math.abs(sinX) > 0.999999) {
    return [Math.asin(sinX), Math.atan2(2 * (w * y - x * z), 1 - 2 * (y * y + z * z)), 0];
  }
  return [
    Math.asin(sinX),
    Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)),
    Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z)),
  ];
}

/** Redondea al múltiplo de `step` más cercano contando desde `origin`. */
export const snap = (value: number, step: number, origin = 0) =>
  Math.round((value - origin) / step) * step + origin;

export const degToRad = (degrees: number) => (degrees * Math.PI) / 180;
export const radToDeg = (radians: number) => (radians * 180) / Math.PI;

/** Pose intermedia. Entre dos pasos de simulación el giro es mínimo y basta interpolar y normalizar. */
export function interpolate(a: Transform, b: Transform, t: number): Transform {
  const [ax, ay, az, aw] = a.rotation;
  const [bx, by, bz, bw] = b.rotation;
  // q y -q son el mismo giro: se elige el camino corto.
  const sign = ax * bx + ay * by + az * bz + aw * bw < 0 ? -1 : 1;
  const x = lerp(ax, bx * sign, t);
  const y = lerp(ay, by * sign, t);
  const z = lerp(az, bz * sign, t);
  const w = lerp(aw, bw * sign, t);
  const length = Math.hypot(x, y, z, w);
  return {
    position: [
      lerp(a.position[0], b.position[0], t),
      lerp(a.position[1], b.position[1], t),
      lerp(a.position[2], b.position[2], t),
    ],
    rotation: [x / length, y / length, z / length, w / length],
  };
}
