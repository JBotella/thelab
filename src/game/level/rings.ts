import type { Vec3 } from '@/core/math';
import type { Ring, RingCourse } from '@/systems/vehicles/Rings';
import { ROAD } from './road';
import { type LevelBuilder } from './LevelBuilder';

/** m del centro a la cara de dentro: caben unas alas de 8 m con holgura. */
const RADIUS = 11;
/** m del centro a cada pata. */
const LEGS = 8;
/** Radio de los giros: sin forzar, a unos 120 km/h. */
const TURN = 190;
const [NEAR, FAR] = [ROAD.from + 430, ROAD.from + 780];
/** Sobre el campo, para no estorbar a quien despega de la carretera. */
const SIDE = ROAD.x + 110;
const FAR_SIDE = SIDE + 2 * TURN;

/** Aro en un giro: `turned` rad desde donde empieza, a la izquierda. */
const onTurn = (z: number, way: 1 | -1, turned: number, height: number): Ring => ({
  at: [SIDE + TURN - way * TURN * Math.cos(turned), height, z + way * TURN * Math.sin(turned)],
  way: [way * Math.sin(turned), 0, way * Math.cos(turned)],
});
const straight = (x: number, z: number, way: 1 | -1, height: number): Ring => ({
  at: [x, height, z],
  way: [0, 0, way],
});

/** Óvalo sobre el campo, al este de la carretera. */
export const RINGS: RingCourse = {
  radius: RADIUS,
  rings: [
    straight(SIDE, NEAR, 1, 18),
    straight(SIDE, FAR, 1, 24),
    onTurn(FAR, 1, Math.PI / 3, 30),
    onTurn(FAR, 1, (Math.PI * 2) / 3, 34),
    straight(FAR_SIDE, (NEAR + FAR) / 2, -1, 28),
    onTurn(NEAR, -1, Math.PI / 3, 24),
    onTurn(NEAR, -1, (Math.PI * 2) / 3, 20),
  ],
};

const isClose = ([ax, , az]: Vec3, x: number, z: number, reach: number) =>
  Math.hypot(ax - x, az - z) < reach;
/** Por aquí no cabe un árbol. */
export const isNearRing = (x: number, z: number) =>
  RINGS.rings.some(({ at }) => isClose(at, x, z, RADIUS + 10));

export function buildRings(b: LevelBuilder): void {
  RINGS.rings.forEach(({ at: [x, y, z], way }, i) => {
    const yaw = Math.atan2(way[0], way[2]);
    b.add(
      i === 0 ? 'lab-safety' : 'lab-line',
      { kind: 'tube', radius: RADIUS + 0.45, innerRadius: RADIUS, height: 0.7 },
      [x, y, z],
      // Tocarlo no rompe el vuelo: solo no cuenta.
      { rotation: [Math.PI / 2, 0, -yaw], solid: false },
    );
    // Dos patas, una a cada lado: por debajo se puede pasar.
    const foot = y - Math.sqrt((RADIUS + 0.3) ** 2 - LEGS ** 2);
    for (const side of [-LEGS, LEGS]) {
      b.cylinder('lab-graphite', [x + side * way[2], foot / 2, z - side * way[0]], 0.25, foot);
    }
    b.sign({
      text: `${i + 1}`,
      position: [x - way[0] * 0.1, y - RADIUS - 1.6, z - way[2] * 0.1],
      rotation: [0, yaw + Math.PI, 0],
      width: 2.6,
      height: 2.2,
    });
  });
}
