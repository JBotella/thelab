import type { Vec3 } from '@/core/math';
import { SPAN } from '@/systems/structures/bridges';
import { ANNEX } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { rigConsole } from './rigConsole';

/** El banco de puentes de «Grandes ensayos»: el centro del tablero, entre dos estribos. */
export const BRIDGE = { x: -41.3, y: 2.6, z: -26, wide: 1.3 } as const;

export const watchesBridge = ([x, y, z]: Vec3): boolean =>
  y < ANNEX.height && x > ANNEX.x[0] && x < -33 && z > -31.2 && z <= -23.4;

export function buildBridge(b: LevelBuilder): void {
  const { x, y, z, wide } = BRIDGE;
  for (const side of [-1, 1]) {
    const at = x + side * (SPAN / 2 + 0.35);
    b.box('concrete', [at, (y - 0.12) / 2, z], [0.9, y - 0.12, wide + 0.7]);
    b.box('steel', [x + side * (SPAN / 2), y - 0.08, z], [0.16, 0.06, wide + 0.3], DECOR);
  }
  // Donde caen las pesas.
  b.box('lab-graphite', [x, 0.006, z], [SPAN - 0.3, 0.01, wide + 1.2], DECOR);
  for (const way of [-1, 1])
    b.box('lab-safety', [x, 0.006, z + way * (wide / 2 + 0.75)], [SPAN - 0.3, 0.012, 0.1], DECOR);
  rigConsole(b, 'bridge', [x + 3, 0, z - 1.9], 'north', [
    ['CARGAR', 'load', 'Empezar a cargar el puente, o parar'],
    ['PUENTE', 'design', 'Cambiar de viga a celosía o a arco'],
    ['MATERIAL', 'stuff', 'Cambiar de qué está hecho'],
    ['REPARTO', 'spread', 'Cargarlo en el centro o por igual'],
    ['NUEVO', 'renew', 'Poner otro igual, sin estrenar'],
  ]);
  b.sign({
    text: 'PUENTE HASTA LA ROTURA',
    subtitle: 'Los tres pesan lo mismo',
    position: [ANNEX.x[0] + 0.05, 5, z],
    rotation: [0, Math.PI / 2, 0],
    width: 4,
    height: 0.9,
  });
}
