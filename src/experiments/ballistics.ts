import { quatFromEuler } from '@/core/math';
import type { Bench, Experiment } from './Bench';

const TURNED = quatFromEuler(0, Math.PI, 0);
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
    note: 'Seis tablones de 8 cm, una detrás de otra. Cambia la munición del cañón y cuenta cuántas atraviesa.',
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
    note: 'Siete milímetros de kevlar, y detrás, gel. Para la lenta y pesada; prueba con las otras cuatro.',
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

/** En la cámara ignífuga. */
export const fireproof: readonly Experiment[] = [
  {
    id: 'cortafuegos',
    name: 'Cuatro puertas al fuego',
    note: 'La misma hora de incendio para acero, madera, yeso y hormigón. Pasan cinco minutos por segundo.',
    build: (b) => {
      const all = [
        furnace(b, -1.35, 'Acero', 0, 5),
        furnace(b, -0.45, 'Madera', 2, 40),
        furnace(b, 0.45, 'Yeso', 3, 30),
        furnace(b, 1.35, 'Hormigón', 4, 80),
      ];
      for (const one of all) b.control(one, 300);
      b.run(...all);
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
    note: 'Yeso de 12, 25 y 50 mm. Con el doble de grosor aguanta mucho más del doble.',
    build: (b) => {
      const all = [12, 25, 50].map((thick, i) =>
        furnace(b, (i - 1) * 0.9, `Yeso de ${thick} mm`, 3, thick),
      );
      for (const one of all) b.control(one, 300);
      b.run(...all);
    },
  },
];
