import type { Vec3 } from '@/core/math';

/** Dimensiones interiores de la zona diáfana de la nave, centrada en el origen. */
export const ROOM = { width: 24, depth: 16, height: 8 } as const;
export const HALF_W = ROOM.width / 2;
export const HALF_D = ROOM.depth / 2;
export const WALL = 0.3;

/** Todo el edificio, por dentro: la zona diáfana, los laboratorios al norte y el almacén al este. */
export const BUILDING = { west: -HALF_W, east: 19.3, north: -17.3, south: HALF_D } as const;

/** Hueco de la persiana en la pared sur. */
export const DOORWAY = { x: 4, width: 5, height: 4 } as const;

/** Departamento de la nave: una pared lo separa de la zona diáfana, y en ella está su puerta. */
export interface SideRoom {
  readonly name: string;
  /** Pared de la nave en la que está. */
  readonly wall: 'north' | 'east';
  /** Paredes oeste y este, por dentro. */
  readonly x: readonly [number, number];
  /** Paredes norte y sur, por dentro. */
  readonly z: readonly [number, number];
  /** Centro de su puerta, a lo largo de la pared. En la norte, entre dos pilares. */
  readonly door: number;
}

export const ROOM_HEIGHT = 4.4;
/** Suelo de la segunda planta, encima de los laboratorios y del almacén. */
export const UPPER_FLOOR = 4.7;
/** Bajo la nave: laboratorio de balística. Su techo es la losa de la nave. */
export const BASEMENT = {
  x: [BUILDING.west, HALF_W],
  z: [-HALF_D, 2],
  floor: -3.7,
  ceiling: -0.5,
} as const;
/**
 * Hueco de su escalera, debajo de la plataforma del altillo. Se entra por el norte: por el sur, la
 * otra escalera no dejaría sitio para la cabeza.
 */
export const STAIRWELL = { x: [BUILDING.west, BUILDING.west + 1.9], z: [-5.6, -0.4] } as const;
export const ROOM_DOOR = { width: 2.2, height: 2.5 } as const;

/** Paredes norte y sur de las salas del fondo. */
const BACK_ROOMS = [BUILDING.north, -HALF_D - WALL] as const;

/**
 * Al entrar por la persiana: el altillo a la izquierda; electrónica, química y física, enfrente; y
 * el almacén, a la derecha.
 */
export const ELECTRONICS = {
  name: 'ELECTRÓNICA',
  wall: 'north',
  x: [BUILDING.west, -2.1],
  z: BACK_ROOMS,
  door: -6,
} as const satisfies SideRoom;
export const CHEMISTRY = {
  name: 'QUÍMICA',
  wall: 'north',
  x: [-1.8, 5.8],
  z: BACK_ROOMS,
  door: 2,
} as const satisfies SideRoom;
export const PHYSICS = {
  name: 'FÍSICA',
  wall: 'north',
  x: [6.1, BUILDING.east],
  z: BACK_ROOMS,
  door: 10,
} as const satisfies SideRoom;
export const STORAGE = {
  name: 'ALMACÉN',
  wall: 'east',
  x: [HALF_W + WALL, BUILDING.east],
  z: [-HALF_D, HALF_D],
  door: -4.5,
} as const satisfies SideRoom;
export const SIDE_ROOMS: readonly SideRoom[] = [ELECTRONICS, CHEMISTRY, PHYSICS, STORAGE];

/**
 * La otra parte del sótano: debajo de los laboratorios, con los mismos tabiques. A las dos primeras
 * salas se entra por donde arriba; a la tercera, por delante de la segunda, porque en su sitio está la
 * cámara ignífuga. Ese paso es un rincón del sótano, sin pared ni puerta: `open`, sus x. `inner`: z del
 * centro de la puerta de la tercera. `hall`: el tabique que separa el paso de la segunda.
 */
export const CELLAR = {
  x: [BUILDING.west, BUILDING.east],
  z: BACK_ROOMS,
  rooms: [ELECTRONICS, CHEMISTRY, PHYSICS],
  doors: [ELECTRONICS.door, CHEMISTRY.door],
  open: [CHEMISTRY.x[0], 5.1],
  inner: -9.55,
  hall: [-10.95, -10.75],
} as const;

