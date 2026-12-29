import type { Bench, Experiment } from './Bench';

/** Pilas iguales en fila, con el más de cada una en el menos de la siguiente. */
export function cellRow(b: Bench, count: number, from = -0.6, left = 2, right = 5) {
  const cells = Array.from({ length: count }, (_, i) =>
    b.rest('separation.cell', [from + i * 0.3, 0, 0], {
      name: count > 1 ? `Pila ${i + 1}` : 'Pila',
      anchored: true,
      params: { left, right },
    }),
  );
  for (const [i, cell] of cells.slice(1).entries()) b.join('wire', cells[i]!, '+', cell, '-');
  return cells;
}

/** Un multímetro que mide tensión, de pie. */
export const voltmeter = (b: Bench, x: number) =>
  b.rest('measure.multimeter', [x, 0, 0], { name: 'Multímetro', anchored: true });

export function electrolysisSet(b: Bench, liquid = 0, x = 0) {
  const supply = b.rest('electric.supply', [x - 0.55, 0, 0], {
    name: 'Fuente',
    anchored: true,
    params: { width: 0.28, height: 0.17, depth: 0.22 },
  });
  const cell = b.rest('separation.electrolysis', [x, 0, 0], {
    name: 'Cuba',
    anchored: true,
    params: { liquid },
  });
  b.join('wire', supply, '+', cell, '+');
  b.join('wire', cell, '-', supply, '-');
  return { supply, cell };
}

export const separation: readonly Experiment[] = [
  {
    id: 'agua',
    name: 'Romper el agua',
    note: 'Pasa corriente por el agua: sale el doble de hidrógeno que de oxígeno. Acelera con la rueda en la cuba.',
    build: (b) => {
      const { supply, cell } = electrolysisSet(b);
      b.control(supply, 12);
      b.control(cell, 20);
    },
  },
  {
    id: 'pilas',
    name: 'Tres pilas y un LED',
    note: 'Una sola da 1,1 V y no basta. Tres en fila dan 3,3 V, y el LED se enciende.',
    build: (b) => {
      const cells = cellRow(b, 3);
      const led = b.rest('electronic.led', [0.4, 0, 0], {
        name: 'LED',
        anchored: true,
        params: { radius: 0.04, forward: 1.8, rating: 0.02 },
      });
      b.join('wire', cells[2]!, '+', led, '+');
      b.join('wire', led, '-', cells[0]!, '-');
      const meter = voltmeter(b, 0.75);
      b.join('wire', cells[0]!, '+', meter, 'a');
      b.join('wire', meter, 'b', cells[0]!, '-');
    },
  },
  {
    id: 'destilar',
    name: 'Destilar vino',
    note: 'Ya está en marcha y acelerado 10 veces: mira cuánto alcohol lleva lo que cae en el vaso.',
    build: (b) => {
      const still = b.rest('separation.still', [0, 0, 0], {
        name: 'Destilador',
        anchored: true,
        params: { height: 0.6 },
      });
      b.control(still, 10);
      b.run(still);
    },
  },
  {
    id: 'cristales',
    name: 'Hacer cristales',
    note: 'El mismo vaso enfriado despacio y deprisa, y uno de sal que se evapora. Va acelerado: un día en segundos.',
    build: (b) => {
      const all = (
        [
          [-0.45, 0, 0, 'Cobre despacio'],
          [0, 0, 1, 'Cobre deprisa'],
          [0.45, 2, 2, 'Sal que se evapora'],
        ] as const
      ).map(([x, salt, way, name]) =>
        b.rest('separation.crystals', [x, 0, 0], { name, anchored: true, params: { salt, way } }),
      );
      for (const glass of all) b.control(glass, 3600);
      b.run(...all);
    },
  },
  {
    id: 'tintas',
    name: 'De qué está hecho el negro',
    note: 'El agua sube por el papel y separa los colores de cada rotulador. Va acelerado 30 veces.',
    build: (b) => {
      const all = ['negro', 'verde', 'naranja', 'permanente'].map((name, ink) =>
        b.rest('separation.paper', [-0.54 + ink * 0.36, 0, 0], {
          name: `Papel ${name}`,
          anchored: true,
          params: { ink, height: 0.36 },
        }),
      );
      for (const paper of all) b.control(paper, 30);
      b.run(...all);
    },
  },
];
