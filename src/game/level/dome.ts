import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { DOME, YARD } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { boundsAround, exitLight, lightSwitch, plate } from './switches';
import type { Station } from './types';

/** Tramos de la pared. En cada puerta faltan tres. */
const SEGMENTS = 36;
const STEP = (Math.PI * 2) / SEGMENTS;
const isDoor = (i: number) =>
  DOME_DOORS.some((angle) => Math.cos(i * STEP - angle) > Math.cos(1.5 * STEP));
/** Puertas correderas, por dentro de la pared: hacia dónde miran, en radianes de +X a +Z. */
/** La de la calle, y la del norte, que da a Astronomía. */
export const DOME_DOORS: readonly number[] = [0, -Math.PI / 2];
export const ROUND_DOOR = {
  radius: DOME.radius - 0.17,
  // Tapa también la junta con la cúpula: no entra ni una rendija de luz.
  height: DOME.spring + 0.03,
  thickness: 0.05,
  panels: 3,
  step: (11.4 * Math.PI) / 180,
} as const;
/** Hiladas de la cúpula. */
const COURSES = 10;
const TOP_ANGLE = (88 * Math.PI) / 180;
/** Medio ancho del paso desde el patio. */
const PASSAGE = 1.7;

/** Un punto a esa distancia del eje. Ángulo 0: hacia la puerta. */
const around = (radius: number, angle: number, y: number): Vec3 => [
  DOME.x + radius * Math.cos(angle),
  y,
  DOME.z + radius * Math.sin(angle),
];

const COMMANDS = [
  { command: 'pace', action: 'Acelerar la noche', text: 'TIEMPO' },
  { command: 'figures', action: 'Constelaciones', text: 'FIGURAS' },
  { command: 'now', action: 'Ver el cielo de ahora mismo', text: 'AHORA' },
] as const;

/** Bajo los botones: dónde y cuándo. Al usarla se cambian. Lo que pone lo dibuja la vista. */
export const DOME_SCREEN = {
  position: [DOME.x + 2.6 + 0.15 + 0.062, 0.66, DOME.z + 0.31] as Vec3,
  width: 1.58,
  height: 0.38,
} as const;

function buildConsole(b: LevelBuilder) {
  const [x, height, width] = [DOME.x + 2.6, 1.4, 2.6];
  b.box('lab-graphite', [x, height / 2, DOME.z], [0.3, height, width]);
  const face = x + 0.15;
  const at = (i: number): Vec3 => [face, 1.12, DOME.z + 0.93 - i * 0.62];
  COMMANDS.forEach(({ command, action, text }, i) => {
    const station: Station = {
      kind: 'planetarium',
      command,
      action,
      bounds: boundsAround(at(i), 0.42, [1, 0, 0]),
    };
    plate(b, at(i), [1, 0, 0], 0.42, station);
    b.sign({
      text,
      position: [face + 0.08, 1.31, at(i)[2]],
      rotation: [0, Math.PI / 2, 0],
      width: 0.42,
      height: 0.12,
    });
  });
  const { position, width: wide, height: high } = DOME_SCREEN;
  const middle = face + 0.025;
  b.box('lab-white', [middle, position[1], position[2]], [0.05, high + 0.08, wide + 0.08], DECOR);
  b.box('lab-screen', [face + 0.054, position[1], position[2]], [0.01, high, wide], DECOR);
  const [, y, z] = position;
  b.stations.push({
    kind: 'planetarium',
    command: 'panel',
    action: 'Elegir fecha, hora y lugar, o buscar un astro',
    bounds: {
      min: [face - 0.05, y - high / 2 - 0.04, z - wide / 2 - 0.04],
      max: [face + 0.12, y + high / 2 + 0.04, z + wide / 2 + 0.04],
    },
  });
  lightSwitch(b, 'dome', at(3), [1, 0, 0]);
}

