import type { Vec3 } from '@/core/math';
import { RAIL, railEnd, railName, RAILS, SLED_START, type Rail } from '@/entities/mechanics/sled';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { ROAD } from './road';
import type { SledCommand } from './types';

const { from: FROM, top: TOP, gauge: GAUGE } = RAIL;
const PIECE = 100;
/** Camino desde la carretera, y el andén junto a la salida. */
const WAY = { from: 54, to: 58, edge: ROAD.x + ROAD.width / 2 } as const;
/** El andén de una vía, a su izquierda según se sale. */
const platformOf = ({ x }: Rail) => ({ west: x - 4, east: x - 1.15, to: 72 });
const LAST = RAILS.at(-1)!;

/** Por aquí no cabe un árbol. */
export const isNearRail = (x: number, z: number) =>
  z > WAY.from - 8 &&
  (RAILS.some((rail) => Math.abs(x - rail.x) < 7 && z < railEnd(rail) + 10) ||
    (z < platformOf(LAST).to + 5 && x > ROAD.x && x < LAST.x + 7));

const LABELS: Readonly<Record<SledCommand, string>> = {
  launch: 'LANZAR',
  collect: 'VAGONETA',
  more: '+1 MOTOR',
  less: '−1 MOTOR',
  swap: 'COHETE O REACTOR',
};

/** Poste con un cartel y un botón por cada cosa que hace. De cara al andén. */
function buildConsole(
  b: LevelBuilder,
  rail: Rail,
  z: number,
  buttons: readonly [SledCommand, string][],
) {
  const x = rail.x - 1.5;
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
      text: LABELS[command],
      position: [x - 0.086, 1.32, at],
      rotation: [0, -Math.PI / 2, 0],
      width: 0.42,
      height: 0.12,
    });
    b.stations.push({
      kind: 'sled',
      rail: RAILS.findIndex(({ x: at }) => at === rail.x),
      command,
      action,
      bounds: { min: [x - 0.15, 0.98, at - 0.25], max: [x + 0.1, 1.44, at + 0.25] },
    });
  });
}

function buildTrack(b: LevelBuilder, rail: Rail) {
  const { x: X, braking: BRAKING } = rail;
  const END = railEnd(rail);
  for (let z = FROM; z < END; z += PIECE) {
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
  for (let z = FROM + 2; z < END; z += rail === RAILS[0] ? 4 : 8) {
    const material = z > END - BRAKING ? 'lab-red' : 'lab-graphite';
    b.box(material, [X, 0.09, z], [1.8, 0.1, 0.3], DECOR);
  }
  // Tope del final, y pantalla que para el chorro de los cohetes en la salida.
  b.box('concrete', [X, 1, END + 1.2], [3, 2, 1.6]);
  b.box('lab-graphite', [X, 1, FROM - 1], [2.6, 2.2, 0.16], { rotation: [0.5, 0, 0] });
}

function buildMarkers(b: LevelBuilder, rail: Rail) {
  const { x: X, length: LENGTH, braking: BRAKING } = rail;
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
  for (
    let metres = 250;
    metres < LENGTH;
    metres += metres < 1000 ? 250 : LENGTH > 5000 ? 1000 : 500
  ) {
    // Ahí va el cartel de la zona de frenado.
    if (metres === LENGTH - BRAKING) continue;
    post(
      FROM + metres,
      metres < 1000 ? `${metres} m` : `${(metres / 1000).toLocaleString('es')} km`,
    );
  }
  post(railEnd(rail) - BRAKING, 'FRENADO', 'La vía la para sola');
}

/** Vías de cohetes, con andén, mandos y zona de frenado cada una. */
export function buildRail(b: LevelBuilder): void {
  const middle = (WAY.from + WAY.to) / 2;
  const { east: far } = platformOf(LAST);
  b.box(
    'lab-asphalt',
    [(WAY.edge + far) / 2, -0.25, middle],
    [far - WAY.edge, 0.5, WAY.to - WAY.from],
  );
  for (const rail of RAILS) {
    buildTrack(b, rail);
    buildMarkers(b, rail);
    const { west, east, to } = platformOf(rail);
    b.box(
      'lab-asphalt',
      [(west + east) / 2, -0.25, (WAY.to + to) / 2],
      [east - west, 0.5, to - WAY.to],
    );
    buildConsole(b, rail, SLED_START - 2.6, [
      ['launch', 'Lanzar la vagoneta sin nadie'],
      ['collect', 'Poner la vagoneta en la salida, con los cohetes llenos'],
      ['more', 'Ponerle un motor más'],
      ['less', 'Quitarle un motor'],
      ['swap', 'Cambiar los cohetes por motores a reacción, o al revés'],
    ]);
    buildConsole(b, rail, railEnd(rail) - 8, [['collect', 'Devolver la vagoneta a la salida']]);
    // Qué vía es, por encima de quien llega por el camino.
    const name: Vec3 = [rail.x - 2.6, 2.75, WAY.to + 0.4];
    for (const side of [-1.2, 1.2]) {
      b.box('lab-graphite', [name[0] + side, 1.5, name[2] + 0.13], [0.1, 3, 0.1]);
    }
    b.sign({
      text: `VÍA DE ${railName(rail).toUpperCase()}`,
      position: name,
      rotation: [0, Math.PI, 0],
      width: 2.7,
      height: 0.6,
    });
  }
  const sign: Vec3 = [WAY.edge + 3.4, 2.4, WAY.from - 1];
  for (const side of [-1.8, 1.8]) {
    b.box('lab-graphite', [sign[0] + side, 1.3, sign[2] + 0.13], [0.1, 2.6, 0.1]);
  }
  b.sign({
    text: 'VÍAS DE COHETES',
    subtitle: '2, 5 y 10 km, por aquí a la izquierda',
    position: sign,
    rotation: [0, Math.PI, 0],
    width: 4.4,
    height: 1.2,
  });
}
