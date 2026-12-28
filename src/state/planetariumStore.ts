import { create } from 'zustand';
import type { Vec3 } from '@/core/math';
import type { EntityId } from '@/entities/types';
import { DOME_SPOT } from '@/game/level/dome';
import { isZoneLit, setLight } from './weatherActions';
import { travelTo } from './sessionStore';
import { altitudeOf, daysOf, horizonAt } from '@/systems/astronomy/ephemeris';

/** Cómo pasa el tiempo en la cúpula. */
export const PACES = [
  { name: 'Parado', perSecond: 0 },
  { name: 'Real', perSecond: 1 },
  { name: '10 min/s', perSecond: 600 },
  { name: '1 h/s', perSecond: 3600 },
  /** A saltos de un día: a la misma hora se ve cambiar el cielo con las estaciones. */
  { name: 'Días', perSecond: 86_400 * 5 },
] as const;
const NIGHT_PACE = 2;
export const DAILY_PACE = 4;

export const PLACES_ON_EARTH = [
  { name: 'Polo Norte', latitude: 90 },
  { name: 'Madrid', latitude: 40.4 },
  { name: 'Ecuador', latitude: 0 },
  { name: 'Buenos Aires', latitude: -34.6 },
] as const;

/** Qué cielo se proyecta en la cúpula. No se guarda con el laboratorio. */
interface Planetarium {
  /** Días desde el año 2000 a mediodía. */
  days: number;
  latitude: number;
  /** Índice en PACES. */
  pace: number;
  figures: boolean;
  names: boolean;
  ecliptic: boolean;
  /** Sin ella se ven las estrellas también de día. */
  air: boolean;
  /** Desde qué astro de una mesa de órbitas se mira; null, desde la Tierra de verdad. */
  from: EntityId | null;
}

/** Esta noche, a las diez. */
function tonight(): number {
  const date = new Date();
  return daysOf(new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 22)));
}

export const usePlanetarium = create<Planetarium>(() => ({
  days: tonight(),
  latitude: 40.4,
  pace: 0,
  figures: true,
  names: true,
  ecliptic: false,
  air: true,
  from: null,
}));

/** Proyecta el cielo que se ve desde un astro de la mesa, y lleva a verlo. */
export function visitSkyOf(id: EntityId): void {
  changeSky({ from: id, pace: 0 });
  if (isZoneLit('dome')) setLight('dome', false);
  travelTo(DOME_SPOT);
}

/** El momento de ese día en el que algo que está en esa dirección se ve más alto. */
export function highestMoment(way: Vec3, days: number, latitude: number): number {
  const start = Math.floor(days + 0.5) - 0.5;
  const moments = Array.from({ length: 96 }, (_, i) => start + i / 96);
  const height = (moment: number) => altitudeOf(way, horizonAt(moment, latitude));
  return moments.reduce((best, one) => (height(one) > height(best) ? one : best));
}

export const changeSky = (changes: Partial<Planetarium>) => usePlanetarium.setState(changes);

export const isSkyMoving = () => usePlanetarium.getState().pace > 0;
export const toggleNight = () => changeSky({ pace: isSkyMoving() ? 0 : NIGHT_PACE });
export const toggleFigures = () =>
  usePlanetarium.setState(({ figures }) => ({ figures: !figures, names: !figures }));

/** s que quedan por contar del día siguiente, cuando va a saltos. */
let pending = 0;

/** Pasan `seconds` de los de fuera. */
export function passSky(seconds: number): void {
  const { pace, days } = usePlanetarium.getState();
  const passed = PACES[pace]!.perSecond * seconds;
  if (passed === 0) return;
  if (pace !== DAILY_PACE) return changeSky({ days: days + passed / 86_400 });
  pending += passed / 86_400;
  const whole = Math.floor(pending);
  if (whole === 0) return;
  pending -= whole;
  changeSky({ days: days + whole });
}

/** Cambia el día sin cambiar la hora, o la hora sin cambiar el día. */
export function setMoment({ date, hour }: { date?: string; hour?: number }): void {
  const now = momentOf(usePlanetarium.getState().days);
  const start = daysOf(new Date(`${date ?? now.date}T00:00:00Z`));
  if (Number.isFinite(start)) changeSky({ days: start + (hour ?? now.hour) / 24 });
}

/** Fecha y hora solar, de 0 a 24. */
export function momentOf(days: number): { date: string; hour: number } {
  // El día empieza a medianoche, y la cuenta, a mediodía.
  const since = days + 0.5;
  const whole = Math.floor(since + 1e-9);
  const date = new Date(Date.UTC(2000, 0, 1 + whole));
  return { date: date.toISOString().slice(0, 10), hour: Math.max(0, since - whole) * 24 };
}
