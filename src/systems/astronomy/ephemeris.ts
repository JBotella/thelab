import { cross, dot, scale, subtract, add, type Vec3 } from '@/core/math';

/**
 * Dónde está cada astro en el cielo en una fecha. Las direcciones son ecuatoriales: +Z es el polo
 * norte celeste y +X, el punto Aries. Aciertan a menos de medio grado entre 1800 y 2050.
 */

const RAD = Math.PI / 180;
/** Oblicuidad de la eclíptica: lo que está inclinado el eje de la Tierra. */
export const OBLIQUITY = 23.4393 * RAD;
/** Fecha juliana del 1 de enero de 2000 a mediodía. */
const J2000 = 2_451_545;

/** Días desde el año 2000 a mediodía, en tiempo universal. */
export const daysOf = (date: Date) => date.getTime() / 86_400_000 + 2_440_587.5 - J2000;
export const dateOf = (days: number) => new Date((days + J2000 - 2_440_587.5) * 86_400_000);

/** Semieje (UA), excentricidad, inclinación, longitud media, del perihelio y del nodo (grados). */
type Elements = readonly [number, number, number, number, number, number];

/** En el año 2000 y lo que cambian en un siglo. Del JPL, para 1800-2050. */
const PLANETS = {
  mercury: [
    [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  ],
  venus: [
    [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  ],
  earth: [
    [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
    [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  ],
  mars: [
    [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  ],
  jupiter: [
    [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  ],
  saturn: [
    [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  ],
  uranus: [
    [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
    [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  ],
  neptune: [
    [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
  ],
} as const satisfies Record<string, readonly [Elements, Elements]>;
export type PlanetId = keyof typeof PLANETS;

/** Posición alrededor del Sol en UA, en el plano de la eclíptica. */
function heliocentric(planet: PlanetId, days: number): Vec3 {
  const centuries = days / 36_525;
  const [at, drift] = PLANETS[planet];
  const [a, e, tilt, mean, perihelion, node] = at.map(
    (value, i) => value + drift[i]! * centuries,
  ) as unknown as Elements;
  const anomaly = (mean - perihelion) * RAD;
  // Ecuación de Kepler: M = E − e·sen E.
  let E = anomaly + e * Math.sin(anomaly);
  for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - anomaly) / (1 - e * Math.cos(E));
  const [x, y] = [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E)];
  const [w, O, i] = [(perihelion - node) * RAD, node * RAD, tilt * RAD];
  const [cw, sw, cO, sO, ci, si] = [w, O, i].flatMap((n) => [Math.cos(n), Math.sin(n)]) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return [
    (cw * cO - sw * sO * ci) * x + (-sw * cO - cw * sO * ci) * y,
    (cw * sO + sw * cO * ci) * x + (-sw * sO + cw * cO * ci) * y,
    sw * si * x + cw * si * y,
  ];
}

/** De la eclíptica al ecuador. */
export const toEquator = ([x, y, z]: Vec3): Vec3 => [
  x,
  y * Math.cos(OBLIQUITY) - z * Math.sin(OBLIQUITY),
  y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY),
];

const unit = (v: Vec3): Vec3 => scale(v, 1 / Math.hypot(...v));

/** Dirección en la que se ve un planeta desde la Tierra. */
export const planetAt = (planet: Exclude<PlanetId, 'earth'>, days: number): Vec3 =>
  unit(toEquator(subtract(heliocentric(planet, days), heliocentric('earth', days))));

export const sunAt = (days: number): Vec3 =>
  unit(toEquator(scale(heliocentric('earth', days), -1)));

/** La Luna, con los términos más grandes de la teoría de Meeus. */
export function moonAt(days: number): Vec3 {
  const T = days / 36_525;
  const D = (297.8501921 + 445267.1114034 * T) * RAD;
  const M = (357.5291092 + 35999.0502909 * T) * RAD;
  const N = (134.9633964 + 477198.8675055 * T) * RAD;
  const F = (93.272095 + 483202.0175233 * T) * RAD;
  const { sin } = Math;
  const longitude =
    218.3164477 +
    481267.88123421 * T +
    6.288774 * sin(N) +
    1.274027 * sin(2 * D - N) +
    0.658314 * sin(2 * D) +
    0.213618 * sin(2 * N) -
    0.185116 * sin(M) -
    0.114332 * sin(2 * F) +
    0.058793 * sin(2 * D - 2 * N) +
    0.057066 * sin(2 * D - M - N) +
    0.053322 * sin(2 * D + N) +
    0.045758 * sin(2 * D - M) -
    0.040923 * sin(M - N) -
    0.03472 * sin(D) -
    0.030383 * sin(M + N) -
    // Lo que se ha movido el punto Aries desde el año 2000.
    1.397 * T;
  const latitude =
    5.128122 * sin(F) +
    0.280602 * sin(N + F) +
    0.277693 * sin(N - F) +
    0.173237 * sin(2 * D - F) +
    0.055413 * sin(2 * D - N + F) +
    0.046271 * sin(2 * D - N - F) +
    0.032573 * sin(2 * D + F) +
    0.017198 * sin(2 * N + F);
  const [l, b] = [longitude * RAD, latitude * RAD];
  return toEquator([Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)]);
}

/** Dirección de unas coordenadas en grados: ascensión recta y declinación. */
export const directionOf = (ascension: number, declination: number): Vec3 => [
  Math.cos(declination * RAD) * Math.cos(ascension * RAD),
  Math.cos(declination * RAD) * Math.sin(ascension * RAD),
  Math.sin(declination * RAD),
];

/** Hacia dónde quedan el este, lo alto y el norte de quien mira, en el sistema ecuatorial. */
export interface Horizon {
  readonly east: Vec3;
  readonly zenith: Vec3;
  readonly north: Vec3;
}

/** `latitude` en grados. La hora es la del sol en el meridiano de Greenwich. */
export function horizonAt(days: number, latitude: number): Horizon {
  const sidereal = (280.46061837 + 360.98564736629 * days) * RAD;
  const [cos, sin] = [Math.cos(latitude * RAD), Math.sin(latitude * RAD)];
  const [c, s] = [Math.cos(sidereal), Math.sin(sidereal)];
  return { east: [-s, c, 0], zenith: [cos * c, cos * s, sin], north: [-sin * c, -sin * s, cos] };
}

/** En el laboratorio: +X es el este, +Y lo alto y −Z el norte. */
export const toRoom = (direction: Vec3, { east, zenith, north }: Horizon): Vec3 => [
  dot(direction, east),
  dot(direction, zenith),
  -dot(direction, north),
];

/** Grados sobre el horizonte. */
export const altitudeOf = (direction: Vec3, { zenith }: Horizon) =>
  Math.asin(dot(direction, zenith)) / RAD;

/** Grados entre dos direcciones. */
export const apart = (a: Vec3, b: Vec3) => Math.atan2(Math.hypot(...cross(a, b)), dot(a, b)) / RAD;

/** Parte iluminada de la Luna, de 0 a 1. */
export const moonLit = (days: number) => (1 - dot(sunAt(days), moonAt(days))) / 2;

/** Punto de la eclíptica a esos grados: por ella pasan el Sol y los planetas. */
export const eclipticAt = (degrees: number): Vec3 =>
  toEquator(add([Math.cos(degrees * RAD), 0, 0], [0, Math.sin(degrees * RAD), 0]));

/** Cómo se ve la Luna: parte iluminada, y si va a más. */
export const moonPhase = (days: number) => ({
  lit: moonLit(days),
  waxing: cross(sunAt(days), moonAt(days))[2] > 0,
});
