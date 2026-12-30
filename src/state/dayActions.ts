import type { Place } from '@/entities/place';
import { daysOf } from '@/systems/astronomy/ephemeris';
import { rulesNow, setDay } from './daylight';
import { momentOf, usePlanetarium } from './planetariumStore';

/** La fecha y la hora que marca ahora el reloj de un sitio. */
const clockAt = (place: Place) => momentOf(daysOf(new Date()), place);

/** Lleva el laboratorio a un sitio. A la misma hora, y si venía de ninguno, en la fecha de hoy. */
export function settleIn(place: Place | null): void {
  const isNew = place && !rulesNow().place;
  setDay({ place, ...(isNew && { date: clockAt(place).date }) });
}

/** El sol que hay en este momento, y a su paso: donde esté el laboratorio o, si no, el planetario. */
export function goToday(): void {
  const place = rulesNow().place ?? usePlanetarium.getState().place;
  setDay({ place, ...clockAt(place), pace: 1 });
}
