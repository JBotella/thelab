import type { Vec3 } from '@/core/math';
import type { MaterialId } from '@/materials/catalog';
import { TUNNEL_HALL, WALL } from './dimensions';
import { ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';
import { exitLight, lightSwitch } from './switches';
import type { TunnelCommand } from './types';

/** Túnel de viento, en su nave, junto al camino de las vías. El aire corre hacia +Z, por dentro de esta caja. */
export const TUNNEL = {
  x: -6,
  from: 66,
  to: 80,
  /** La mitad de su ancho, y las alturas de la balanza y del techo. */
  half: 1.9,
  floor: 0.12,
  top: 3.12,
  /** El ventilador: dónde está, y su radio. */
  fan: { z: 64.4, y: 1.62, radius: 1.45 },
} as const;
const [WEST, EAST] = TUNNEL_HALL.x;
const [NORTH, SOUTH] = TUNNEL_HALL.z;
/** Donde se pone lo que se prueba. */
export const TUNNEL_SPOT = { z: 69.6, y: 1.55 } as const;
const CONSOLE = { x: -2.2, z: 76.6 } as const;

export const isInTunnel = ([x, y, z]: Vec3) =>
  Math.abs(x - TUNNEL.x) < TUNNEL.half &&
  y > 0 &&
  y < TUNNEL.top &&
  z > TUNNEL.from &&
  z < TUNNEL.to;

/** Por aquí no cabe un árbol. */
export const isNearTunnel = (x: number, z: number) =>
  x > WEST - 5 && x < EAST + 5 && z > NORTH - 4 && z < SOUTH + 8;
/** Dentro, o asomado a un ventanal. */
export const watchesTunnel = ([x, , z]: Vec3) =>
  x > WEST && x < EAST + 3 && z > NORTH - 2 && z < SOUTH;

const BUTTONS: readonly (readonly [TunnelCommand, string, string])[] = [
  ['power', 'VIENTO', 'Encender o apagar el ventilador'],
  ['slower', '−20 km/h', 'Menos viento'],
  ['faster', '+20 km/h', 'Más viento'],
  ['model', 'MODELO', 'Cambiar lo que se prueba'],
  ['down', '−5°', 'Bajar el morro'],
  ['up', '+5°', 'Levantar el morro'],
  ['smoke', 'HUMO', 'Poner o quitar el humo'],
  ['settings', 'AJUSTES', 'Ajustarlo a tu gusto'],
];

/** La nave: cerrada, con ventanal al este y rejillas por donde entra y sale el aire. */
function buildHall(b: LevelBuilder): void {
  const { height, door, vent } = TUNNEL_HALL;
  const between = (material: MaterialId, from: Vec3, to: Vec3, options = {}) =>
    b.box(
      material,
      [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
      [to[0] - from[0], to[1] - from[1], to[2] - from[2]],
      options,
    );
  const wall = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1: number = height) =>
    between('lab-wall', [x0, y0, z0], [x1, y1, z1]);
  const [west, east, north, south] = [WEST - WALL, EAST + WALL, NORTH - WALL, SOUTH + WALL];
  between('lab-floor', [west - 0.1, -0.5, north - 0.1], [east + 0.1, 0, south + 0.1]);
  // Hasta el camino de las vías.
  between(
    'lab-asphalt',
    [door.x - door.width / 2 - 0.3, -0.5, 58],
    [door.x + door.width / 2 + 0.3, 0, north - 0.1],
  );
  wall(west, WEST, north, south);
  const [in0, in1] = [vent.x - vent.width / 2, vent.x + vent.width / 2];
  const [d0, d1] = [door.x - door.width / 2, door.x + door.width / 2];
  wall(WEST, in0, north, NORTH);
  wall(in0, in1, north, NORTH, vent.height);
  wall(in1, d0, north, NORTH);
  wall(d0, d1, north, NORTH, door.height);
  wall(d1, east, north, NORTH);
  wall(WEST, in0, SOUTH, south);
  wall(in0, in1, SOUTH, south, vent.height);
  wall(in1, east, SOUTH, south);
  // Lamas: pasa el aire y no la lluvia. Macizas, que por ahí no se entra.
  for (const z of [NORTH - WALL / 2, SOUTH + WALL / 2])
    for (let i = 0; i < 10; i++)
      b.box('lab-graphite', [vent.x, 0.18 + i * 0.35, z], [vent.width, 0.03, 0.3], {
        rotation: [z < (NORTH + SOUTH) / 2 ? -0.6 : 0.6, 0, 0],
      });
  // El ventanal, del alto de quien mira.
  const [sill, top] = [1, 3.6];
  const pane = EAST + WALL / 2;
  wall(EAST, east, NORTH, SOUTH, 0, sill);
  wall(EAST, east, NORTH, SOUTH, top);
  between(
    'glass',
    [pane - 0.03, sill - 0.02, NORTH - 0.02],
    [pane + 0.03, top + 0.02, SOUTH + 0.02],
  );
  for (let z = NORTH + 2.34; z < SOUTH - 1; z += 2.34)
    b.box('lab-graphite', [pane, (sill + top) / 2, z], [0.16, top - sill, 0.08]);
  for (const side of [-1, 1])
    b.box(
      'lab-safety',
      [door.x + side * (door.width / 2 - 0.04), door.height / 2, NORTH - WALL / 2],
      [0.14, door.height, WALL + 0.16],
    );
  b.box(
    'lab-safety',
    [door.x, door.height - 0.06, NORTH - WALL / 2],
    [door.width - 0.22, 0.14, WALL + 0.14],
  );
  between(
    'lab-graphite',
    [west - 0.4, height, north - 0.5],
    [east + 0.4, height + 0.3, south + 0.4],
  );
  // Cerchas y luminarias.
  for (let z = NORTH + 3.9; z < SOUTH; z += 3.9) {
    b.box('lab-graphite', [(WEST + EAST) / 2, height - 0.13, z], [EAST - WEST - 0.04, 0.24, 0.16]);
    for (const x of [-7.6, -3.2, 1.2]) {
      b.box('lab-graphite', [x, height - 0.34, z - 1.95], [0.28, 0.1, 2.5], DECOR);
      b.box('lab-lamp', [x, height - 0.405, z - 1.95], [0.18, 0.04, 2.4], DECOR);
    }
  }
  const beside = door.x - door.width / 2 - 0.35;
  lightSwitch(b, 'tunnel', [beside, 1.5, north], [0, 0, -1]);
  lightSwitch(b, 'tunnel', [beside, 1.5, NORTH], [0, 0, 1]);
  exitLight(b, [door.x, door.height + 0.25, NORTH + 0.03], true);
  b.sign({
    text: 'TÚNEL DE VIENTO',
    subtitle: 'Cuánto frena y cuánto sostiene el aire',
    position: [-2.6, height - 0.72, north - 0.09],
    rotation: [0, Math.PI, 0],
    width: 5.6,
    height: 1.1,
  });
  // Para verlo desde la carretera.
  b.sign({
    text: 'TÚNEL DE VIENTO',
    position: [west - 0.09, 3.4, (NORTH + SOUTH) / 2],
    rotation: [0, -Math.PI / 2, 0],
    width: 8,
    height: 1.4,
  });
  [
    ['F = ½ · ρ · v² · A · C', 'Al doble de viento, cuatro veces más freno'],
    ['C: depende de la forma', 'Una bola, 0,47; un cubo, 1,05'],
  ].forEach(([text, subtitle], i) =>
    b.sign({
      text: text!,
      subtitle: subtitle!,
      position: [WEST + 0.06, 4.15, 68.5 + i * 5],
      rotation: [0, Math.PI / 2, 0],
      width: 3.6,
      height: 0.8,
    }),
  );
}

export function buildWindTunnel(b: LevelBuilder): void {
  const { x, from, to, half, top, floor, fan } = TUNNEL;
  buildHall(b);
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
}
