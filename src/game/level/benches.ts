import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import type { MaterialId } from '@/materials/catalog';
import { CHEMISTRY, HALF_W, PHYSICS, ROOM_HEIGHT } from './dimensions';
import { ALONG_X, ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';
import type { Board, Level } from './types';
import { TABLES, type TableSpot } from './experiments/tables';
import { benchScaleOf } from '@/entities/benchScale';
import type { EntityRecord } from '@/entities/types';
import { SUBSTANCES } from '@/entities/substances';
import { ASPECT } from '@/systems/chemistry/periodicLayout';

/** Altura y fondo del tablero de todas las mesas. */
export const TOP = 0.92;
const DEPTH = 1.7;
/** Altura sobre la mesa en la que lo que se coloca se considera encima de ella. */
const REACH = 1.5;
/** Alrededor del tablero, para incluir la pared que tiene detrás. */
const AROUND = 0.5;

export const isOnBench = ({ benches }: Pick<Level, 'benches'>, point: Vec3): boolean =>
  benches.some(({ min, max }) =>
    point.every((value, axis) => value >= min[axis as 0] && value <= max[axis as 0]),
  );

/** Cuánto hay que reducir esas piezas si se colocan en un punto. */
export function scaleAt(
  level: Pick<Level, 'benches'>,
  point: Vec3,
  pieces: readonly Pick<EntityRecord, 'type'>[] = [],
): number {
  return isOnBench(level, point) ? benchScaleOf(pieces) : 1;
}

interface Table {
  readonly x: number;
  readonly z: number;
  readonly length: number;
  readonly alongX: boolean;
  readonly top: MaterialId;
  /** Altura del suelo en el que está. */
  readonly floor?: number;
}

/** Devuelve el espacio de trabajo que tiene encima. */
function buildTable(b: LevelBuilder, { x, z, length, alongX, top, floor = 0 }: Table): Bounds {
  const size = (along: number, height: number, across: number): Vec3 =>
    alongX ? [along, height, across] : [across, height, along];
  const at = (along: number, y: number, across: number): Vec3 =>
    alongX ? [x + along, floor + y, z + across] : [x + across, floor + y, z + along];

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
    min: [x - width / 2 - AROUND, floor + TOP - 0.02, z - depth / 2 - AROUND],
    max: [x + width / 2 + AROUND, floor + TOP + REACH, z + depth / 2 + AROUND],
  };
}

