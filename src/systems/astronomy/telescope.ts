import {
  Body,
  Equator,
  JupiterMoons,
  KM_PER_AU,
  MakeTime,
  Observer,
  RotationAxis,
} from 'astronomy-engine';
import { add, cross, dot, scale, type Vec3 } from '@/core/math';
import type { Place } from './cities';

/** Lo que se ve por el ocular. Todo en ejes del año 2000, en m y en rad. */

const RAD = Math.PI / 180;
const AU = KM_PER_AU * 1000;
/** Lo que recorre la luz en un día. */
const LIGHT_DAY = 299_792_458 * 86_400;

/** ° que abarca la vista dentro del ocular. */
const APPARENT = 52;
/** Aumentos de cada ocular. El último, solo porque aquí el aire no tiembla. */
export const POWERS = [50, 150, 400, 1000, 2500] as const;
/** rad del centro al borde del campo. */
export const fieldOf = (power: number): number => ((APPARENT / power) * RAD) / 2;

interface Globe {
  readonly body: Body;
  /** m en el ecuador, y lo achatado que está. */
  readonly radius: number;
  readonly flat: number;
  readonly map: string;
}

export const GLOBES = {
  Sol: { body: Body.Sun, radius: 6.957e8, flat: 0, map: 'sol' },
  Luna: { body: Body.Moon, radius: 1.7374e6, flat: 0, map: 'luna-4k' },
  Mercurio: { body: Body.Mercury, radius: 2.4397e6, flat: 0, map: 'mercurio' },
  Venus: { body: Body.Venus, radius: 6.0518e6, flat: 0, map: 'venus' },
  Marte: { body: Body.Mars, radius: 3.3962e6, flat: 0.0059, map: 'marte' },
  Júpiter: { body: Body.Jupiter, radius: 7.1492e7, flat: 0.0649, map: 'jupiter' },
  Saturno: { body: Body.Saturn, radius: 6.0268e7, flat: 0.098, map: 'saturno' },
  Urano: { body: Body.Uranus, radius: 2.5559e7, flat: 0.0229, map: 'urano' },
  Neptuno: { body: Body.Neptune, radius: 2.4764e7, flat: 0.0171, map: 'neptuno' },
  Plutón: { body: Body.Pluto, radius: 1.1883e6, flat: 0, map: 'pluton' },
} as const satisfies Record<string, Globe>;
export type GlobeName = keyof typeof GLOBES;
export const GLOBE_NAMES = Object.keys(GLOBES) as GlobeName[];
export const isGlobe = (name: string): name is GlobeName => name in GLOBES;

/** Magnitud de Plutón: hace falta un telescopio grande. */
export const PLUTO_MAGNITUDE = 14.4;

/** Las cuatro lunas que vio Galileo. */
export const GALILEAN = [
  { key: 'io', name: 'Ío', radius: 1.8216e6, color: [1, 0.9, 0.55] },
  { key: 'europa', name: 'Europa', radius: 1.5608e6, color: [1, 0.96, 0.88] },
  { key: 'ganymede', name: 'Ganimedes', radius: 2.6341e6, color: [0.85, 0.8, 0.72] },
  { key: 'callisto', name: 'Calisto', radius: 2.4103e6, color: [0.62, 0.57, 0.52] },
] as const;

const unit = (v: Vec3): Vec3 => scale(v, 1 / Math.hypot(...v));

/** m desde un sitio de la Tierra hasta un astro. */
function reach(body: Body, days: number, { latitude, longitude }: Place): Vec3 {
  const observer = new Observer(latitude, longitude, 0);
  const { x, y, z } = Equator(body, MakeTime(days), observer, false, true).vec;
  return scale([x, y, z], AU);
}

/** Dónde se ve algo desde un sitio. La Luna cambia hasta dos veces su tamaño según desde dónde. */
export const wayFrom = (
  name: string,
  way: (days: number, place: Place) => Vec3,
  days: number,
  place: Place,
): Vec3 => (isGlobe(name) ? unit(reach(GLOBES[name].body, days, place)) : way(days, place));

export interface Sight {
  readonly name: GlobeName;
  /** Hacia dónde está, y a cuántos m. */
  readonly way: Vec3;
  readonly distance: number;
  /** rad del centro al borde. */
  readonly size: number;
  /** Desde él, hacia el Sol. */
  readonly sun: Vec3;
  /** Parte iluminada que se ve, de 0 a 1. */
  readonly lit: number;
}

export function sightOf(name: GlobeName, days: number, place: Place): Sight {
  const { body, radius } = GLOBES[name];
  const away = reach(body, days, place);
  const distance = Math.hypot(...away);
  const way = unit(away);
  const toSun = add(reach(Body.Sun, days, place), scale(away, -1));
  const sun = name === 'Sol' ? scale(way, -1) : unit(toSun);
  return {
    name,
    way,
    distance,
    size: Math.asin(radius / distance),
    sun,
    lit: (1 - dot(sun, way)) / 2,
  };
}

