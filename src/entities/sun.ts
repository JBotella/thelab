import { zoneAhead } from '@/core/clock';
import type { Vec3 } from '@/core/math';
import type { Place } from './place';

const RAD = Math.PI / 180;
const HOUR = 3_600_000;
/** El 1 de enero de 2000 a mediodía. */
const J2000 = Date.UTC(2000, 0, 1, 12);

/** Lo que adelanta el reloj cambia dos veces al año: se guarda, que preguntarlo cuesta. */
const ahead = { zone: '', hour: NaN, value: 0 };

function clockAhead(shown: number, { zone, longitude }: Place): number {
  if (!zone) return longitude / 15;
  const hour = Math.floor(shown / HOUR);
  if (ahead.zone !== zone || ahead.hour !== hour) {
    // Lo que adelanta depende del día, por el horario de verano: a la segunda, sale.
    const first = zoneAhead(new Date(shown), zone);
    const value = zoneAhead(new Date(shown - first * HOUR), zone);
    Object.assign(ahead, { zone, hour, value });
  }
  return ahead.value;
}

/**
 * Hacia dónde está el sol desde un sitio, cuando su reloj marca esa fecha y esa hora. +X es el este,
 * +Y lo alto y −Z el norte. Con la posición media del sol: falla unas centésimas de grado.
 */
export function sunFrom(place: Place, date: string, hour: number): Vec3 {
  const shown = Date.parse(`${date}T00:00:00Z`) + hour * HOUR;
  const days = (shown - clockAhead(shown, place) * HOUR - J2000) / (24 * HOUR);
  const anomaly = (357.528 + 0.9856003 * days) * RAD;
  const longitude =
    (280.46 + 0.9856474 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const tilt = 23.439 * RAD;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
  const up = Math.sin(tilt) * Math.sin(longitude);
  const flat = Math.sqrt(1 - up * up);
  const turn = (280.46061837 + 360.98564736629 * days + place.longitude) * RAD - ascension;
  const [sin, cos] = [Math.sin(place.latitude * RAD), Math.cos(place.latitude * RAD)];
  return [
    -flat * Math.sin(turn),
    sin * up + cos * flat * Math.cos(turn),
    -(cos * up - sin * flat * Math.cos(turn)),
  ];
}
