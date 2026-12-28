import {
  Body,
  Equator,
  GeoVector,
  KM_PER_AU,
  MakeTime,
  NextLocalSolarEclipse,
  NextLunarEclipse,
  Observer,
  Rotation_EQD_EQJ,
  SearchLocalSolarEclipse,
  SearchLunarEclipse,
  SearchRiseSet,
} from 'astronomy-engine';
import { cross, dot, scale, type Vec3 } from '@/core/math';
import type { Place } from './cities';
import { shadeOn, type Seen, type Shade } from './eclipses';

/**
 * Dónde está cada astro en el cielo en una fecha. Las direcciones son ecuatoriales: +Z es el polo
 * norte celeste y +X, el punto Aries, del año 2000. Los cálculos finos son de astronomy-engine.
 */

const RAD = Math.PI / 180;
/** Oblicuidad de la eclíptica: lo que está inclinado el eje de la Tierra. */
export const OBLIQUITY = 23.4393 * RAD;
/** Fecha juliana del 1 de enero de 2000 a mediodía. */
const J2000 = 2_451_545;
/** m */
const SUN_RADIUS = 6.957e8;
const MOON_RADIUS = 1.7374e6;
/** Con el aire, que agranda su sombra un 2 %. */
const EARTH_RADIUS = 6.371e6 * 1.02;

/** Días desde el año 2000 a mediodía, en tiempo universal. */
export const daysOf = (date: Date) => date.getTime() / 86_400_000 + 2_440_587.5 - J2000;
export const dateOf = (days: number) => new Date((days + J2000 - 2_440_587.5) * 86_400_000);

const BODIES = {
  mercury: Body.Mercury,
  venus: Body.Venus,
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
  uranus: Body.Uranus,
  neptune: Body.Neptune,
} as const;
export type PlanetId = keyof typeof BODIES;

const unit = (v: Vec3): Vec3 => scale(v, 1 / Math.hypot(...v));

/** m desde el centro de la Tierra. */
function fromEarth(body: Body, days: number): Vec3 {
  const { x, y, z } = GeoVector(body, MakeTime(days), true);
  return scale([x, y, z], KM_PER_AU * 1000);
}

/** Dirección en la que se ve un planeta desde la Tierra. */
export const planetAt = (planet: PlanetId, days: number): Vec3 =>
  unit(fromEarth(BODIES[planet], days));
export const sunAt = (days: number): Vec3 => unit(fromEarth(Body.Sun, days));
export const moonAt = (days: number): Vec3 => unit(fromEarth(Body.Moon, days));

const observerAt = ({ latitude, longitude }: Place) => new Observer(latitude, longitude, 0);

/** El Sol y la Luna desde un sitio: la Luna se ve hasta un grado más allá según de dónde se mire. */
export function sunAndMoonFrom(days: number, place: Place): { sun: Seen; moon: Seen } {
  const seen = (body: Body, radius: number): Seen => {
    const { x, y, z } = Equator(body, MakeTime(days), observerAt(place), false, true).vec;
    const far = Math.hypot(x, y, z) * KM_PER_AU * 1000;
    return { way: unit([x, y, z]), size: Math.asin(radius / far) };
  };
  return { sun: seen(Body.Sun, SUN_RADIUS), moon: seen(Body.Moon, MOON_RADIUS) };
}

/** Cuándo sale y se pone el Sol en el día que empieza en `start`. null: ese día no lo hace. */
export function sunTimes(start: number, place: Place): { rise: number | null; set: number | null } {
  const search = (way: number) =>
    SearchRiseSet(Body.Sun, observerAt(place), way, MakeTime(start), 1)?.ut ?? null;
  return { rise: search(1), set: search(-1) };
}

/** Dónde queda la Luna en la sombra de la Tierra. */
export function moonShade(days: number): Shade | null {
  const sun = fromEarth(Body.Sun, days);
  const far = Math.hypot(...sun);
  const moon = fromEarth(Body.Moon, days);
  return shadeOn(moon, MOON_RADIUS, EARTH_RADIUS, scale(sun, 1 / far), SUN_RADIUS, far);
}

