import type { Vec3 } from '@/core/math';
import type { LevelBuilder, PieceOptions } from './LevelBuilder';

/** Medidas de todas las escaleras: ancho de los peldaños, y m del centro a cada zanca. */
export const STAIR = { width: 1.5, side: 0.78 } as const;

/** Tramo recto a lo largo de Z. El peldaño de arriba enrasa con el suelo al que llega. */
export function buildFlight(
  b: LevelBuilder,
  {
    x,
    top,
    bottom,
    start,
    steps,
    run,
    down,
    rails,
  }: {
    readonly x: number;
    readonly top: number;
    readonly bottom: number;
    /** z en la que acaba el suelo de arriba, y hacia dónde baja: 1, +Z; −1, −Z. */
    readonly start: number;
    readonly steps: number;
    readonly run: number;
    readonly down: 1 | -1;
    /** Lados con pasamanos. */
    readonly rails: readonly (1 | -1)[];
  },
): void {
  const { width, side } = STAIR;
  const rise = (top - bottom) / steps;
  for (let i = 0; i < steps; i++) {
    const z = start + down * (run / 2 + i * run);
    // Cada peldaño se mete bajo el anterior; el primero empieza donde acaba el suelo.
    const tuck = i === 0 ? 0 : 0.03;
    b.box('steel', [x, top - 0.03 - i * rise, z - (down * tuck) / 2], [width, 0.06, run + tuck]);
  }
  const [climb, total] = [(steps - 1) * rise, (steps - 1) * run];
  const beam = Math.hypot(climb, total) + 0.2;
  const slope: PieceOptions = { rotation: [down * Math.atan2(climb, total), 0, 0] };
  const [y, z] = [top - climb / 2, start + down * (run / 2 + total / 2)];
  for (const way of [-1, 1]) {
    b.box('lab-graphite', [x + way * side, y - 0.1, z], [0.06, 0.26, beam], slope);
  }
  for (const way of rails) {
    b.box('lab-safety', [x + way * side, y + 0.95, z], [0.05, 0.05, beam], slope);
    for (let i = 0; i < steps; i += 4) {
      const position: Vec3 = [
        x + way * side,
        top - i * rise + 0.45,
        start + down * (0.15 + i * run),
      ];
      b.cylinder('lab-safety', position, 0.02, 1);
    }
  }
}
