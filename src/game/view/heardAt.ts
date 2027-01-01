import { distance, type Vec3 } from '@/core/math';
import type { Heard } from '@/engine/audio/SoundEngine';
import type { Space } from '@/engine/audio/rooms';
import type { LightZone } from '@/entities/simulation';
import { zoneAt } from '@/game/level/zones';

const SPACES: Readonly<Record<LightZone, Space>> = {
  hall: 'hall',
  upper: 'hall',
  dome: 'hall',
  annex: 'hall',
  fields: 'hall',
  darkrooms: 'room',
  observatory: 'room',
  tunnel: 'hall',
  electronics: 'room',
  chemistry: 'room',
  physics: 'room',
  storage: 'room',
  basement: 'basement',
  yard: 'yard',
};
/** La segunda planta está abierta a la nave. */
const roomOf = (point: Vec3) => {
  const zone = zoneAt(point);
  return zone === 'upper' ? 'hall' : zone;
};

/** Cómo le llega a quien está en `ear` lo que suena en `point`. */
export function heardAt(point: Vec3, ear: Vec3): Heard {
  const room = roomOf(point);
  return {
    away: distance(point, ear),
    space: SPACES[room],
    isWalled: room !== roomOf(ear),
  };
}