export interface EclipseTime {
  /** `total`, `annular` o `partial`. */
  readonly kind: string;
  /** Días: cuándo empieza a taparse y cuándo está más tapado. */
  readonly begin: number;
  readonly peak: number;
  /** Parte tapada, de 0 a 1. */
  readonly cover: number;
}

/** Hasta dónde se busca, y grados sobre el horizonte y parte tapada con los que merece la pena. */
const LAST = 18_627;
const HIGH_ENOUGH = 3;
const DEEP_ENOUGH = 0.2;

/** El siguiente eclipse de Sol que se ve bien desde ahí; null si no hay ninguno hasta 2050. */
export function nextSolarEclipse(days: number, place: Place): EclipseTime | null {
  const observer = observerAt(place);
  let found = SearchLocalSolarEclipse(MakeTime(days), observer);
  while (found.peak.time.ut < LAST) {
    if (found.peak.altitude > HIGH_ENOUGH && found.obscuration > DEEP_ENOUGH) {
      const [begin, peak] = [found.partial_begin.time.ut, found.peak.time.ut];
      return { kind: found.kind, begin, peak, cover: found.obscuration };
    }
    found = NextLocalSolarEclipse(found.peak.time, observer);
  }
  return null;
}

/** El siguiente de Luna, sin contar los de penumbra, que apenas se notan. */
export function nextLunarEclipse(days: number, place: Place): EclipseTime | null {
  let found = SearchLunarEclipse(MakeTime(days));
  while (found.peak.ut < LAST) {
    const peak = found.peak.ut;
    const horizon = horizonAt(peak, place.latitude, place.longitude);
    const isSeen = altitudeOf(moonAt(peak), horizon) > HIGH_ENOUGH;
    if (isSeen && found.obscuration > DEEP_ENOUGH) {
      return {
        kind: found.kind,
        begin: peak - found.sd_partial / 1440,
        peak,
        cover: found.obscuration,
      };
    }
    found = NextLunarEclipse(found.peak);
  }
  return null;
}

/** De la eclíptica al ecuador. */
export const toEquator = ([x, y, z]: Vec3): Vec3 => [
  x,
  y * Math.cos(OBLIQUITY) - z * Math.sin(OBLIQUITY),
  y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY),
];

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

/** `latitude` y `longitude`, en grados. */
export function horizonAt(days: number, latitude: number, longitude = 0): Horizon {
  const sidereal = (280.46061837 + 360.98564736629 * days + longitude) * RAD;
  const [cos, sin] = [Math.cos(latitude * RAD), Math.sin(latitude * RAD)];
  const [c, s] = [Math.cos(sidereal), Math.sin(sidereal)];
  // Eso es con el eje de la Tierra de esa fecha. Desde el año 2000 ha girado un tercio de grado, y
  // en 1800 le faltaban casi tres: sin pasarlo a aquel eje, el Sol saldría a deshora.
  const { rot } = Rotation_EQD_EQJ(MakeTime(days));
  const then = ([x, y, z]: Vec3): Vec3 => [
    rot[0]![0]! * x + rot[1]![0]! * y + rot[2]![0]! * z,
    rot[0]![1]! * x + rot[1]![1]! * y + rot[2]![1]! * z,
    rot[0]![2]! * x + rot[1]![2]! * y + rot[2]![2]! * z,
  ];
  return {
    east: then([-s, c, 0]),
    zenith: then([cos * c, cos * s, sin]),
    north: then([-sin * c, -sin * s, cos]),
  };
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
  toEquator([Math.cos(degrees * RAD), Math.sin(degrees * RAD), 0]);

/** Cómo se ve la Luna: parte iluminada, y si va a más. */
export const moonPhase = (days: number) => ({
  lit: moonLit(days),
  waxing: cross(sunAt(days), moonAt(days))[2] > 0,
});
