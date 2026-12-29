import type { Vec3 } from '@/core/math';
import { RAIL, RAIL_END, SLED_START } from '@/entities/mechanics/sled';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { ROAD } from './road';

const { x: X, from: FROM, length: LENGTH, top: TOP, gauge: GAUGE, braking: BRAKING } = RAIL;
const PIECE = 100;
/** Camino desde la carretera, y el andén junto a la salida. */
const WAY = { from: 54, to: 58, edge: ROAD.x + ROAD.width / 2 } as const;
const PLATFORM = { west: X - 4, east: X - 1.15, to: 72 } as const;

/** Por aquí no cabe un árbol. */
export const isNearRail = (x: number, z: number) =>
  z > WAY.from - 8 && (Math.abs(x - X) < 7 || (z < PLATFORM.to + 5 && x > ROAD.x && x < X + 7));

/** Poste con un cartel y un botón por cada cosa que hace. De cara al andén. */
function buildConsole(
  b: LevelBuilder,
  z: number,
  buttons: readonly ['collect' | 'launch', string][],
) {
  const x = X - 1.5;
  const wide = buttons.length * 0.5;
  b.box('lab-graphite', [x, 0.5, z], [0.12, 1, 0.12]);
  b.box('lab-graphite', [x, 1.2, z], [0.16, 0.44, wide]);
  buttons.forEach(([command, action], i) => {
    const at = z + (i - (buttons.length - 1) / 2) * 0.5;
    b.box(
      command === 'launch' ? 'lab-red' : 'lab-safety',
      [x - 0.1, 1.12, at],
      [0.05, 0.14, 0.2],
      DECOR,
    );
    b.sign({
      text: command === 'launch' ? 'LANZAR' : 'VAGONETA',
      position: [x - 0.086, 1.32, at],
      rotation: [0, -Math.PI / 2, 0],
      width: 0.42,
      height: 0.12,
    });
    b.stations.push({
      kind: 'sled',
      command,
      action,
      bounds: { min: [x - 0.15, 0.98, at - 0.25], max: [x + 0.1, 1.44, at + 0.25] },
    });
  });
}

function buildTrack(b: LevelBuilder) {
  for (let z = FROM; z < RAIL_END; z += PIECE) {
    const middle = z + PIECE / 2;
    b.box('concrete', [X, -0.03, middle], [2.2, 0.14, PIECE]);
    for (const side of [-1, 1]) {
      // Corridos 2 cm: así sus puntas no comparten plano con las de la losa.
      b.box(
        'steel',
        [X + (side * GAUGE) / 2, (TOP + 0.02) / 2, middle + 0.02],
        [0.07, TOP - 0.02, PIECE],
      );
    }
  }
  // Traviesas: rojas donde la vía frena.
  for (let z = FROM + 2; z < RAIL_END; z += 4) {
    const material = z > RAIL_END - BRAKING ? 'lab-red' : 'lab-graphite';
    b.box(material, [X, 0.09, z], [1.8, 0.1, 0.3], DECOR);
  }
  // Tope del final, y pantalla que para el chorro de los cohetes en la salida.
  b.box('concrete', [X, 1, RAIL_END + 1.2], [3, 2, 1.6]);
  b.box('lab-graphite', [X, 1, FROM - 1], [2.6, 2.2, 0.16], { rotation: [0.5, 0, 0] });
}

function buildMarkers(b: LevelBuilder) {
  const post = (z: number, text: string, subtitle?: string) => {
    const at: Vec3 = [X - 3.4, 2, z];
    b.box('lab-graphite', [at[0], 1, z + 0.13], [0.1, 2, 0.1], DECOR);
    b.sign({
      text,
      ...(subtitle && { subtitle }),
      position: at,
      rotation: [0, Math.PI, 0],
      width: 2.4,
      height: 0.9,
    });
  };
  for (let metres = 250; metres < LENGTH; metres += 250) {
    post(
      FROM + metres,
      metres < 1000 ? `${metres} m` : `${(metres / 1000).toLocaleString('es')} km`,
    );
  }
  post(RAIL_END - BRAKING, 'FRENADO', 'La vía la para sola');
}

/** Vía de cohetes: 2 km rectos, con andén, mandos y zona de frenado. */
export function buildRail(b: LevelBuilder): void {
  buildTrack(b);
  buildMarkers(b);
  const middle = (WAY.from + WAY.to) / 2;
  b.box(
    'lab-asphalt',
    [(WAY.edge + PLATFORM.east) / 2, -0.25, middle],
    [PLATFORM.east - WAY.edge, 0.5, WAY.to - WAY.from],
  );
  b.box(
    'lab-asphalt',
    [(PLATFORM.west + PLATFORM.east) / 2, -0.25, (WAY.to + PLATFORM.to) / 2],
    [PLATFORM.east - PLATFORM.west, 0.5, PLATFORM.to - WAY.to],
  );
  buildConsole(b, SLED_START - 2.6, [
    ['launch', 'Lanzar la vagoneta sin nadie'],
    ['collect', 'Poner la vagoneta en la salida, con los cohetes llenos'],
  ]);
  buildConsole(b, RAIL_END - 8, [['collect', 'Devolver la vagoneta a la salida']]);
  const sign: Vec3 = [WAY.edge + 3.4, 2.4, WAY.from - 1];
  for (const side of [-1.8, 1.8]) {
    b.box('lab-graphite', [sign[0] + side, 1.3, sign[2] + 0.13], [0.1, 2.6, 0.1]);
  }
  b.sign({
    text: 'VÍA DE COHETES',
    subtitle: '2 km, por aquí a la izquierda',
    position: sign,
    rotation: [0, Math.PI, 0],
    width: 4.4,
    height: 1.2,
  });
}
