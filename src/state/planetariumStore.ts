import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { add, scale, type Vec3 } from '@/core/math';
import type { EntityId } from '@/entities/types';
import { DOME } from '@/game/level/dimensions';
import { DOME_SPOT } from '@/game/level/dome';
import { PLAYER } from '@/game/player/Player';
import { cityNamed, type Place } from '@/systems/astronomy/cities';
import {
  altitudeOf,
  dateOf,
  daysOf,
  horizonAt,
  moonAt,
  nextLunarEclipse,
  nextSolarEclipse,
  sunAndMoonFrom,
  sunTimes,
  toRoom,
} from '@/systems/astronomy/ephemeris';
import { travelTo, useSessionStore } from './sessionStore';
import type { SkyBody } from './skySearch';
import { isZoneLit, setLight } from './weatherActions';

/** Cómo pasa el tiempo en la cúpula. */
export const PACES = [
  { name: 'Parado', perSecond: 0 },
  { name: 'Velocidad real', perSecond: 1 },
  { name: '1 min/s', perSecond: 60 },
  { name: '10 min/s', perSecond: 600 },
  { name: '1 h/s', perSecond: 3600 },
  /** A saltos de un día: a la misma hora se ve cambiar el cielo con las estaciones. */
  { name: 'Días', perSecond: 86_400 * 5 },
] as const;
const ECLIPSE_PACE = 2;
const NIGHT_PACE = 3;
const REAL_PACE = 1;
export const DAILY_PACE = 5;
/** Con el Sol tapado del todo no pasa más deprisa: dura uno o dos minutos, y es lo que se viene a ver. */
const TOTALITY = 8;

const anywhere = (name: string, latitude: number): Place => ({
  name,
  latitude,
  longitude: 0,
  zone: null,
});
/** Un sitio sin nombre: solo se conocen sus coordenadas. */
export const NAMELESS = 'Otro sitio';
export const FAMILIAR_PLACES: readonly Place[] = [
  anywhere('Polo Norte', 90),
  cityNamed('Madrid'),
  anywhere('Ecuador', 0),
  cityNamed('Buenos Aires'),
];

/** Eclipses de Sol que merece la pena ver, y desde dónde. Un rato antes de que empiecen. */
export const FAMOUS_ECLIPSES = [
  { name: 'Total: Burgos, 2026', city: 'Burgos', from: '2026-08-12T12:00:00Z' },
  { name: 'Total: Ceuta, 2027', city: 'Ceuta', from: '2027-08-02T00:00:00Z' },
  { name: 'Anular: Sevilla, 2028', city: 'Sevilla', from: '2028-01-26T09:00:00Z' },
] as const;

/** Qué cielo se proyecta en la cúpula. No se guarda con el laboratorio. */
interface Planetarium {
  /** Días desde el año 2000 a mediodía, en tiempo universal. */
  days: number;
  place: Place;
  /** Índice en PACES. */
  pace: number;
  /** Va con el reloj del ordenador: se ve el cielo que hay ahora mismo. */
  live: boolean;
  figures: boolean;
  names: boolean;
  ecliptic: boolean;
  /** Sin ella se ven las estrellas también de día. */
  air: boolean;
  /** Desde qué astro de una mesa de órbitas se mira; null, desde la Tierra de verdad. */
  from: EntityId | null;
  /** Lo que se ha buscado: lleva una marca. */
  target: SkyBody | null;
}

const clocks = new Map<string, Intl.DateTimeFormat>();

/** Horas que adelanta el reloj de un sitio al tiempo universal. Sin huso, las de su hora solar. */
export function clockAhead(days: number, { zone, longitude }: Place): number {
  if (!zone) return longitude / 15;
  let clock = clocks.get(zone);
  if (!clock) {
    const two = '2-digit';
    clock = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: two,
      day: two,
      hour: two,
      minute: two,
      second: two,
    });
    clocks.set(zone, clock);
  }
  const date = dateOf(days);
  const parts = Object.fromEntries(
    clock.formatToParts(date).map(({ type, value }) => [type, Number(value)]),
  ) as Record<string, number>;
  const { year, month, day, hour, minute, second } = parts;
  const shown = Date.UTC(year!, month! - 1, day, hour, minute, second);
  return (shown - Math.floor(date.getTime() / 1000) * 1000) / 3_600_000;
}

