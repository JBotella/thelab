import type { Vec3 } from '@/core/math';
import { ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';
import type { TunnelCommand } from './types';

/** Túnel de viento, junto al camino de las vías. El aire corre hacia +Z, por dentro de esta caja. */
export const TUNNEL = {
  x: -6,
  from: 66,
  to: 73.5,
  /** La mitad de su ancho, y las alturas de la balanza y del techo. */
  half: 1.9,
  floor: 0.12,
  top: 3.12,
  /** El ventilador: dónde está, y su radio. */
  fan: { z: 64.4, y: 1.62, radius: 1.45 },
} as const;
/** Donde se pone lo que se prueba. */
export const TUNNEL_SPOT = { z: 68.6, y: 1.55 } as const;
const CONSOLE = { x: -2.2, z: 75.8 } as const;

export const isInTunnel = ([x, y, z]: Vec3) =>
  Math.abs(x - TUNNEL.x) < TUNNEL.half &&
  y > 0 &&
  y < TUNNEL.top &&
  z > TUNNEL.from &&
  z < TUNNEL.to;

/** Por aquí no cabe un árbol. */
export const isNearTunnel = (x: number, z: number) =>
  Math.abs(x - TUNNEL.x) < 9 && z > TUNNEL.from - 8 && z < TUNNEL.to + 8;
export const watchesTunnel = ([x, , z]: Vec3) =>
  Math.abs(x - TUNNEL.x) < 12 && z > TUNNEL.from - 8 && z < TUNNEL.to + 9;

const BUTTONS: readonly (readonly [TunnelCommand, string, string])[] = [
  ['power', 'VIENTO', 'Encender o apagar el ventilador'],
  ['slower', '−20 km/h', 'Menos viento'],
  ['faster', '+20 km/h', 'Más viento'],
  ['model', 'MODELO', 'Cambiar lo que se prueba'],
  ['down', '−5°', 'Bajar el morro'],
  ['up', '+5°', 'Levantar el morro'],
  ['smoke', 'HUMO', 'Poner o quitar el humo'],
];

export function buildWindTunnel(b: LevelBuilder): void {
  const { x, from, to, half, top, floor, fan } = TUNNEL;
  b.box('lab-asphalt', [x + 0.6, -0.25, (from + to) / 2 + 0.6], [10, 0.5, 17]);
  // Hasta el camino de las vías.
  b.box('lab-asphalt', [x + 3.6, -0.25, 59.925], [3.2, 0.5, 3.85]);
  const middle = (from + to) / 2;
  // La balanza.
  b.box('aluminium', [x, floor / 2, middle], [half * 2 - 0.3, floor, to - from - 0.4]);
  // La boca por la que sale el aire, y el embudo que lo recoge.
  const frame = (z: number, long: number) => {
    const [wide, tall] = [half + 0.12, top + 0.12];
    for (const side of [-1, 1])
      b.box('lab-petrol', [x + side * wide, tall / 2, z], [0.24, tall, long]);
    b.box('lab-petrol', [x, tall + 0.12, z], [wide * 2 + 0.24, 0.24, long]);
    b.box('lab-petrol', [x, 0.05, z], [wide * 2, 0.1, long]);
  };
  frame(fan.z + 0.2, 2.6);
  frame(to + 0.5, 0.8);
  for (const z of [fan.z - 0.9, to + 0.86]) {
    // Rejilla.
    for (let i = -3; i <= 3; i++)
      b.box('lab-graphite', [x + i * 0.52, top / 2, z], [0.03, top, 0.03], DECOR);
    for (let i = 1; i < 6; i++)
      b.box('lab-graphite', [x, (i * top) / 6, z], [half * 2, 0.03, 0.03], DECOR);
  }
  b.cylinder('lab-graphite', [x, fan.y, fan.z - 0.3], 0.2, 0.7, { ...ALONG_Z, ...DECOR });
  // Oscuro por detrás, para que se vea el humo: por delante se mira y se ponen las cosas.
  b.box('lab-graphite', [x - half - 0.03, top / 2, middle], [0.04, top, to - from - 0.7]);
  for (const z of [from + 0.32, to + 0.06])
    b.box('lab-safety', [x + half + 0.05, 0.004, z - 0.05], [0.8, 0.008, 0.1], DECOR);

  const wide = BUTTONS.length * 0.5;
  for (const side of [-1, 1])
    b.box('lab-graphite', [CONSOLE.x, 0.5, CONSOLE.z + side * 1.2], [0.12, 1, 0.12]);
  b.box('lab-graphite', [CONSOLE.x, 1.2, CONSOLE.z], [0.16, 0.44, wide]);
  BUTTONS.forEach(([command, text, action], i) => {
    const at = CONSOLE.z - (i - (BUTTONS.length - 1) / 2) * 0.5;
    b.box(
      command === 'power' ? 'lab-red' : 'lab-safety',
      [CONSOLE.x + 0.1, 1.12, at],
      [0.05, 0.14, 0.2],
      DECOR,
    );
    b.sign({
      text,
      position: [CONSOLE.x + 0.086, 1.32, at],
      rotation: [0, Math.PI / 2, 0],
      width: 0.42,
      height: 0.12,
    });
    b.stations.push({
      kind: 'tunnel',
      command,
      action,
      bounds: {
        min: [CONSOLE.x - 0.1, 0.98, at - 0.25],
        max: [CONSOLE.x + 0.15, 1.44, at + 0.25],
      },
    });
  });
  b.sign({
    text: 'TÚNEL DE VIENTO',
    position: [x + half + 0.26, top + 0.12, fan.z + 0.2],
    rotation: [0, Math.PI / 2, 0],
    width: 2.4,
    height: 0.4,
  });
  // Para verlo desde la carretera.
  b.sign({
    text: 'TÚNEL DE VIENTO',
    position: [x, top + 0.62, fan.z - 1.06],
    rotation: [0, Math.PI, 0],
    width: 3.4,
    height: 0.62,
  });
}
