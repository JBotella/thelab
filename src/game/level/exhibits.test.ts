import { describe, expect, it } from 'vitest';
import { PLAYER } from '@/game/player/Player';
import { OBSERVATORY } from './dimensions';
import { PLAZA, TELLURION } from './exhibits';
import { ORRERY_SPOT } from './astronomyRoom';

describe('la entrada de Astronomía', () => {
  const { door, x, z } = OBSERVATORY;

  it('por ningún lado de la puerta se pisa el círculo ni se da en la maqueta al entrar recto', () => {
    const [from, to] = [door.z - door.width / 2, door.z + door.width / 2];
    expect(PLAZA.z - PLAZA.radius - to).toBeGreaterThan(PLAYER.radius);
    expect(from - (TELLURION.z + TELLURION.earth)).toBeGreaterThan(PLAYER.radius);
  });

  it('está cerca del centro de la pared, y queda sitio hasta la mesa de órbitas', () => {
    expect(Math.abs(door.z - (z[0] + z[1]) / 2)).toBeLessThan(1.5);
    expect(x[1] - (ORRERY_SPOT.x + ORRERY_SPOT.radius)).toBeGreaterThan(5);
  });
});
