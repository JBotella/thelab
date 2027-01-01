import { quatFromEuler, type Vec3 } from '@/core/math';
import type { EntityOptions } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { Bench, Experiment } from './Bench';

const TURNED = quatFromEuler(0, Math.PI, 0);
const FACING = quatFromEuler(0, Math.PI / 2, 0);
type Values = Record<string, number>;

/** Dispara hacia −X. */
export const gun = (b: Bench, x: number, ammo: number, name = 'Cañón', charge = 100) =>
  b.rest('ballistics.gun', [x, 0, 0], { name, anchored: true, params: { ammo, charge } }, TURNED);
export const target = (b: Bench, x: number, name: string, params: Values) =>
  b.rest('ballistics.target', [x, 0, 0], { name, anchored: true, params });
export const chronograph = (b: Bench, x: number, name: string) =>
  b.rest('ballistics.chronograph', [x, 0, 0], { name, anchored: true });
export const furnace = (b: Bench, x: number, name: string, lining: number, millimetres: number) =>
  b.rest('ballistics.fireTest', [x, 0, 0], {
    name,
    anchored: true,
    params: { lining, millimetres },
  });

/** En el túnel de tiro. */
export const shooting: readonly Experiment[] = [
  {
    id: 'maniqui',
    name: 'El maniquí de gel',
    note: 'Tres cañones: al cuello, al pecho y a una pierna. Pulsa E en cada uno, y con R cambia su munición.',
    build: (b) => {
      dummy(b, 0.5);
      const mount = (x: number, z: number, tall: number, ammo: number, name: string) => {
        b.hang('primitive.box', [x, tall / 2, z], {
          name: 'Pie',
          anchored: true,
          materialId: 'steel',
          params: { width: 0.3, height: tall, depth: 0.24 },
        });
        const { position } = b.rest(
          'ballistics.gun',
          [x, tall, z],
          { name, anchored: true, params: { ammo, height: 0.2 } },
          TURNED,
        ).transform;
        return position;
      };
      // Del más alto, al fondo, al más bajo: cada bala pasa por encima de los cañones de delante.
      mount(4.6, 0.02, 1.38, 5, 'Al cuello');
      mount(3.9, 0, 1.18, 7, 'Al pecho');
      mount(3.2, 0.1, 0.3, 14, 'A la pierna');
    },
  },
  {
    id: 'dispara-lo-que-quieras',
    name: 'Dispara a lo que quieras',
    note: 'Con E dispara y con R cambia la munición. Quita estas piezas y pon las tuyas al construir: vale cualquiera.',
    build: (b) => {
      gun(b, 5, 2);
      const piece = (
        x: number,
        name: string,
        materialId: EntityRecord['materialId'],
        size: Vec3,
      ) => {
        const [width, height, depth] = size;
        b.rest('primitive.box', [x, 0, 0], { name, materialId, params: { width, height, depth } });
      };
      piece(2.6, 'Cristal', 'glass', [0.006, 0.4, 0.3]);
      piece(1.6, 'Taco de madera', 'wood', [0.12, 0.4, 0.3]);
      piece(0.6, 'Bloque de espuma', 'foam', [0.3, 0.4, 0.3]);
      piece(-0.6, 'Cubo de aluminio', 'aluminium', [0.12, 0.4, 0.3]);
      piece(-1.8, 'Bloque de hormigón', 'concrete', [0.3, 0.4, 0.4]);
    },
  },
  {
    id: 'atravesar',
    name: 'Antes y después',
    note: 'Pulsa E en el cañón. Un cronógrafo mide la bala antes de la placa de aluminio, y otro, después.',
    build: (b) => {
      gun(b, 5, 3);
      chronograph(b, 3.6, 'Antes');
      target(b, 2.2, 'Aluminio', { plate: 1, millimetres: 5 });
      chronograph(b, 0.8, 'Después');
      target(b, -3.5, 'Gel', { plate: 6, millimetres: 1000 });
    },
  },
  {
    id: 'tablas',
    name: 'Cuántas tablas',
    note: 'Seis tablones de 8 cm, uno detrás de otro. Con R cambias la munición del cañón: cuenta cuántos atraviesa.',
    build: (b) => {
      gun(b, 5, 2);
      for (let i = 0; i < 6; i++) {
        target(b, 2.5 - i * 0.7, `Tabla ${i + 1}`, { plate: 0, millimetres: 80 });
      }
    },
  },
  {
    id: 'chaleco',
    name: 'El chaleco',
    note: 'Siete milímetros de kevlar, y detrás, gel. Para la lenta y pesada; con R, prueba las demás.',
    build: (b) => {
      gun(b, 5, 2);
      target(b, 1.5, 'Chaleco', { plate: 5, millimetres: 7 });
      target(b, 0.7, 'Gel', { plate: 6, millimetres: 700 });
    },
  },
  {
    id: 'cristal-goma',
    name: 'Cristal y goma',
    note: 'Una bola de goma rompe el cristal y rebota en la madera. Cambia el grosor del cristal.',
    build: (b) => {
      gun(b, 5, 0);
      target(b, 2, 'Cristal', { plate: 3, millimetres: 4 });
      target(b, 0.5, 'Madera', { plate: 0, millimetres: 20 });
    },
  },
  {
    id: 'pendulo-balistico',
    name: 'Péndulo balístico',
    note: 'Mira cuánto sube el bloque y calcula la velocidad de la bala. El cronógrafo dice si has acertado.',
    build: (b) => {
      gun(b, 5, 2);
      chronograph(b, 3.6, 'Cronógrafo');
      b.rest('ballistics.pendulum', [1.8, 0, 0], { name: 'Péndulo', anchored: true });
    },
  },
];

