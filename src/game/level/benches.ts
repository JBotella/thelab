import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import type { MaterialId } from '@/materials/catalog';
import { HALF_D, HALF_W } from './dimensions';
import { ALONG_X, ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';
import type { Board, Level } from './types';
import { SUBSTANCES } from '@/entities/substances';
import { ASPECT } from '@/systems/chemistry/periodicLayout';

/** Altura y fondo del tablero de todas las mesas. */
export const TOP = 0.92;
const DEPTH = 1.7;
/** Altura sobre la mesa en la que lo que se coloca se considera encima de ella. */
const REACH = 1.5;
/** Alrededor del tablero, para incluir la pared que tiene detrás. */
const AROUND = 0.5;
/** Tamaño, respecto al normal, de las piezas nuevas que se colocan en una mesa. */
export const BENCH_SCALE = 0.2;

/** Cuánto hay que reducir lo que se coloque en un punto. */
export function scaleAt({ benches }: Pick<Level, 'benches'>, point: Vec3): number {
  const isOver = ({ min, max }: Bounds) =>
    point.every((value, axis) => value >= min[axis as 0] && value <= max[axis as 0]);
  return benches.some(isOver) ? BENCH_SCALE : 1;
}

interface Table {
  readonly x: number;
  readonly z: number;
  readonly length: number;
  readonly alongX: boolean;
  readonly top: MaterialId;
}

/** Devuelve el espacio de trabajo que tiene encima. */
function buildTable(b: LevelBuilder, { x, z, length, alongX, top }: Table): Bounds {
  const size = (along: number, height: number, across: number): Vec3 =>
    alongX ? [along, height, across] : [across, height, along];
  const at = (along: number, y: number, across: number): Vec3 =>
    alongX ? [x + along, y, z + across] : [x + across, y, z + along];

  b.box(top, at(0, TOP - 0.04, 0), size(length, 0.08, DEPTH));
  b.box('lab-graphite', at(0, 0.8, 0), size(length - 0.2, 0.08, DEPTH - 0.14));
  b.box('steel', at(0, 0.25, 0), size(length - 0.3, 0.03, DEPTH - 0.2));
  for (const along of [-1, 1]) {
    for (const across of [0.1 - DEPTH / 2, DEPTH / 2 - 0.1]) {
      b.box('lab-graphite', at(along * (length / 2 - 0.15), 0.38, across), size(0.08, 0.76, 0.08));
    }
  }
  const [width, , depth] = size(length, 0, DEPTH);
  return {
    min: [x - width / 2 - AROUND, TOP - 0.02, z - depth / 2 - AROUND],
    max: [x + width / 2 + AROUND, TOP + REACH, z + depth / 2 + AROUND],
  };
}

/** Mecánica de precisión, en la pared norte. */
function buildPrecisionBench(b: LevelBuilder): Bounds {
  const x = -3;
  const z = -HALF_D + 0.45 + DEPTH / 2;
  const area = buildTable(b, { x, z, length: 4.6, alongX: true, top: 'wood' });
  b.box('lab-petrol', [x - 0.2, TOP + 0.0005, z + 0.04], [3.4, 0.004, 1.3], DECOR);
  // Cajonera.
  b.box('lab-petrol', [x + 1.6, 0.52, z + 0.35], [0.8, 0.5, 0.76]);
  for (const y of [0.37, 0.53, 0.69]) {
    b.box('steel', [x + 1.6, y, z + 0.75], [0.4, 0.025, 0.03], DECOR);
  }

  // Panel de herramientas con su luz.
  const wall = -HALF_D + 0.36;
  b.box('lab-graphite', [x, 2, wall], [3.4, 1.3, 0.05]);
  for (let i = 0; i < 6; i++) {
    const toolX = x - 1.35 + i * 0.3;
    b.cylinder('plastic', [toolX, 1.82, wall + 0.06], 0.028, 0.2, DECOR);
    b.cylinder('steel', [toolX, 2.06, wall + 0.06], 0.012, 0.3 + (i % 3) * 0.06, DECOR);
  }
  b.box('wood', [x + 0.75, 1.9, wall + 0.06], [0.05, 0.5, 0.04], DECOR);
  b.box('steel', [x + 0.75, 2.2, wall + 0.07], [0.3, 0.11, 0.09], DECOR);
  for (const [i, radius] of [0.2, 0.14, 0.09].entries()) {
    const position: Vec3 = [x + 1.35, 2.38 - i * 0.36, wall + 0.05];
    b.cylinder('copper', position, radius, 0.04, { ...ALONG_Z, solid: false });
  }
  b.box('lab-lamp', [x, 2.74, wall + 0.16], [3.2, 0.03, 0.07], DECOR);
  b.box('lab-graphite', [x, 2.78, wall + 0.1], [3.4, 0.05, 0.26], DECOR);
  b.sign({
    text: 'PRECISIÓN',
    position: [x, 3.15, wall + 0.1],
    rotation: [0, 0, 0],
    width: 1.9,
    height: 0.42,
  });
  return area;
}

/** Reactivos de la estantería de química, con su rótulo y el color del frasco. */
const REAGENTS: readonly { substance: string; label: string; material: MaterialId }[] = [
  { substance: 'Agua', label: 'AGUA', material: 'glass' },
  { substance: 'Ácido clorhídrico', label: 'HCl', material: 'lab-petrol' },
  { substance: 'Sosa cáustica', label: 'NaOH', material: 'plastic-white' },
  { substance: 'Vinagre (ácido acético)', label: 'VINAGRE', material: 'wood' },
  { substance: 'Bicarbonato', label: 'NaHCO₃', material: 'lab-white' },
  { substance: 'Sulfato de cobre', label: 'CuSO₄', material: 'copper' },
  { substance: 'Sal común', label: 'NaCl', material: 'plastic' },
  { substance: 'Cinc (granalla)', label: 'Zn', material: 'steel' },
  { substance: 'Magnesio (cinta)', label: 'Mg', material: 'lab-white' },
  { substance: 'Sodio', label: 'Na', material: 'lab-safety' },
  { substance: 'Cobre (virutas)', label: 'Cu', material: 'copper' },
];

/** Química, en la pared este, entre las estanterías y la esquina de la persiana. */
export const CHEMISTRY_BENCH = { x: HALF_W - 0.1 - DEPTH / 2, z: 5.35, length: 4.4 } as const;

/** Mechero Bunsen bajo la campana: su boca, donde nace la llama. */
export const BURNER: Vec3 = [CHEMISTRY_BENCH.x - 0.15, TOP + 0.16, CHEMISTRY_BENCH.z - 1.6];

/**
 * Tabla periódica grande sobre la mesa de química: a pie se lee de un vistazo, y cada casilla se
 * puede mirar de cerca y abrir su ficha.
 */
const TABLE_WIDTH = 3.8;
export const PERIODIC_TABLE: Board = {
  position: [HALF_W - 0.09, 3.2, CHEMISTRY_BENCH.z],
  rotation: [0, -Math.PI / 2, 0],
  width: TABLE_WIDTH,
  height: TABLE_WIDTH / ASPECT,
};

function buildChemistryBench(b: LevelBuilder): Bounds {
  const { x, z, length } = CHEMISTRY_BENCH;
  const area = buildTable(b, { x, z, length, alongX: false, top: 'lab-white' });

  // Estantes con reactivos.
  const shelfX = HALF_W - 0.2;
  const contents: readonly MaterialId[] = ['lab-petrol', 'plastic', 'lab-white', 'copper'];
  // Abajo, un frasco de cada reactivo con su rótulo: a pie, E pone un vaso de él en la mesa.
  const reagentY = 1.45;
  b.box('lab-white', [shelfX, reagentY, z], [0.26, 0.03, 4]);
  REAGENTS.forEach(({ substance, label, material }, i) => {
    const bottleZ = z - 1.8 + i * 0.36;
    const bottle: Vec3 = [shelfX, reagentY + 0.015 + 0.11, bottleZ];
    b.cylinder(material, bottle, 0.06, 0.22, DECOR);
    b.cylinder('lab-graphite', [shelfX, bottle[1] + 0.125, bottleZ], 0.03, 0.03, DECOR);
    b.sign({
      text: label,
      position: [HALF_W - 0.34, reagentY - 0.05, bottleZ],
      rotation: [0, -Math.PI / 2, 0],
      width: 0.3,
      height: 0.06,
    });
    b.stations.push({
      kind: 'reagent',
      substance: SUBSTANCES.findIndex(({ name }) => name === substance),
      action: `Coger un vaso de ${substance.toLowerCase()}`,
      bounds: {
        min: [shelfX - 0.1, reagentY, bottleZ - 0.12],
        max: [shelfX + 0.1, reagentY + 0.3, bottleZ + 0.12],
      },
    });
  });
  // Arriba, existencias: solo de adorno.
  const y = 1.8;
  b.box('lab-white', [shelfX, y, z], [0.26, 0.03, 4]);
  for (let i = 0; i < 16; i++) {
    const pick = 5 + i * 3;
    if (pick % 5 === 1) continue;
    const height = 0.13 + (pick % 3) * 0.03;
    const bottle: Vec3 = [shelfX, y + 0.015 + height / 2, z - 1.85 + i * 0.245];
    b.cylinder(contents[pick % 4]!, bottle, 0.045, height, DECOR);
    b.cylinder('lab-graphite', [shelfX, bottle[1] + height / 2 + 0.015, bottle[2]], 0.02, 0.03, {
      solid: false,
    });
  }
  for (const side of [-1, 1]) {
    b.box('lab-graphite', [shelfX + 0.1, 1.6, z + side * 2.03], [0.05, 0.5, 0.05], DECOR);
  }

  // Mechero Bunsen: pie, tubo y la llave del gas.
  b.cylinder('steel', [BURNER[0], TOP + 0.01, BURNER[2]], 0.05, 0.02, DECOR);
  b.cylinder('steel', [BURNER[0], TOP + 0.08, BURNER[2]], 0.012, 0.14, DECOR);
  b.box('lab-safety', [BURNER[0] - 0.03, TOP + 0.03, BURNER[2]], [0.04, 0.015, 0.015], DECOR);

  // Pila con grifo.
  const sinkZ = z + 1.75;
  b.box('steel', [x - 0.1, TOP + 0.001, sinkZ], [0.5, 0.008, 0.62], DECOR);
  b.box('lab-graphite', [x - 0.1, TOP + 0.005, sinkZ], [0.42, 0.008, 0.54], DECOR);
  b.cylinder('steel', [x + 0.25, TOP + 0.15, sinkZ], 0.014, 0.3, DECOR);
  b.cylinder('steel', [x + 0.15, TOP + 0.29, sinkZ], 0.012, 0.2, { ...ALONG_X, solid: false });

  // Campana de extracción, colgada del techo por su tubo.
  const hoodZ = z - 1.6;
  b.add('lab-white', { kind: 'cone', radius: 0.3, height: 0.28 }, [x - 0.15, 2, hoodZ], DECOR);
  b.cylinder('steel', [x - 0.15, 4.07, hoodZ], 0.06, 3.86, DECOR);
  // Luz bajo la balda de los reactivos: alumbra la mesa sin tapar la tabla periódica.
  b.box('lab-lamp', [HALF_W - 0.26, 1.42, z], [0.06, 0.02, 3.6], DECOR);

  // Tablero de la tabla periódica, con un marco que sobresale de la pared.
  const { position, width, height } = PERIODIC_TABLE;
  b.box('lab-graphite', [HALF_W - 0.05, position[1], z], [0.06, height + 0.12, width + 0.12]);
  b.sign({
    text: 'QUÍMICA',
    position: [HALF_W - 0.1, position[1] + height / 2 + 0.36, z],
    rotation: [0, -Math.PI / 2, 0],
    width: 1.8,
    height: 0.4,
  });
  return area;
}

/** Electricidad y electrónica, en la pared sur. */
function buildElectronicsBench(b: LevelBuilder): Bounds {
  const x = -6;
  const z = HALF_D - 0.4 - DEPTH / 2;
  const area = buildTable(b, { x, z, length: 4.2, alongX: true, top: 'lab-white' });
  b.box('lab-petrol', [x, TOP + 0.0005, z - 0.15], [3, 0.004, 1.2], DECOR);

  // Osciloscopio, fuente de alimentación y cajonera de componentes.
  const back = HALF_D - 0.6;
  b.box('lab-graphite', [x - 1.7, TOP + 0.14, back], [0.42, 0.28, 0.24]);
  b.box('lab-screen', [x - 1.76, TOP + 0.15, back - 0.122], [0.24, 0.17, 0.01], DECOR);
  for (const y of [0.08, 0.14, 0.2]) {
    const knob: Vec3 = [x - 1.55, TOP + y, back - 0.125];
    b.cylinder('steel', knob, 0.016, 0.03, { ...ALONG_Z, solid: false });
  }
  b.box('lab-petrol', [x - 1.26, TOP + 0.1, back], [0.3, 0.2, 0.24]);
  b.box('lab-screen', [x - 1.3, TOP + 0.13, back - 0.122], [0.14, 0.05, 0.01], DECOR);
  b.box('lab-graphite', [x + 1.75, TOP + 0.21, back], [0.5, 0.42, 0.22]);
  for (let i = 0; i < 12; i++) {
    const [column, row] = [i % 3, Math.floor(i / 3)];
    const front: Vec3 = [x + 1.6 + column * 0.15, TOP + 0.06 + row * 0.1, back - 0.112];
    b.box(i % 5 === 2 ? 'lab-petrol' : 'lab-safety', front, [0.13, 0.08, 0.02], DECOR);
  }

  // Panel con bobinas de cable.
  const wall = HALF_D - 0.08;
  b.box('lab-graphite', [x, 2, wall], [3.2, 1.1, 0.05]);
  const spools: readonly MaterialId[] = ['plastic', 'copper', 'lab-petrol', 'steel', 'lab-white'];
  for (let i = 0; i < 10; i++) {
    const spool: Vec3 = [x - 1.3 + (i % 5) * 0.32, i < 5 ? 2.25 : 1.85, wall - 0.08];
    b.cylinder(spools[(i * 2) % 5]!, spool, 0.11, 0.1, { ...ALONG_Z, solid: false });
    b.cylinder('lab-graphite', spool, 0.035, 0.12, { ...ALONG_Z, solid: false });
  }
  for (let i = 0; i < 4; i++) {
    b.box('lab-safety', [x + 0.55 + i * 0.25, 2, wall - 0.04], [0.03, 0.6 - i * 0.08, 0.03], DECOR);
  }
  b.box('lab-lamp', [x, 2.68, wall - 0.16], [3, 0.03, 0.07], DECOR);
  b.box('lab-graphite', [x, 2.72, wall - 0.1], [3.2, 0.05, 0.26], DECOR);
  b.sign({
    text: 'ELECTRÓNICA',
    position: [x, 3.1, wall - 0.04],
    rotation: [0, Math.PI, 0],
    width: 2.2,
    height: 0.42,
  });
  return area;
}

export const buildBenches = (b: LevelBuilder): Bounds[] => [
  buildPrecisionBench(b),
  buildChemistryBench(b),
  buildElectronicsBench(b),
];