/** Fecha y hora, de 0 a 24, en el reloj de un sitio. */
export function momentOf(days: number, place: Place): { date: string; hour: number } {
  // El día empieza a medianoche, y la cuenta, a mediodía.
  const since = days + 0.5 + clockAhead(days, place) / 24;
  const whole = Math.floor(since + 1e-9);
  const date = new Date(Date.UTC(2000, 0, 1 + whole));
  return { date: date.toISOString().slice(0, 10), hour: Math.max(0, since - whole) * 24 };
}

/** El instante en que el reloj de un sitio marca eso. */
function instantOf(date: string, hour: number, place: Place): number {
  const shown = daysOf(new Date(`${date}T00:00:00Z`)) + hour / 24;
  if (!Number.isFinite(shown)) return shown;
  // Lo que adelanta depende del día, por el horario de verano: a la segunda, sale.
  const first = shown - clockAhead(shown, place) / 24;
  return shown - clockAhead(first, place) / 24;
}

const degrees = (value: number, [positive, negative]: readonly [string, string]) => {
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  return `${Math.abs(value).toLocaleString('es', digits)}° ${value < 0 ? negative : positive}`;
};

/** Lo que pone la pantalla de la cúpula. `host`: el astro de la mesa desde el que se mira. */
export function screenLines(days: number, place: Place, host?: string) {
  if (host) return { title: `Cielo desde ${host}`, lines: ['En la mesa de órbitas'] };
  const { date, hour } = momentOf(days, place);
  const [year, month, day] = date.split('-');
  const minutes = Math.floor(hour * 60 + 1e-3);
  const two = (n: number) => String(n).padStart(2, '0');
  const clock = `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
  return {
    title: place.name === NAMELESS ? null : place.name.split(',')[0]!,
    lines: [
      `${degrees(place.latitude, ['N', 'S'])} · ${degrees(place.longitude, ['E', 'O'])}`,
      `${day}/${month}/${year} · ${clock}${place.zone ? '' : ' (hora solar)'}`,
    ],
  };
}

/** Esta noche, a las diez. */
function tonight(place: Place): number {
  return instantOf(momentOf(daysOf(new Date()), place).date, 22, place);
}

const HOME = cityNamed('Madrid');

/** El instante actual. Es el mismo en todas partes; lo que cambia es lo que marca el reloj. */
const rightNow = () => ({ days: daysOf(new Date()), pace: REAL_PACE, live: true });

/** Al volver: el sitio recordado, a las diez de la noche de allí y no de Madrid. */
export function resume(saved: Partial<Planetarium> | undefined, initial: Planetarium): Planetarium {
  const place = saved?.place ?? initial.place;
  // Quien lo dejó con la hora de ahora, lo encuentra con la de ahora.
  if (saved?.live) return { ...initial, place, ...rightNow() };
  return { ...initial, place, days: tonight(place) };
}

export const usePlanetarium = create<Planetarium>()(
  persist(
    (): Planetarium => ({
      days: tonight(HOME),
      place: HOME,
      pace: 0,
      live: false,
      figures: true,
      names: true,
      ecliptic: false,
      air: true,
      from: null,
      target: null,
    }),
    // Del cielo solo se recuerda el sitio, y si iba con la hora de ahora.
    {
      name: 'the-lab/planetarium',
      version: 1,
      partialize: ({ place, live }) => ({ place, live }) as Planetarium,
      merge: (saved, initial) => resume(saved as Partial<Planetarium> | undefined, initial),
    },
  ),
);

/** Tocar el día, la hora o el ritmo lo aparta de la hora de ahora. */
export function changeSky(changes: Partial<Planetarium>): void {
  const apart = changes.days !== undefined || changes.pace !== undefined;
  usePlanetarium.setState({ ...(apart ? { live: false } : {}), ...changes });
}

/** El cielo que hay en este momento en el sitio elegido, y sigue con él. */
export const goNow = () => changeSky({ ...rightNow(), from: null });

/** Lo que va con la hora de ahora se pone al día. */
export function keepLive(): void {
  if (usePlanetarium.getState().live) changeSky(rightNow());
}

/** Mira desde otro sitio, a la misma hora de su reloj; o ahora, si iba con la hora de ahora. */
export function moveTo(place: Place): void {
  const { days, place: old, live } = usePlanetarium.getState();
  if (live) return changeSky({ place, ...rightNow(), from: null });
  const { date, hour } = momentOf(days, old);
  changeSky({ place, days: instantOf(date, hour, place), from: null });
}

/** A oscuras, que si no, no se ve nada. */
function darken(): void {
  if (isZoneLit('dome')) setLight('dome', false);
}

/** Proyecta el cielo que se ve desde un astro de la mesa, y lleva a verlo. */
export function visitSkyOf(id: EntityId): void {
  changeSky({ from: id, pace: 0 });
  darken();
  travelTo(DOME_SPOT);
}

/** Lleva a la cúpula, mirando hacia una dirección de la sala. */
export function lookAt(way: Vec3): void {
  darken();
  // Los ojos no están en el centro de la cúpula, que es desde donde se cuentan las direcciones.
  const [x, y, z] = add(DOME_CENTER, scale(way, DOME.radius));
  const [px, py, pz] = DOME_SPOT.position;
  const [dx, dy, dz] = [x - px, y - py - PLAYER.eyeHeight, z - pz];
  travelTo({
    ...DOME_SPOT,
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
  });
}

const DOME_CENTER: Vec3 = [DOME.x, DOME.spring, DOME.z];

/** min antes de que empiece. */
const EARLY = 2;

/** Va al siguiente eclipse que se verá desde el sitio elegido, o a uno desde otro. */
export function goToEclipse(body: 'sun' | 'moon', other?: { city: string; from: string }): void {
  const state = usePlanetarium.getState();
  const place = other ? cityNamed(other.city) : state.place;
  // Desde el que se está viendo, al siguiente.
  const start = other ? daysOf(new Date(other.from)) : state.days + 0.25;
  const next = body === 'sun' ? nextSolarEclipse(start, place) : nextLunarEclipse(start, place);
  if (!next) {
    const notice = 'Desde ahí no se verá ninguno hasta 2050. Prueba con otra ciudad.';
    useSessionStore.setState({ notice });
    return;
  }
  changeSky({
    place,
    days: next.begin - EARLY / 1440,
    from: null,
    air: true,
    // Uno de Luna dura horas.
    pace: body === 'sun' ? ECLIPSE_PACE : NIGHT_PACE,
  });
  const horizon = horizonAt(next.peak, place.latitude, place.longitude);
  const way = body === 'sun' ? sunAndMoonFrom(next.peak, place).sun.way : moonAt(next.peak);
  lookAt(toRoom(way, horizon));
}

/** Horas a las que sale y se pone el Sol ese día, en el reloj del sitio. */
export function sunHours(days: number, place: Place): { rise: number | null; set: number | null } {
  const { rise, set } = sunTimes(instantOf(momentOf(days, place).date, 0, place), place);
  const hourOf = (moment: number | null) => moment && momentOf(moment, place).hour;
  return { rise: hourOf(rise), set: hourOf(set) };
}

/** El momento de ese día en el que algo que está en esa dirección se ve más alto. */
export function highestMoment(way: Vec3, days: number, place: Place): number {
  const start = instantOf(momentOf(days, place).date, 0, place);
  const moments = Array.from({ length: 96 }, (_, i) => start + i / 96);
  const height = (moment: number) =>
    altitudeOf(way, horizonAt(moment, place.latitude, place.longitude));
  return moments.reduce((best, one) => (height(one) > height(best) ? one : best));
}

export const isSkyMoving = () => usePlanetarium.getState().pace > 0;
export const toggleNight = () => changeSky({ pace: isSkyMoving() ? 0 : NIGHT_PACE });
export function toggleFigures(): void {
  const { figures } = usePlanetarium.getState();
  changeSky({ figures: !figures, names: !figures });
}

/** s que quedan por contar del día siguiente, cuando va a saltos. */
let pending = 0;

/** Pasan `seconds` de los de fuera. `isDark`: el Sol está tapado del todo, o casi. */
export function passSky(seconds: number, isDark = false): void {
  const { pace, days, live } = usePlanetarium.getState();
  if (live) return keepLive();
  const { perSecond } = PACES[pace]!;
  if (perSecond === 0) return;
  if (pace !== DAILY_PACE) {
    const rate = isDark ? Math.min(perSecond, TOTALITY) : perSecond;
    return changeSky({ days: days + (rate * seconds) / 86_400 });
  }
  pending += (perSecond * seconds) / 86_400;
  const whole = Math.floor(pending);
  if (whole === 0) return;
  pending -= whole;
  changeSky({ days: days + whole });
}

/** Cambia el día sin cambiar la hora, o la hora sin cambiar el día. */
export function setMoment({ date, hour }: { date?: string; hour?: number }): void {
  const { days, place } = usePlanetarium.getState();
  const now = momentOf(days, place);
  const next = instantOf(date ?? now.date, hour ?? now.hour, place);
  if (Number.isFinite(next)) changeSky({ days: next });
}
