import type { Vec3 } from '@/core/math';
import { SYSTEMS } from '@/systems/astronomy/systems';
import { BUILDING, HALF_D, OBSERVATORY } from './dimensions';
import { UPSTAIRS_TABLES } from './experiments/tables';
import { buildDirectory } from './directory';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { boundsAround, plate } from './switches';

/**
 * La mesa de órbitas, en medio de la nave. Es muy baja: los astros dan vueltas a más de medio radio de
 * alto por encima, y así quedan por debajo de los ojos.
 */
export const ORRERY_SPOT = { x: -38.4, z: 2.2, floor: 0, radius: 3, height: 0.2 } as const;
/** El mirador, contra la pared del sur, para verla desde arriba. Se sube pegado al ventanal. */
export const GALLERY = {
  x: [OBSERVATORY.x[0], -34.9],
  z: [8.4, OBSERVATORY.z[1]],
  height: 2.4,
  stair: { width: 1.4, steps: 12, run: 0.3 },
} as const;

/** En la pared del norte, enfrente de la mesa. */
const PANEL_X = ORRERY_SPOT.x;
const FACE = OBSERVATORY.z[0];
const WIDTH = 2.6;
/** m de uno a otro. */
const PITCH = 0.32;
/** m: los nombres se leen, y se eligen, también desde el mirador. */
const ACROSS = 16;

/** La mesa de órbitas: un botón por cada sistema y las fórmulas. */
export function buildAstronomyRoom(b: LevelBuilder): void {
  const facing: Vec3 = [0, 0, 0];
  b.sign({
    text: 'MESA DE ÓRBITAS',
    subtitle: 'Elige qué poner en ella',
    position: [PANEL_X, 3.7, FACE + 0.1],
    rotation: facing,
    width: 3.6,
    height: 0.74,
  });
  SYSTEMS.forEach(({ name }, system) => {
    const y = 3.05 - system * PITCH;
    const at: Vec3 = [PANEL_X, y, FACE + 0.06];
    const bounds = boundsAround(at, WIDTH, [0, 0, 1]);
    plate(b, at, [0, 0, 1], WIDTH, {
      kind: 'orrery',
      system,
      reach: ACROSS,
      action: `Poner en la mesa: ${name}`,
      // Más bajo que otros: están uno encima de otro.
      bounds: {
        min: [bounds.min[0], y - 0.155, bounds.min[2]],
        max: [bounds.max[0], y + 0.155, bounds.max[2]],
      },
    });
    b.sign({
      text: name,
      position: [PANEL_X, y, FACE + 0.135],
      rotation: facing,
      width: WIDTH - 0.06,
      height: 0.2,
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
      position: [PANEL_X - 4.1, 3.2 - i, FACE + 0.1],
      rotation: facing,
      width: 2.6,
      height: 0.8,
    }),
  );
  const { x, z, floor, radius } = ORRERY_SPOT;
  b.cylinder('lab-petrol', [x, floor + 0.002, z], radius + 0.35, 0.004, DECOR);
  buildGallery(b);
  buildDirections(b);
}

function buildGallery(b: LevelBuilder) {
  const { x, z, height, stair } = GALLERY;
  const [west, east] = [x[0] + 0.02, x[1]];
  const [north, south] = z;
  const landing = west + stair.width;
  b.box(
    'lab-graphite',
    [(west + east) / 2, height - 0.09, (north + south) / 2],
    [east - west, 0.18, south - north],
  );
  const post = (px: number, pz: number, from: number, to: number) =>
    b.box('lab-graphite', [px, (from + to) / 2, pz], [0.1, to - from, 0.1]);
  for (const px of [landing + 0.1, (landing + east) / 2, east - 0.1])
    post(px, north + 0.1, 0, height - 0.18);
  // Barandilla: por delante y por el extremo.
  const rail = 1.05;
  const posts = 6;
  for (let i = 0; i <= posts; i++)
    post(
      landing + 0.07 + (i * (east - landing - 0.14)) / posts,
      north + 0.07,
      height,
      height + rail,
    );
  for (const pz of [(north + south) / 2, south - 0.1]) post(east - 0.07, pz, height, height + rail);
  for (const up of [0.5, rail + 0.03]) {
    b.box(
      'lab-safety',
      [(landing + east) / 2, height + up, north + 0.07],
      [east - landing, 0.06, 0.06],
    );
    b.box(
      'lab-safety',
      [east - 0.07, height + up, (north + 0.1 + south) / 2],
      [0.06, 0.06, south - north - 0.1],
    );
  }
  // La escalera, pegada al ventanal, y su pasamanos.
  const { width, steps, run } = stair;
  const rise = height / steps;
  for (let i = 0; i < steps; i++) {
    const high = (i + 1) * rise - (i === steps - 1 ? 0.002 : 0);
    b.box(
      'lab-petrol',
      [west + width / 2, high / 2, north - (steps - i - 0.5) * run],
      [width, high, run],
    );
  }
  const long = steps * run;
  for (let i = 0; i <= 3; i++) {
    const back = 0.15 + (i * (long - 0.3)) / 3;
    const foot = (Math.floor((long - back) / run) + 1) * rise;
    b.box('lab-graphite', [west + width - 0.05, foot + 0.48, north - back], [0.05, 0.96, 0.05]);
  }
  b.box(
    'lab-safety',
    [west + width - 0.05, height / 2 + 1.07, north - long / 2],
    [0.06, 0.06, Math.hypot(long, height)],
    { rotation: [-Math.atan2(height, long), 0, 0] },
  );
  b.sign({
    text: 'MIRADOR',
    subtitle: 'Las órbitas, desde arriba',
    position: [(landing + east) / 2, height - 0.5, north + 0.04],
    rotation: [0, Math.PI, 0],
    width: 2.4,
    height: 0.56,
  });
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
