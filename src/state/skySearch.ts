import type { Vec3 } from '@/core/math';
import { plain, type Place } from '@/systems/astronomy/cities';
import {
  altitudeOf,
  directionOf,
  horizonAt,
  moonAt,
  planetAt,
  sunAndMoonFrom,
  sunAt,
  toRoom,
} from '@/systems/astronomy/ephemeris';
import { MAX_ZOOM } from '@/game/input/zoom';
import { lightYears, zoomFor, type DeepKind, type SkyData } from '@/systems/astronomy/skyCatalog';
import { sightOf } from '@/systems/astronomy/telescope';
import { changeSky, lookAt, momentOf, usePlanetarium } from './planetariumStore';
import { useSessionStore } from './sessionStore';

/** Algo que se puede buscar en el cielo. */
export interface SkyBody {
  readonly name: string;
  readonly kind: 'Estrella' | 'Planeta' | 'Planeta enano' | 'Satélite' | 'Constelación' | DeepKind;
  /** A qué distancia está. */
  readonly far?: string;
  /** Aumento con el que se ve bien. */
  readonly zoom?: number;
  /** Otros nombres por los que se conoce. */
  readonly known?: string;
  /** Se ve también de día. */
  readonly bright?: boolean;
  readonly way: (days: number, place: Place) => Vec3;
}

export const WANDERERS: readonly SkyBody[] = [
  {
    name: 'Sol',
    kind: 'Estrella',
    bright: true,
    way: (days, place) => sunAndMoonFrom(days, place).sun.way,
  },
  { name: 'Luna', kind: 'Satélite', bright: true, way: moonAt },
  { name: 'Mercurio', kind: 'Planeta', way: (days) => planetAt('mercury', days) },
  { name: 'Venus', kind: 'Planeta', way: (days) => planetAt('venus', days) },
  { name: 'Marte', kind: 'Planeta', way: (days) => planetAt('mars', days) },
  { name: 'Júpiter', kind: 'Planeta', way: (days) => planetAt('jupiter', days) },
  { name: 'Saturno', kind: 'Planeta', way: (days) => planetAt('saturn', days) },
  { name: 'Urano', kind: 'Planeta', zoom: 3, way: (days) => planetAt('uranus', days) },
  { name: 'Neptuno', kind: 'Planeta', zoom: 4, way: (days) => planetAt('neptune', days) },
];

/** Solo para el telescopio: en la cúpula, a simple vista, no se vería. */
export const PLUTO: SkyBody = {
  name: 'Plutón',
  kind: 'Planeta enano',
  way: (days, place) => sightOf('Plutón', days, place).way,
};

const KNOWN: Record<string, string> = {
  Carnero: 'Aries',
  Toro: 'Tauro',
  Gemelos: 'Géminis',
  Cangrejo: 'Cáncer',
  León: 'Leo',
  Virgen: 'Virgo',
  Balanza: 'Libra',
  Escorpión: 'Escorpio',
  Peces: 'Piscis',
  'Osa Mayor': 'Carro',
  Polar: 'Estrella Polar, Polaris',
};

const still = (name: string, kind: SkyBody['kind'], at: Vec3): SkyBody => ({
  name,
  kind,
  way: () => at,
  ...(KNOWN[name] ? { known: KNOWN[name] } : {}),
});

/** Todo lo que tiene nombre en el cielo de la cúpula. */
export const bodiesOf = ({ named, figures, more, deep }: SkyData): readonly SkyBody[] => [
  ...WANDERERS,
  ...named.map(([name, ...at]) => still(name, 'Estrella', directionOf(...at))),
  ...figures.map(({ name, at }) => still(name, 'Constelación', directionOf(...at))),
  ...deep.map(([name, ascension, declination, mag, kind, long, , far]) => ({
    ...still(name, kind, directionOf(ascension, declination)),
    far: lightYears(far),
    // Lo grande cabe con poco aumento; lo pequeño necesita todo.
    zoom: Math.min(Math.max(zoomFor(mag) + 0.3, 200 / long), MAX_ZOOM),
  })),
  ...more.map(([name, ascension, declination, mag]) => ({
    ...still(name, 'Estrella', directionOf(ascension, declination)),
    zoom: zoomFor(mag) + 0.3,
  })),
];