/** Centro del suelo de una sala. */
export const roomCenter = ({ x, z }: SideRoom): Vec3 => [(x[0] + x[1]) / 2, 0, (z[0] + z[1]) / 2];

/** Punto delante de su puerta, a `inwards` metros de la nave hacia la sala; negativo, en la nave. */
export const atDoor = ({ wall, door }: SideRoom, inwards: number, y = 0): Vec3 =>
  wall === 'north' ? [door, y, -HALF_D - inwards] : [HALF_W + inwards, y, door];

/** Patio, delante de la persiana. A la derecha, el campo de energías renovables. */
export const YARD = { left: -26, right: 38, from: HALF_D + 0.5, to: 38.5 } as const;
export const YARD_CENTER_X = (YARD.left + YARD.right) / 2;
/**
 * Planetario, al otro lado de la valla. `spring`: donde acaba la pared y empieza la cúpula, a la
 * altura del horizonte. La puerta mira al patio.
 */
export const DOME = { x: -34, z: 18, radius: 6, wall: 0.25, spring: 2.2 } as const;
/** m de ancho del camino que rodea la nave, y hasta dónde llega. */
export const PATH = 10;
export const PATH_EDGE = {
  west: BUILDING.west - WALL - PATH,
  east: BUILDING.east + WALL + PATH,
  north: BUILDING.north - WALL - PATH,
} as const;
/**
 * «Grandes ensayos»: otra nave, al oeste, para lo que no cabe en el laboratorio. Medidas por dentro.
 * Su puerta mira al este, al camino que rodea la nave.
 */
export const ANNEX = {
  x: [-47, -27],
  z: [-46, -6],
  height: 9,
  door: { z: -18, width: 5, height: 4.2 },
} as const;
/**
 * «Campos y partículas»: al norte, al otro lado del camino. Una sala central alta y, a cada lado, un
 * ala baja con dos salas; las del oeste son las que se dejan a oscuras. Medidas por dentro.
 */
export const FIELDS = {
  x: [-15, 17],
  z: [-53, -33],
  /** x de la sala central. */
  hall: [-6, 8],
  /** z del tabique entre la sala del norte y la del sur de cada ala. */
  split: -43,
  height: 9,
  low: 4,
  door: { x: 1, width: 5, height: 4.2 },
  /** z de las puertas de las salas. */
  doors: { north: -44.8, south: -40.6 },
} as const;
/**
 * Astronomía, entre «Grandes ensayos» y el planetario. Medidas por dentro; su puerta mira al este. Es
 * alta para poder saltar dentro como en la Luna.
 */
export const OBSERVATORY = {
  x: [-44.5, -27.6],
  z: [-4.8, 10.8],
  height: 9,
  door: { z: 1.7, width: 3.4, height: 3 },
} as const;
/**
 * El recinto: una sola valla alrededor de todo. Por dentro, pegada a ella, la carretera: su eje en
 * cada lado, y m de ancho.
 */
export const COMPOUND = { west: -57, east: 48.6, north: -63.4, south: 48 } as const;
export const LOOP = { west: -52.3, east: 44.2, north: -58.7, south: 42.25, width: 7.5 } as const;
/**
 * La nave del túnel de viento, fuera del recinto y junto al camino de las vías. Medidas por dentro; se
 * entra por el norte, al lado de la toma de aire. `vent`: por donde entra y sale el aire.
 */
export const TUNNEL_HALL = {
  x: [-9.4, 3],
  z: [60.6, 84],
  height: 5.2,
  door: { x: 0, width: 4, height: 3.4 },
  vent: { x: -6, width: 4.6, height: 3.5 },
} as const;
/** Sitio despejado para placas y aspas. */
export const ENERGY_FIELD = { x: 28, z: 23, width: 16, depth: 26 } as const;
/** De donde cuelga la manga de viento, en una esquina de esa zona. */
export const WINDSOCK = [35.2, 4.8, 10.8] as const;