/** Maniquí que mira hacia +X, de donde vienen las balas. */
const dummy = (b: Bench, x: number, options: EntityOptions = {}) =>
  b.rest('ballistics.dummy', [x, 0, 0], { name: 'Maniquí', ...options }, FACING);

/** En la cámara ignífuga. */
export const fireproof: readonly Experiment[] = [
  {
    id: 'maniqui-explosion',
    name: 'Un maniquí y una carga',
    note: 'Pulsa E en la bola roja. Repite con más gramos, o acércala. El soplete, con E, le prende una pierna.',
    build: (b) => {
      dummy(b, -0.6);
      const stand = { width: 0.12, height: 1.1, depth: 0.12 };
      b.rest('primitive.box', [0.1, 0, 0], {
        name: 'Pie',
        anchored: true,
        materialId: 'steel',
        params: stand,
      });
      b.rest('ballistics.charge', [0.1, 1.1, 0], {
        name: 'Carga',
        anchored: true,
        params: { grams: 150 },
      });
      const torch = b.rest('chemistry.torch', [-0.92, 0, 0.12], {
        name: 'Soplete',
        anchored: true,
        params: { axis: 0.3 },
      });
      b.control(torch, 0);
    },
  },
  {
    id: 'quema-lo-que-quieras',
    name: 'Quema lo que quieras',
    note: 'Mira un soplete y pulsa E: le da a lo que tiene delante. Cambia los bloques por lo que quieras al construir.',
    build: (b) => {
      const blocks = [
        ['Madera', 'wood'],
        ['Cartón', 'cardboard'],
        ['Plástico', 'plastic'],
        ['Acero', 'steel'],
      ] as const;
      blocks.forEach(([name, materialId], i) => {
        const x = -1.45 + i * 0.95;
        const torch = b.rest('chemistry.torch', [x - 0.17, 0, 0], {
          name: `Soplete de ${name.toLowerCase()}`,
          anchored: true,
          params: { axis: 0.1, power: 6000 },
        });
        b.control(torch, 0);
        const params = { width: 0.12, height: 0.2, depth: 0.12 };
        b.rest('primitive.box', [x + 0.17, 0, 0], { name, materialId, params });
      });
    },
  },
  {
    id: 'revienta-lo-que-quieras',
    name: 'Revienta lo que quieras',
    note: 'Pulsa E en la bola roja. En su inspector tienes los gramos. Pon alrededor lo que quieras al construir.',
    build: (b) => {
      b.rest('ballistics.charge', [0, 0, 0], {
        name: 'Carga',
        anchored: true,
        params: { grams: 50 },
      });
      const brick = { width: 0.12, height: 0.08, depth: 0.12 };
      for (let row = 0; row < 4; row++) {
        for (let i = 0; i < 3; i++) {
          b.rest('primitive.box', [0.55, row * 0.0802, (i - 1) * 0.122], {
            name: 'Ladrillo de madera',
            materialId: 'wood',
            params: brick,
          });
        }
      }
      const pane = { width: 0.006, height: 0.35, depth: 0.3 };
      b.rest('primitive.box', [-0.6, 0, 0], { name: 'Cristal', materialId: 'glass', params: pane });
      b.rest('primitive.box', [-1.2, 0, 0], {
        name: 'Cubo de acero',
        materialId: 'steel',
        params: { width: 0.1, height: 0.1, depth: 0.1 },
      });
      b.rest('ballistics.pressureGauge', [1.5, 0, 0], { name: 'Sensor', anchored: true });
    },
  },
  {
    id: 'cortafuegos',
    name: 'Cuatro puertas al fuego',
    note: 'Pulsa E en cada horno para encenderlo, y con R cambia su placa. Pasan cinco minutos por segundo.',
    build: (b) => {
      const all = [
        furnace(b, -1.35, 'Acero', 0, 5),
        furnace(b, -0.45, 'Madera', 2, 40),
        furnace(b, 0.45, 'Yeso', 3, 30),
        furnace(b, 1.35, 'Hormigón', 4, 80),
      ];
      for (const one of all) b.control(one, 300);
    },
  },
  {
    id: 'onda-choque',
    name: 'La onda de choque',
    note: 'Una carga y tres sensores a 40 cm, 80 cm y 1,6 m. Pulsa E en la carga y compara.',
    build: (b) => {
      b.rest('ballistics.charge', [-1.3, 0, 0], { name: 'Carga', anchored: true });
      for (const metres of [0.4, 0.8, 1.6]) {
        b.rest('ballistics.pressureGauge', [-1.3 + metres, 0, 0], {
          name: `Sensor a ${metres * 100} cm`,
          anchored: true,
        });
      }
    },
  },
  {
    id: 'aislar',
    name: 'Grosor y calor',
    note: 'Yeso de 12, 25 y 50 mm. Enciende los tres con E: con el doble de grosor aguanta mucho más del doble.',
    build: (b) => {
      const all = [12, 25, 50].map((thick, i) =>
        furnace(b, (i - 1) * 0.9, `Yeso de ${thick} mm`, 3, thick),
      );
      for (const one of all) b.control(one, 300);
    },
  },
];
