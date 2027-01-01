import type { EntityRecord } from '@/entities/types';
import type { Bench, Experiment } from './Bench';

export const press = (b: Bench, x: number, name = 'Prensa', params: Record<string, number> = {}) =>
  b.rest('ground.press', [x, 0, 0], { name, anchored: true, params });

/** Mesa vibratoria, con la altura de su tablero. */
export function shakingTable(b: Bench, x: number, params: Record<string, number> = {}) {
  const table = b.rest('ground.shaker', [x, 0, 0], {
    name: 'Mesa vibratoria',
    anchored: true,
    params,
  });
  const w = table.params.width!;
  return { table, top: table.transform.position[1] + w * 0.0375 };
}

/** Un edificio sujeto a la mesa. */
export function building(
  b: Bench,
  [x, y]: readonly [number, number],
  table: EntityRecord,
  name: string,
  params: Record<string, number>,
) {
  const tower = b.rest('ground.tower', [x, y, 0], { name, params });
  b.link('weld', tower, table);
  return tower;
}

export const ground: readonly Experiment[] = [
  {
    id: 'estirar',
    name: 'Estirar hasta romper',
    note: 'Ya están en marcha: el acero se estira y avisa; el metacrilato salta de golpe.',
    build: (b) => {
      const all = [press(b, -0.6, 'Acero'), press(b, 0.45, 'Metacrilato', { material: 4 })];
      for (const machine of all) b.control(machine, 31);
      b.run(...all);
    },
  },
  {
    id: 'hormigon',
    name: 'Hormigón: dos caras',
    note: 'A la izquierda lo estiran y a la derecha lo aplastan: mira cuánto aguanta cada uno. Con E la paras, y con E otra vez empieza con otro nuevo.',
    build: (b) => {
      const all = [
        press(b, -0.6, 'Estirado', { material: 6, way: 0 }),
        press(b, 0.45, 'Aplastado', { material: 6, way: 1 }),
      ];
      for (const machine of all) b.control(machine, 1);
      b.run(...all);
    },
  },
  {
    id: 'pisos',
    name: 'Cada edificio, su ritmo',
    note: 'Pulsa E en la mesa y cambia la frecuencia con la rueda: 1 Hz tira al alto y 3,3 Hz al bajo.',
    build: (b) => {
      const { table, top } = shakingTable(b, 0, { width: 1.5, amplitude: 45 });
      building(b, [-0.42, top], table, 'Diez pisos', { floors: 10, height: 0.8 });
      building(b, [0, top], table, 'Cinco pisos', { floors: 5, height: 0.5 });
      building(b, [0.42, top], table, 'Tres pisos', { floors: 3, height: 0.36 });
      b.control(table, 0.4);
    },
  },
  {
    id: 'contrapeso',
    name: 'El truco del contrapeso',
    note: 'Dos rascacielos iguales. El de la derecha lleva arriba una bola enorme que le quita el vaivén.',
    build: (b) => {
      const { table, top } = shakingTable(b, 0, { width: 1.5, amplitude: 45 });
      building(b, [-0.35, top], table, 'Sin contrapeso', { floors: 10, height: 0.8 });
      building(b, [0.35, top], table, 'Con contrapeso', { floors: 10, height: 0.8, damper: 1 });
      b.control(table, 1);
      b.run(table);
    },
  },
  {
    id: 'temblor',
    name: 'Terremoto',
    note: 'Pulsa P: tiembla el suelo con una torre de bloques encima. El sismógrafo lo dibuja.',
    build: (b) => {
      const { table, top } = shakingTable(b, 0, { width: 1.5, amplitude: 60, motion: 1 });
      for (let floor = 0; floor < 5; floor++) {
        b.rest('primitive.box', [-0.35, top + floor * 0.12, 0], {
          name: `Bloque ${floor + 1}`,
          materialId: 'concrete',
          params: { width: 0.12, height: 0.12, depth: 0.12 },
        });
      }
      // La misma piedra, puesta como una pirámide.
      for (const [floor, w] of [0.4, 0.26, 0.12].entries()) {
        b.rest('primitive.box', [0.1, top + floor * 0.12, 0], {
          name: `Escalón ${floor + 1}`,
          materialId: 'concrete',
          params: { width: w, height: 0.12, depth: w },
        });
      }
      const paper = b.rest('ground.seismograph', [0.52, top, 0], { name: 'Sismógrafo' });
      b.link('weld', paper, table);
      b.control(table, 2.4);
    },
  },
];
