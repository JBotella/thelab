import type { Vec3 } from '@/core/math';
import { SYSTEMS } from '@/systems/astronomy/systems';
import { BUILDING, HALF_D, OBSERVATORY } from './dimensions';
import { UPSTAIRS_TABLES } from './experiments/tables';
import { buildDirectory } from './directory';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { boundsAround, plate } from './switches';

/** Donde va la mesa de órbitas del edificio de Astronomía. */
export const ORRERY_SPOT = { x: -40.2, z: 7, floor: 0, radius: 1.6 } as const;

/** En la pared del norte, enfrente de la mesa. */
const PANEL_X = ORRERY_SPOT.x;
const FACE = OBSERVATORY.z[0];
const WIDTH = 1.7;
/** m: los nombres se leen, y se eligen, también desde el otro lado de la mesa. */
const ACROSS = 8;

/** La mesa de órbitas: un botón por cada sistema y las fórmulas. */
export function buildAstronomyRoom(b: LevelBuilder): void {
  const facing: Vec3 = [0, 0, 0];
  b.sign({
    text: 'MESA DE ÓRBITAS',
    subtitle: 'Elige qué poner en ella',
    position: [PANEL_X, 2.95, FACE + 0.1],
    rotation: facing,
    width: 2.9,
    height: 0.6,
  });
  SYSTEMS.forEach(({ name }, system) => {
    const y = 2.5 - system * 0.25;
    const at: Vec3 = [PANEL_X, y, FACE + 0.06];
    const bounds = boundsAround(at, WIDTH, [0, 0, 1]);
    plate(b, at, [0, 0, 1], WIDTH, {
      kind: 'orrery',
      system,
      reach: ACROSS,
      action: `Poner en la mesa: ${name}`,
      // Más bajo que otros: están uno encima de otro.
      bounds: {
        min: [bounds.min[0], y - 0.12, bounds.min[2]],
        max: [bounds.max[0], y + 0.12, bounds.max[2]],
      },
    });
    b.sign({
      text: name,
      position: [PANEL_X, y, FACE + 0.135],
      rotation: facing,
      width: WIDTH - 0.06,
      height: 0.17,
    });
  });
  const formulas = [
    ['F = G · M · m / d²', 'Gravitación, de Newton'],
    ['T² / a³ = constante', 'Tercera ley de Kepler'],
  ] as const;
  formulas.forEach(([text, subtitle], i) =>
    b.sign({
      text,
      subtitle,
      position: [PANEL_X + (i ? -1.6 : 1.6), 2.4, OBSERVATORY.z[1] - 0.06],
      rotation: [0, Math.PI, 0],
      width: 2.6,
      height: 0.8,
    }),
  );
  const { x, z, floor, radius } = ORRERY_SPOT;
  b.cylinder('lab-petrol', [x, floor + 0.002, z], radius + 0.45, 0.004, DECOR);
  buildDirections(b);
}

/** Al pie de la escalera, lo que hay en la segunda planta. */
function buildDirections(b: LevelBuilder) {
  const { west } = BUILDING;
  // Al pie, un panel con lo que hay arriba, por encima de la franja naranja de la pared.
  buildDirectory(b, {
    title: 'SEGUNDA PLANTA ↑',
    sections: UPSTAIRS_TABLES.map(({ title }) => title),
    at: [west, 3.45, HALF_D - 1.45],
  });
}