/** Mecánica de precisión, en la pared este: a la derecha al entrar, a continuación del taller. */
function buildPrecisionBench(b: LevelBuilder): Bounds {
  const x = HALF_W - 0.45 - DEPTH / 2;
  const z = 4.4;
  const area = buildTable(b, { x, z, length: 4.6, alongX: false, top: 'wood' });
  b.box('lab-petrol', [x - 0.04, TOP + 0.0005, z - 0.2], [1.3, 0.004, 3.4], DECOR);
  // Cajonera.
  b.box('lab-petrol', [x - 0.35, 0.52, z + 1.6], [0.76, 0.5, 0.8]);
  for (const y of [0.37, 0.53, 0.69]) {
    b.box('steel', [x - 0.75, y, z + 1.6], [0.03, 0.025, 0.4], DECOR);
  }

  // Panel de herramientas con su luz.
  const wall = HALF_W - 0.36;
  b.box('lab-graphite', [wall, 2, z], [0.05, 1.3, 3.4]);
  for (let i = 0; i < 6; i++) {
    const toolZ = z - 1.35 + i * 0.3;
    b.cylinder('plastic', [wall - 0.06, 1.82, toolZ], 0.028, 0.2, DECOR);
    b.cylinder('steel', [wall - 0.06, 2.06, toolZ], 0.012, 0.3 + (i % 3) * 0.06, DECOR);
  }
  b.box('wood', [wall - 0.06, 1.9, z + 0.75], [0.04, 0.5, 0.05], DECOR);
  b.box('steel', [wall - 0.07, 2.2, z + 0.75], [0.09, 0.11, 0.3], DECOR);
  for (const [i, radius] of [0.2, 0.14, 0.09].entries()) {
    const position: Vec3 = [wall - 0.05, 2.38 - i * 0.36, z + 1.35];
    b.cylinder('copper', position, radius, 0.04, { ...ALONG_X, solid: false });
  }
  b.box('lab-lamp', [wall - 0.16, 2.74, z], [0.07, 0.03, 3.2], DECOR);
  b.box('lab-graphite', [wall - 0.1, 2.78, z], [0.26, 0.05, 3.4], DECOR);
  b.sign({
    text: 'PRECISIÓN',
    position: [wall - 0.1, 3.15, z],
    rotation: [0, -Math.PI / 2, 0],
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
  { substance: 'Litio', label: 'Li', material: 'lab-petrol' },
  { substance: 'Sodio', label: 'Na', material: 'lab-safety' },
  { substance: 'Potasio', label: 'K', material: 'steel' },
  { substance: 'Cesio', label: 'Cs', material: 'wood' },
  { substance: 'Cobre (virutas)', label: 'Cu', material: 'copper' },
];

/** Las tres mesas de las salas tienen detrás la pared norte: se ven desde la nave por la puerta. */
const BACK = CHEMISTRY.z[0];
export const CHEMISTRY_BENCH = {
  x: CHEMISTRY.door,
  z: BACK + 0.1 + DEPTH / 2,
  length: 4.4,
} as const;
const ELECTRONICS_BENCH = {
  x: -6.6,
  z: BACK + 0.4 + DEPTH / 2,
} as const;
/** Física, en el centro de la suya: se puede rodear, y los rayos corren a lo largo. */
export const PHYSICS_BENCH = { x: 10.6, z: BACK + 4.4, length: 4.6 } as const;

/** Mechero Bunsen bajo la campana: su boca, donde nace la llama. */
export const BURNER: Vec3 = [CHEMISTRY_BENCH.x - 1.6, TOP + 0.16, CHEMISTRY_BENCH.z + 0.15];

/**
 * Tabla periódica grande sobre la mesa de química: a pie se lee de un vistazo, y cada casilla se
 * puede mirar de cerca y abrir su ficha.
 */
const TABLE_WIDTH = 3.8;
export const PERIODIC_TABLE: Board = {
  position: [CHEMISTRY_BENCH.x, 3.15, BACK + 0.09],
  rotation: [0, 0, 0],
  width: TABLE_WIDTH,
  height: TABLE_WIDTH / ASPECT,
};

function buildChemistryBench(b: LevelBuilder): Bounds {
  const { x, z, length } = CHEMISTRY_BENCH;
  const area = buildTable(b, { x, z, length, alongX: true, top: 'lab-white' });

  // Estantes con reactivos.
  const shelfZ = BACK + 0.2;
  const contents: readonly MaterialId[] = ['lab-petrol', 'plastic', 'lab-white', 'copper'];
  // Abajo, un frasco de cada reactivo con su rótulo: a pie, E pone un vaso de él en la mesa, o lo coge si es sólido.
  const reagentY = 1.45;
  b.box('lab-white', [x, reagentY, shelfZ], [4, 0.03, 0.26]);
  REAGENTS.forEach(({ substance, label, material }, i) => {
    const bottleX = x - 1.8 + (i * 3.6) / (REAGENTS.length - 1);
    const bottle: Vec3 = [bottleX, reagentY + 0.015 + 0.11, shelfZ];
    b.cylinder(material, bottle, 0.06, 0.22, DECOR);
    b.cylinder('lab-graphite', [bottleX, bottle[1] + 0.125, shelfZ], 0.03, 0.03, DECOR);
    b.sign({
      text: label,
      position: [bottleX, reagentY - 0.05, BACK + 0.34],
      rotation: [0, 0, 0],
      width: 0.26,
      height: 0.052,
    });
    const index = SUBSTANCES.findIndex(({ name }) => name === substance);
    const holder = SUBSTANCES[index]?.solid ? 'el frasco' : 'un vaso';
    b.stations.push({
      kind: 'reagent',
      substance: index,
      action: `Coger ${holder} de ${substance.toLowerCase()}`,
      bounds: {
        min: [bottleX - 0.12, reagentY, shelfZ - 0.1],
        max: [bottleX + 0.12, reagentY + 0.3, shelfZ + 0.1],
      },
    });
  });
  // Arriba, existencias: solo de adorno.
  const y = 1.8;
  b.box('lab-white', [x, y, shelfZ], [4, 0.03, 0.26]);
  for (let i = 0; i < 16; i++) {
    const pick = 5 + i * 3;
    if (pick % 5 === 1) continue;
    const height = 0.13 + (pick % 3) * 0.03;
    const bottle: Vec3 = [x - 1.85 + i * 0.245, y + 0.015 + height / 2, shelfZ];
    b.cylinder(contents[pick % 4]!, bottle, 0.045, height, DECOR);
    b.cylinder('lab-graphite', [bottle[0], bottle[1] + height / 2 + 0.015, shelfZ], 0.02, 0.03, {
      solid: false,
    });
  }
  for (const side of [-1, 1]) {
    b.box('lab-graphite', [x + side * 2.03, 1.6, shelfZ - 0.1], [0.05, 0.5, 0.05], DECOR);
  }

  // Termómetros para llevar en la mano, en su soporte al fondo de la mesa.
  const meterX = x + 1.05;
  b.box('lab-graphite', [meterX, TOP + 0.012, shelfZ], [0.44, 0.02, 0.13], DECOR);
  const laser = { solid: false, tool: 'optics.thermometer' };
  const probe = { solid: false, tool: 'chemistry.thermometer' };
  b.box('lab-safety', [meterX - 0.11, TOP + 0.15, shelfZ], [0.05, 0.05, 0.12], laser);
  b.box('lab-graphite', [meterX - 0.11, TOP + 0.072, shelfZ - 0.02], [0.035, 0.102, 0.04], laser);
  b.cylinder('lab-safety', [meterX + 0.11, TOP + 0.17, shelfZ], 0.018, 0.1, probe);
  b.cylinder('steel', [meterX + 0.11, TOP + 0.07, shelfZ], 0.004, 0.12, probe);
  for (const [side, part, name, label] of [
    [-0.11, 'optics.thermometer', 'el termómetro láser', 'IR'],
    [0.11, 'chemistry.thermometer', 'el termómetro de sonda', 'SONDA'],
  ] as const) {
    b.stations.push({
      kind: 'meter',
      part,
      tool: part,
      action: `Coger ${name}`,
      bounds: {
        min: [meterX + side - 0.1, TOP, shelfZ - 0.1],
        max: [meterX + side + 0.1, TOP + 0.26, shelfZ + 0.12],
      },
    });
    b.sign({
      text: label,
      position: [meterX + side, TOP + 0.05, shelfZ + 0.08],
      rotation: [0, 0, 0],
      width: 0.16,
      height: 0.045,
    });
  }

  // Soplete de mano, en su soporte.
  const torchX = x + 0.62;
  b.box('lab-graphite', [torchX, TOP + 0.012, shelfZ], [0.2, 0.02, 0.13], DECOR);
  const torch = { solid: false, tool: 'torch' };
  b.cylinder('lab-safety', [torchX, TOP + 0.1, shelfZ], 0.03, 0.16, torch);
  b.cylinder('lab-graphite', [torchX, TOP + 0.19, shelfZ], 0.02, 0.03, torch);
  b.cylinder('steel', [torchX, TOP + 0.21, shelfZ + 0.04], 0.008, 0.12, {
    ...ALONG_Z,
    ...torch,
  });
  b.stations.push({
    kind: 'torch',
    tool: 'torch',
    action: 'Coger el soplete',
    bounds: {
      min: [torchX - 0.1, TOP, shelfZ - 0.1],
      max: [torchX + 0.1, TOP + 0.26, shelfZ + 0.12],
    },
  });
  b.sign({
    text: 'SOPLETE',
    position: [torchX, TOP + 0.05, shelfZ + 0.08],
    rotation: [0, 0, 0],
    width: 0.16,
    height: 0.045,
  });

  // Extintores, junto al soplete.
  for (const [agent, label, name] of [
    [0, 'CO₂', 'el extintor de CO₂'],
    [1, 'AGUA', 'el extintor de agua'],
  ] as const) {
    const at = x + 0.1 + agent * 0.24;
    b.box('lab-graphite', [at, TOP + 0.012, shelfZ], [0.2, 0.02, 0.13], DECOR);
    const bottle = { solid: false, tool: `extinguisher:${agent}` };
    b.cylinder('lab-red', [at, TOP + 0.122, shelfZ], 0.045, 0.2, bottle);
    b.cylinder('lab-graphite', [at, TOP + 0.237, shelfZ], 0.016, 0.03, bottle);
    b.box('lab-graphite', [at, TOP + 0.257, shelfZ + 0.02], [0.02, 0.012, 0.09], bottle);
    b.stations.push({
      kind: 'extinguisher',
      agent,
      tool: bottle.tool,
      action: `Coger ${name}`,
      bounds: {
        min: [at - 0.1, TOP, shelfZ - 0.1],
        max: [at + 0.1, TOP + 0.28, shelfZ + 0.12],
      },
    });
    b.sign({
      text: label,
      position: [at, TOP + 0.05, shelfZ + 0.08],
      rotation: [0, 0, 0],
      width: 0.16,
      height: 0.045,
    });
  }

  // Mechero Bunsen: pie, tubo y la llave del gas.
  b.cylinder('steel', [BURNER[0], TOP + 0.01, BURNER[2]], 0.05, 0.02, DECOR);
  b.cylinder('steel', [BURNER[0], TOP + 0.08, BURNER[2]], 0.012, 0.14, DECOR);
  b.box('lab-safety', [BURNER[0], TOP + 0.03, BURNER[2] + 0.03], [0.015, 0.015, 0.04], DECOR);

  // Pila con grifo.
  const sinkX = x + 1.75;
  b.box('steel', [sinkX, TOP + 0.001, z + 0.1], [0.62, 0.008, 0.5], DECOR);
  b.box('lab-graphite', [sinkX, TOP + 0.005, z + 0.1], [0.54, 0.008, 0.42], DECOR);
  b.cylinder('steel', [sinkX, TOP + 0.15, z - 0.25], 0.014, 0.3, DECOR);
  b.cylinder('steel', [sinkX, TOP + 0.29, z - 0.15], 0.012, 0.2, { ...ALONG_Z, solid: false });

  // Campana de extracción, colgada del techo por su tubo.
  const hoodX = x - 1.6;
  b.add('lab-white', { kind: 'cone', radius: 0.3, height: 0.28 }, [hoodX, 2, z + 0.15], DECOR);
  b.cylinder('steel', [hoodX, (2.14 + ROOM_HEIGHT) / 2, z + 0.15], 0.06, ROOM_HEIGHT - 2.14, DECOR);
  // Luz bajo la balda de los reactivos: alumbra la mesa sin tapar la tabla periódica.
  b.box('lab-lamp', [x, 1.42, BACK + 0.26], [3.6, 0.02, 0.06], DECOR);

  // Tablero de la tabla periódica, con un marco que sobresale de la pared.
  const { position, width, height } = PERIODIC_TABLE;
  b.box('lab-graphite', [x, position[1], BACK + 0.05], [width + 0.12, height + 0.12, 0.06]);
  return area;
}

/** Electricidad y electrónica. */
function buildElectronicsBench(b: LevelBuilder): Bounds {
  const { x, z } = ELECTRONICS_BENCH;
  const area = buildTable(b, { x, z, length: 4.2, alongX: true, top: 'lab-white' });
  b.box('lab-petrol', [x, TOP + 0.0005, z + 0.15], [3, 0.004, 1.2], DECOR);

  // Osciloscopio, fuente de alimentación y cajonera de componentes.
  const back = BACK + 0.6;
  b.box('lab-graphite', [x + 1.7, TOP + 0.14, back], [0.42, 0.28, 0.24]);
  b.box('lab-screen', [x + 1.76, TOP + 0.15, back + 0.122], [0.24, 0.17, 0.01], DECOR);
  for (const y of [0.08, 0.14, 0.2]) {
    const knob: Vec3 = [x + 1.55, TOP + y, back + 0.125];
    b.cylinder('steel', knob, 0.016, 0.03, { ...ALONG_Z, solid: false });
  }
  b.box('lab-petrol', [x + 1.26, TOP + 0.1, back], [0.3, 0.2, 0.24]);
  b.box('lab-screen', [x + 1.3, TOP + 0.13, back + 0.122], [0.14, 0.05, 0.01], DECOR);
  b.box('lab-graphite', [x - 1.75, TOP + 0.21, back], [0.5, 0.42, 0.22]);
  for (let i = 0; i < 12; i++) {
    const [column, row] = [i % 3, Math.floor(i / 3)];
    const front: Vec3 = [x - 1.6 - column * 0.15, TOP + 0.06 + row * 0.1, back + 0.112];
    b.box(i % 5 === 2 ? 'lab-petrol' : 'lab-safety', front, [0.13, 0.08, 0.02], DECOR);
  }

  // Panel con bobinas de cable.
  const wall = BACK + 0.08;
  b.box('lab-graphite', [x, 2, wall], [3.2, 1.1, 0.05]);
  const spools: readonly MaterialId[] = ['plastic', 'copper', 'lab-petrol', 'steel', 'lab-white'];
  for (let i = 0; i < 10; i++) {
    const spool: Vec3 = [x + 1.3 - (i % 5) * 0.32, i < 5 ? 2.25 : 1.85, wall + 0.08];
    b.cylinder(spools[(i * 2) % 5]!, spool, 0.11, 0.1, { ...ALONG_Z, solid: false });
    b.cylinder('lab-graphite', spool, 0.035, 0.12, { ...ALONG_Z, solid: false });
  }
  for (let i = 0; i < 4; i++) {
    b.box('lab-safety', [x - 0.55 - i * 0.25, 2, wall + 0.04], [0.03, 0.6 - i * 0.08, 0.03], DECOR);
  }
  b.box('lab-lamp', [x, 2.68, wall + 0.16], [3, 0.03, 0.07], DECOR);
  b.box('lab-graphite', [x, 2.72, wall + 0.1], [3.2, 0.05, 0.26], DECOR);
  b.sign({
    text: 'ELECTRÓNICA',
    position: [x, 3.1, wall + 0.04],
    rotation: [0, 0, 0],
    width: 2.2,
    height: 0.42,
  });
  return area;
}

/** Taller de mecánica: en la pared este de la nave, junto a la puerta del almacén. */
function buildWorkshopBench(b: LevelBuilder): Bounds {
  const x = HALF_W - 0.4 - DEPTH / 2;
  const z = -0.5;
  const area = buildTable(b, { x, z, length: 4.2, alongX: false, top: 'wood' });
  // Tornillo de banco.
  b.box('lab-petrol', [x - 0.55, TOP + 0.05, z + 1.6], [0.24, 0.1, 0.22]);
  for (const dz of [-0.08, 0.06]) {
    b.box('steel', [x - 0.55 + dz, TOP + 0.15, z + 1.6], [0.06, 0.1, 0.24]);
  }
  b.cylinder('steel', [x - 0.76, TOP + 0.1, z + 1.6], 0.015, 0.2, { ...ALONG_X, solid: false });
  b.cylinder('steel', [x - 0.85, TOP + 0.1, z + 1.6], 0.01, 0.22, { ...ALONG_Z, solid: false });

  // Panel con llaves y engranajes.
  const wall = HALF_W - 0.08;
  b.box('lab-graphite', [wall, 2, z], [0.05, 1.1, 3.2]);
  for (let i = 0; i < 6; i++) {
    const [toolZ, long] = [z + 1.4 - i * 0.22, 0.62 - i * 0.07];
    b.box('steel', [wall - 0.04, 2.35 - long / 2, toolZ], [0.02, long, 0.035], DECOR);
    b.cylinder('steel', [wall - 0.04, 2.37, toolZ], 0.045, 0.022, { ...ALONG_X, solid: false });
  }
  for (const [i, teeth] of [28, 20, 14].entries()) {
    const gear = { kind: 'gear', teeth, module: 0.014, height: 0.04 } as const;
    b.add(i % 2 ? 'copper' : 'steel', gear, [wall - 0.05, 2.05, z - 0.35 - i * 0.42], {
      ...ALONG_X,
      solid: false,
    });
  }
  b.sign({
    text: 'TALLER',
    position: [wall - 0.04, 3.1, z],
    rotation: [0, -Math.PI / 2, 0],
    width: 1.6,
    height: 0.42,
  });
  return area;
}

/** Física: mesa larga y despejada, pizarra y regla de pared. La sala no tiene ventanas, por la óptica. */
function buildPhysicsBench(b: LevelBuilder): Bounds {
  const { x, z, length } = PHYSICS_BENCH;
  const area = buildTable(b, { x, z, length, alongX: true, top: 'lab-graphite' });

  const wall = PHYSICS.z[0] + 0.08;
  b.box('wood', [x, 2.2, wall], [4.6, 1.7, 0.05]);
  const formulas = [
    ['v = g · t', 'Caída libre'],
    ['F = m · a', 'Segunda ley de Newton'],
    ['E = m · g · h', 'Energía potencial'],
    ['n₁·sen θ₁ = n₂·sen θ₂', 'Refracción'],
  ] as const;
  formulas.forEach(([text, subtitle], i) =>
    b.sign({
      text,
      subtitle,
      position: [x + (i % 2 ? 1.1 : -1.1), i < 2 ? 2.58 : 1.82, wall + 0.1],
      rotation: [0, 0, 0],
      width: 2,
      height: 0.6,
    }),
  );

  // Regla de 4 m en la pared oeste: para medir caídas y rebotes.
  const [face, ruler] = [PHYSICS.x[0] + 0.12, z + 2];
  b.box('lab-white', [face - 0.03, 2, ruler], [0.06, 4, 0.3], DECOR);
  for (let i = 1; i < 40; i++) {
    const wide = i % 10 === 0 ? 0.26 : i % 5 === 0 ? 0.18 : 0.1;
    const tick: Vec3 = [face + 0.002, i * 0.1 - 0.004, ruler + 0.14 - wide / 2];
    b.box(i % 10 ? 'lab-graphite' : 'lab-safety', tick, [0.006, 0.008, wide], DECOR);
  }
  for (const meters of [1, 2, 3]) {
    b.sign({
      text: `${meters} m`,
      position: [face, meters, ruler - 0.4],
      rotation: [0, Math.PI / 2, 0],
      width: 0.4,
      height: 0.2,
    });
  }
  return area;
}

/** Mesas despejadas, en medio de química y de electrónica. */
const buildSpareTables = (b: LevelBuilder): Bounds[] => {
  const table = { z: -12.4, alongX: true, top: 'lab-white' } as const;
  return [
    // Entre la pared oeste y la mesa de gases, con sitio para pasar por los dos lados.
    buildTable(b, { ...table, x: 1.1, length: 3 }),
    buildTable(b, { ...table, x: ELECTRONICS_BENCH.x, length: 4.2 }),
  ];
};

const buildThemedTables = (b: LevelBuilder): Bounds[] =>
  Object.values<TableSpot>(TABLES).map((spot) =>
    buildTable(b, { ...spot, alongX: Math.abs(Math.sin(spot.yaw)) < 0.5, top: 'wood' }),
  );

export const buildBenches = (b: LevelBuilder): Bounds[] => [
  ...buildSpareTables(b),
  ...buildThemedTables(b),
  buildPrecisionBench(b),
  buildChemistryBench(b),
  buildElectronicsBench(b),
  buildWorkshopBench(b),
  buildPhysicsBench(b),
];
