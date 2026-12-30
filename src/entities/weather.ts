import { dot, scale, type Vec3 } from '@/core/math';
import type { SimulationRules } from './simulation';
import { sunFrom } from './sun';

const unit = (v: Vec3): Vec3 => scale(v, 1 / Math.hypot(...v));

/** Del suelo hacia el sol a las 12, en m. Entra por los lucernarios y por la persiana. */
export const NOON_SUN: Vec3 = [15, 40, 10];
const NOON = unit(NOON_SUN);
/** Por donde pasa seis horas antes: hacia el este, perpendicular al de las 12. */
const MORNING = unit([1 - NOON[0] ** 2, -NOON[0] * NOON[1], -NOON[0] * NOON[2]]);

/** Parte de la luz que atraviesa el aire de la Tierra con el sol en lo más alto. */
const CLEAR_AIR = 0.7;
const EARTH_AIR = 1.2;
/** Lloviendo, el cielo está cubierto como poco hasta aquí. */
const RAIN_CLOUDS = 0.8;
/** W/m² por debajo de los que se encienden las farolas. */
const DUSK = 60;

/** Lo que hacen juntos la hora, las nubes y el aire. */
export interface Weather {
  /** Dirección unitaria hacia el sol; de noche apunta por debajo del horizonte. */
  readonly toSun: Vec3;
  /** W/m² que llegan directos del sol a lo que lo mira de frente. */
  readonly direct: number;
  /** W/m² que llegan del resto del cielo a lo que mira hacia arriba: con nubes no hay sombras. */
  readonly diffuse: number;
  /** De 0 a 1. */
  readonly clouds: number;
  /** mm/h */
  readonly rain: number;
  readonly dark: boolean;
}

export function sunDirection(hour: number): Vec3 {
  const turn = ((hour - 12) / 12) * Math.PI;
  const [high, east] = [Math.cos(turn), -Math.sin(turn)];
  return [
    NOON[0] * high + MORNING[0] * east,
    NOON[1] * high + MORNING[1] * east,
    NOON[2] * high + MORNING[2] * east,
  ];
}

/** Cuanto más bajo está el sol, más aire atraviesa su luz (Kasten y Young, simplificado). */
function clarity(height: number, air: number): number {
  if (height <= 0) return 0;
  return CLEAR_AIR ** ((air / EARTH_AIR) * (1 / Math.max(height, 0.02)) ** 0.678);
}

export function weatherOf(rules: SimulationRules): Weather {
  const { sun, hour, clouds, rain, air, place, date } = rules;
  const toSun = place ? sunFrom(place, date, hour) : sunDirection(hour);
  // Sin aire no hay nubes ni lluvia.
  const falling = air > 0 ? rain : 0;
  const cover = air > 0 ? Math.max(clouds, falling > 0 ? RAIN_CLOUDS : 0) : 0;
  const clear = sun * Math.min(1, clarity(toSun[1], air) / clarity(NOON[1], air));
  const direct = clear * (1 - cover);
  // Kasten y Czeplak: un cielo cubierto deja pasar la cuarta parte.
  const total = clear * (1 - 0.75 * cover ** 3.4);
  const diffuse = Math.max(0, total - direct);
  return { toSun, direct, diffuse, clouds: cover, rain: falling, dark: direct + diffuse < DUSK };
}

/** Cuánto mira al sol una cara. */
export const facingSun = ({ direct, toSun }: Weather, normal: Vec3): number =>
  direct * Math.max(0, dot(toSun, normal));