/** Los que se llaman así: primero, los que empiezan por lo escrito. */
export function findBodies(bodies: readonly SkyBody[], query: string, most = 8): SkyBody[] {
  const wanted = plain(query);
  if (!wanted) return [];
  const rank = ({ name, known = '' }: SkyBody) => {
    // Al principio del nombre o de una de sus palabras: «osa» no es media nebulosa.
    const all = [name, ...known.split(',')].map(plain);
    if (all.some((one) => one.startsWith(wanted))) return 0;
    return all.some((one) => one.includes(` ${wanted}`)) ? 1 : 2;
  };
  return bodies
    .filter((body) => rank(body) < 2)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, most);
}

/** ° de altura a partir de los que se ve bien. */
const CLEAR = 5;
/** ° del Sol: por debajo ya se ven los planetas y las estrellas más brillantes. */
const DARK = -8;
/** Y por debajo de aquí, lo más débil: es noche cerrada. */
const DARKEST = -16;

const heightAt = (body: SkyBody, days: number, place: Place) =>
  altitudeOf(body.way(days, place), horizonAt(days, place.latitude, place.longitude));

const POINTS = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];

/** Dónde está ahora: «32° de altura, al sureste». */
export function whereIs(body: SkyBody, days: number, place: Place): string {
  const height = Math.round(heightAt(body, days, place));
  if (height < 0) return 'Bajo el horizonte';
  if (height > 80) return 'Casi en lo más alto del cielo';
  const [x, , z] = toRoom(body.way(days, place), horizonAt(days, place.latitude, place.longitude));
  const point = POINTS[Math.round((Math.atan2(x, -z) / (Math.PI * 2)) * 8 + 8) % 8]!;
  return `${height}° de altura, al ${point}`;
}

const isDark = (body: SkyBody, days: number, { latitude, longitude }: Place) =>
  altitudeOf(sunAt(days), horizonAt(days, latitude, longitude)) < (body.far ? DARKEST : DARK);

/** min entre un momento y otro de los que se prueban. */
const STEP = 10;

/**
 * Cuándo se ve mejor en las próximas 24 horas. `isDay`: solo está cuando es de día, y hay que
 * quitar el aire para verlo. null: desde ahí no sale.
 */
export function bestMoment(
  body: SkyBody,
  days: number,
  place: Place,
): { days: number; isDay: boolean } | null {
  type Moment = { days: number; height: number };
  let best: Moment | null = null as Moment | null;
  let bestDark = best;
  for (let minute = 0; minute < 1440; minute += STEP) {
    const moment = days + minute / 1440;
    const height = heightAt(body, moment, place);
    if (height < 0) continue;
    if (height > (best?.height ?? 0)) best = { days: moment, height };
    if (height < CLEAR || height <= (bestDark?.height ?? 0)) continue;
    if (body.bright || isDark(body, moment, place)) bestDark = { days: moment, height };
  }
  if (bestDark) return { days: bestDark.days, isDay: false };
  return best && { days: best.days, isDay: !body.bright };
}

/** Pone el cielo a una hora en que se vea algo: la de ahora si ya se ve, o si no la mejor. */
export function settleOn(body: SkyBody): { isSeen: boolean; notice: string | null } {
  const { days, place, air, live } = usePlanetarium.getState();
  const isUp = heightAt(body, days, place) >= CLEAR;
  const isSeen = isUp && (body.bright === true || !air || isDark(body, days, place));
  if (isSeen) {
    // Parado, para que no se escape; con la hora de ahora, se mueve tan despacio como el de verdad.
    if (!live) changeSky({ pace: 0 });
    return { isSeen: true, notice: null };
  }
  const best = bestMoment(body, days, place);
  if (!best) {
    const notice = `${body.name}: no se ve nunca desde ese sitio en estas fechas. Prueba con otra ciudad.`;
    return { isSeen: false, notice };
  }
  changeSky({ days: best.days, pace: 0, ...(best.isDay ? { air: false } : {}) });
  const minutes = Math.floor(momentOf(best.days, place).hour * 60 + 1e-3);
  const clock = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
  const why = best.isDay
    ? 'solo está en el cielo de día, así que se quita la atmósfera'
    : 'ahora no se ve';
  return { isSeen: true, notice: `${body.name}: ${why}. Son las ${clock}.` };
}

/** Lleva a la cúpula mirándolo, con una marca. Si ahora no se ve, a la hora en que se ve mejor. */
export function goToBody(body: SkyBody): void {
  const { isSeen, notice } = settleOn(body);
  if (isSeen) {
    changeSky({ from: null, target: body });
    const { days, place } = usePlanetarium.getState();
    lookAt(toRoom(body.way(days, place), horizonAt(days, place.latitude, place.longitude)));
    if (body.zoom) useSessionStore.setState({ zoom: body.zoom });
  }
  if (notice) useSessionStore.setState({ notice });
}
