import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { YARD } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';

/**
 * Telescopio, en su plataforma al sur del planetario: así la cúpula solo tapa un poco del norte.
 * `floor`: la altura a la que se está. `pivot`: donde gira el tubo, desde ese suelo.
 */
export const TELESCOPE = { x: -34, z: 33.5, floor: 2, pivot: 1.55 } as const;
/** Medio lado de la plataforma, y medio ancho de su escalera. */
const DECK = 3;
const STAIR = { half: 0.95, steps: 10, run: 0.3 } as const;
const RISE = TELESCOPE.floor / STAIR.steps;
/** Donde empieza a subir la escalera. */
const FOOT = TELESCOPE.x + DECK + (STAIR.steps - 1) * STAIR.run;

/** Hueco de la valla del patio, en z, y dónde se juntan la valla del paso y la escalera. */
export const TELESCOPE_GATE = {
  from: TELESCOPE.z - STAIR.half - 0.1,
  to: TELESCOPE.z + STAIR.half + 0.1,
  foot: FOOT,
} as const;

function buildDeck(b: LevelBuilder) {
  const { x, z, floor } = TELESCOPE;
  const side = DECK * 2;
  b.box('concrete', [x, floor / 2 - 0.05, z], [side, floor - 0.1, side]);
  b.box('lab-graphite', [x, floor - 0.05, z], [side + 0.1, 0.1, side + 0.1]);
  // Barandilla, con el hueco de la escalera.
  const rail = (from: readonly [number, number], to: readonly [number, number]) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const alongX = from[1] === to[1];
    const [cx, cz] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const size = (thick: number): Vec3 =>
      alongX ? [length, thick, thick] : [thick, thick, length];
    b.box('lab-safety', [cx, floor + 1.05, cz], size(0.06));
    b.box('lab-graphite', [cx, floor + 0.55, cz], size(0.035));
    const posts = Math.max(1, Math.round(length / 1.5));
    for (let i = 0; i <= posts; i++) {
      const at = i / posts;
      const [px, pz] = [from[0] + (to[0] - from[0]) * at, from[1] + (to[1] - from[1]) * at];
      b.box('lab-graphite', [px, floor + 0.505, pz], [0.05, 1.01, 0.05]);
    }
  };
  const edge = DECK - 0.05;
  const [west, east, north, south] = [x - edge, x + edge, z - edge, z + edge];
  rail([west, north], [east, north]);
  rail([west, south], [east, south]);
  rail([west, north], [west, south]);
  rail([east, north], [east, z - STAIR.half - 0.03]);
  rail([east, z + STAIR.half + 0.03], [east, south]);
}

function buildSteps(b: LevelBuilder) {
  const { x, z, floor } = TELESCOPE;
  const top = x + DECK;
  for (let i = 1; i < STAIR.steps; i++) {
    const height = floor - i * RISE;
    const at = top + (i - 0.5) * STAIR.run;
    b.box('concrete', [at, height / 2, z], [STAIR.run, height, STAIR.half * 2]);
    b.box(
      'lab-safety',
      [at + STAIR.run / 2 - 0.03, height + 0.003, z],
      [0.05, 0.008, STAIR.half * 2 - 0.02],
      DECOR,
    );
  }
  const long = Math.hypot(FOOT - top, floor);
  const slope = -Math.atan2(floor, FOOT - top);
  for (const way of [-1, 1]) {
    const side = z + way * (STAIR.half + 0.03);
    b.box('lab-safety', [(top + FOOT) / 2, floor / 2 + 1.05, side], [long, 0.06, 0.06], {
      rotation: [0, 0, slope],
    });
    for (const part of [0.33, 0.67, 1]) {
      const [px, ground] = [top + (FOOT - top) * part, floor * (1 - part)];
      b.box('lab-graphite', [px, ground + 0.5, side], [0.05, 1, 0.05]);
    }
  }
  // Del patio a la escalera.
  const wide = STAIR.half * 2 + 0.3;
  b.box('lab-asphalt', [(FOOT + YARD.left) / 2, -0.25, z], [YARD.left - FOOT, 0.5, wide]);
}

/** Lo que no se mueve. El tubo lo dibuja la vista, que lo apunta. */
export function buildTelescope(b: LevelBuilder): void {
  const { x, z, floor, pivot } = TELESCOPE;
  buildDeck(b);
  buildSteps(b);
  b.cylinder('lab-graphite', [x, floor + 0.35, z], 0.3, 0.7);
  b.cylinder('lab-petrol', [x, floor + 0.73, z], 0.42, 0.08, DECOR);
  b.stations.push({
    kind: 'telescope',
    action: 'Mirar por el telescopio',
    bounds: {
      min: [x - 0.6, floor + 0.05, z - 0.6],
      max: [x + 0.6, floor + pivot + 0.6, z + 0.6],
    },
  });
  // Arco sobre el paso, de cara al patio.
  const arch = YARD.left + 0.2;
  const { from, to } = TELESCOPE_GATE;
  for (const side of [from, to]) b.box('lab-graphite', [arch, 1.6, side], [0.12, 3.2, 0.12]);
  b.cylinder('lab-graphite', [arch, 3.2, z], 0.05, to - from + 0.12, {
    rotation: [Math.PI / 2, 0, 0],
  });
  b.sign({
    text: 'TELESCOPIO',
    subtitle: 'La Luna, los planetas y lo más lejano',
    position: [arch + 0.12, 2.8, z],
    rotation: [0, Math.PI / 2, 0],
    width: 2.4,
    height: 0.65,
  });
}

/** Por donde puede ir la cámara: encima de la plataforma, y por la escalera. */
export const telescopeZones = (margin: number): Bounds[] => {
  const { x, z, floor } = TELESCOPE;
  return [
    {
      min: [x - DECK + margin, floor + margin, z - DECK + margin],
      max: [x + DECK - margin, 12, z + DECK - margin],
    },
    {
      min: [x + DECK - 1, floor + margin, z - STAIR.half + margin],
      max: [YARD.left + 1, 12, z + STAIR.half - margin],
    },
  ];
};

/** Alrededor no hay árboles: taparían el horizonte. */
export const isNearTelescope = (x: number, z: number) =>
  Math.hypot(x - TELESCOPE.x, z - TELESCOPE.z) < 18;