/** Un poste con el botón de la puerta, a cada lado de la pared. */
function buildDoorPosts(b: LevelBuilder) {
  DOME_DOORS.forEach((angle, door) => {
    for (const [away, aside, way] of [
      [DOME.radius - 0.75, -0.36, -1],
      [DOME.radius + DOME.wall + 0.9, -0.2, 1],
    ] as const) {
      // Por fuera de la del norte está Astronomía, que tiene el botón en su pared.
      if (door > 0 && way > 0) continue;
      const [x, , z] = around(away, angle + aside, 0);
      const out: Vec3 = [Math.round(Math.cos(angle)) * way, 0, Math.round(Math.sin(angle)) * way];
      b.box('lab-graphite', [x, 0.66, z], [0.14, 1.3, 0.14]);
      const at: Vec3 = [x + out[0] * 0.07, 1.16, z + out[2] * 0.07];
      plate(b, at, out, 0.26, {
        kind: 'domeDoor',
        door,
        action: 'la puerta del planetario',
        bounds: boundsAround(at, 0.26, out),
      });
    }
  });
}

/** Planetario: un edificio redondo al oeste del patio. El cielo de dentro lo dibuja la vista. */
export function buildDome(b: LevelBuilder): void {
  const { x, z, radius, wall, spring } = DOME;
  const outer = radius + wall;
  b.cylinder('lab-petrol', [x, -0.24, z], outer, 0.5);
  // El paso desde el patio, con su valla.
  const end = x + outer - 0.35;
  b.box(
    'lab-asphalt',
    [(end + YARD.left) / 2, -0.25, z],
    [YARD.left - end, 0.5, PASSAGE * 2 + 0.4],
  );

  const width = 2 * outer * Math.tan(STEP / 2);
  for (let i = 0; i < SEGMENTS; i++) {
    if (isDoor(i)) continue;
    const rotation: Vec3 = [0, -i * STEP, 0];
    b.box('lab-white', around(radius + wall / 2, i * STEP, spring / 2), [wall, spring, width], {
      rotation,
    });
    b.box('lab-lamp', around(radius - 0.06, i * STEP, spring - 0.12), [0.08, 0.05, width - 0.1], {
      rotation,
      solid: false,
    });
  }
  const rings = Array.from({ length: COURSES + 1 }, (_, i) => {
    const angle = (i / COURSES) * TOP_ANGLE;
    return {
      y: spring + outer * Math.sin(angle),
      inner: radius * Math.cos(angle),
      outer: outer * Math.cos(angle),
    };
  });
  b.add('lab-white', { kind: 'shell', rings }, [x, 0, z]);
  b.cylinder('lab-safety', [x, spring + outer, z], 0.35, 0.12);

  // Asientos en corro, dejando paso desde la puerta, y el proyector en medio.
  for (let i = 0; i < 12; i++) {
    const angle = ((i + 0.5) / 12) * Math.PI * 2;
    // Por delante de la de la calle hay más sitio: está el pupitre.
    if (Math.cos(angle) > 0.6 || Math.sin(angle) < -0.9) continue;
    const rotation: Vec3 = [0, -angle, 0];
    b.box('lab-petrol', around(4.3, angle, 0.22), [0.55, 0.42, 1.7], { rotation });
    b.box('lab-graphite', around(4.62, angle, 0.5), [0.1, 0.98, 1.7], { rotation });
  }
  b.cylinder('lab-graphite', [x, 0.45, z], 0.16, 0.9);
  b.add('lab-graphite', { kind: 'sphere', radius: 0.34 }, [x, 1.1, z]);
  buildConsole(b);
  buildDoorPosts(b);
  exitLight(b, [x + radius - 0.12, spring + 0.12, z], false);

  b.sign({
    text: 'PLANETARIO',
    position: [x + outer + 0.12, spring + 0.32, z],
    rotation: [0, Math.PI / 2, 0],
    width: 3,
    height: 0.52,
  });
}

/** Por dónde puede ir la cámara: cajas que caben en el círculo, y el paso desde el patio. */
export const domeZones = (margin: number): Bounds[] => {
  const { x, z, radius } = DOME;
  const box = (dx: number, dz: number, top: number): Bounds => ({
    min: [x - dx, margin, z - dz],
    max: [x + dx, top, z + dz],
  });
  return [
    box(5.5, 1.7, 2.5),
    box(4, 4, 2.7),
    box(1.7, 5.5, 2.5),
    box(3, 3, 6),
    {
      min: [x + radius - 1, margin, z - PASSAGE + margin],
      max: [YARD.left + 1, 2, z + PASSAGE - margin],
    },
  ];
};

/** Al lado del proyector, mirando al sur y hacia arriba. */
export const DOME_SPOT = {
  position: [DOME.x, 0.05, DOME.z - 1.2] as Vec3,
  yaw: Math.PI,
  pitch: 0.65,
};