/** Ejes de un astro: hacia su polo norte, y hacia el meridiano cero de su mapa. */
export function axesOf(
  name: GlobeName,
  days: number,
  distance: number,
): { pole: Vec3; prime: Vec3 } {
  // Se le ve como era cuando salió la luz: Júpiter gira 26° mientras llega.
  const axis = RotationAxis(GLOBES[name].body, MakeTime(days - distance / LIGHT_DAY));
  const { x, y, z } = axis.north;
  const pole = unit([x, y, z]);
  const ascension = axis.ra * 15 * RAD;
  const node: Vec3 = [-Math.sin(ascension), Math.cos(ascension), 0];
  const spin = axis.spin * RAD;
  const prime = add(scale(node, Math.cos(spin)), scale(cross(pole, node), Math.sin(spin)));
  return { pole, prime: unit(prime) };
}

/** Las lunas de Júpiter, en m desde su centro. */
export function moonsOfJupiter(days: number, distance: number): Vec3[] {
  const moons = JupiterMoons(MakeTime(days - distance / LIGHT_DAY));
  return GALILEAN.map(({ key }) => {
    const { x, y, z } = moons[key];
    return scale([x, y, z], AU);
  });
}

/** ° que se ven inclinados los anillos de Saturno. 0: de canto; en positivo, por el norte. */
export function ringTilt(days: number, place: Place): number {
  const { way, distance } = sightOf('Saturno', days, place);
  return Math.asin(-dot(axesOf('Saturno', days, distance).pole, way)) / RAD;
}

/** Ejes de lo que se ve: hacia el centro, hacia la derecha y hacia arriba. */
export interface ViewFrame {
  readonly way: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
}

/** Mira hacia `way` con el cenit arriba. `offset`: rad que se ha apartado, a la derecha y arriba. */
export function frameAt(
  way: Vec3,
  zenith: Vec3,
  [x, y]: readonly [number, number] = [0, 0],
): ViewFrame {
  const straight = (to: Vec3): ViewFrame => {
    const flat = add(zenith, scale(to, -dot(zenith, to)));
    // Justo en el cenit no hay arriba: vale cualquiera.
    const up = unit(Math.hypot(...flat) > 1e-6 ? flat : cross(to, [1, 0, 0]));
    return { way: to, right: cross(to, up), up };
  };
  const first = straight(way);
  if (x === 0 && y === 0) return first;
  return straight(unit(add(way, add(scale(first.right, x), scale(first.up, y)))));
}

/** Una dirección, en los ejes de la vista: derecha, arriba y hacia quien mira. */
export const inView = ({ way, right, up }: ViewFrame, v: Vec3): Vec3 => [
  dot(v, right),
  dot(v, up),
  -dot(v, way),
];

/** rad a la derecha y arriba del centro; null, si queda detrás. */
export function planeAt(frame: ViewFrame, v: Vec3): readonly [number, number] | null {
  const [x, y, z] = inView(frame, v);
  return z < 0 ? [x / -z, y / -z] : null;
}

/** Hacia el este y hacia el norte desde un punto del cielo. */
export function compassAt(way: Vec3): { east: Vec3; north: Vec3 } {
  const east = unit(cross([0, 0, 1], way));
  return { east, north: cross(way, east) };
}

/** Estrellas que por el ocular son dos: a cuántos segundos de arco y hacia dónde está la otra. */
export const DOUBLES: Record<string, { apart: number; angle: number; mag: number; bv: number }> = {
  Albireo: { apart: 34.6, angle: 54, mag: 5.1, bv: -0.1 },
  Mizar: { apart: 14.4, angle: 153, mag: 3.9, bv: 0.1 },
  Almach: { apart: 9.6, angle: 63, mag: 5, bv: 0 },
  Rigel: { apart: 9.5, angle: 204, mag: 6.8, bv: 0 },
  Polar: { apart: 18.4, angle: 230, mag: 9.1, bv: 0.4 },
  Cástor: { apart: 5.5, angle: 52, mag: 2.9, bv: 0.05 },
};
export const ARCSECOND = RAD / 3600;

/** Dónde está la compañera de una estrella. El ángulo se cuenta del norte hacia el este. */
export function companionAt(way: Vec3, { apart, angle }: { apart: number; angle: number }): Vec3 {
  const { east, north } = compassAt(way);
  const far = apart * ARCSECOND;
  const aside = add(
    scale(north, far * Math.cos(angle * RAD)),
    scale(east, far * Math.sin(angle * RAD)),
  );
  return unit(add(way, aside));
}
