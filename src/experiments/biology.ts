import type { Bench, Experiment } from './Bench';

export const microscope = (b: Bench, x: number, sample: number, name = 'Microscopio') =>
  b.rest('biology.microscope', [x, 0, 0], { name, anchored: true, params: { sample } });

export const dish = (b: Bench, x: number, name: string, params: Record<string, number> = {}) =>
  b.rest('biology.dish', [x, 0, 0], { name, anchored: true, params });

export const waterweed = (b: Bench, x: number, name = 'Elodea', carbon = 100) =>
  b.rest('biology.waterweed', [x, 0, 0], { name, anchored: true, params: { carbon } });

export const biology: readonly Experiment[] = [
  {
    id: 'celulas',
    name: 'De qué estamos hechos',
    note: 'A la izquierda, piel de cebolla; a la derecha, sangre. Cambia de objetivo con la rueda.',
    build: (b) => {
      b.control(microscope(b, -0.45, 0, 'Cebolla'), 1);
      b.control(microscope(b, 0.45, 1, 'Sangre'), 3);
    },
  },
  {
    id: 'charca',
    name: 'Una gota de charca',
    note: 'Paramecios que nadan y algas en fila. Al lado, las bacterias de un yogur: mira cuánto más pequeñas son.',
    build: (b) => {
      b.control(microscope(b, -0.45, 2, 'Charca'), 1);
      b.control(microscope(b, 0.45, 4, 'Yogur'), 3);
    },
  },
  {
    id: 'nevera',
    name: 'Para qué sirve la nevera',
    note: 'El mismo cultivo a 4, a 20 y a 37 °C, y otro con antibiótico. Va acelerado: media hora por segundo.',
    build: (b) => {
      const all = [
        dish(b, -0.6, 'Nevera', { celsius: 4 }),
        dish(b, -0.2, 'Cocina', { celsius: 20 }),
        dish(b, 0.2, 'Cuerpo'),
        dish(b, 0.6, 'Con antibiótico', { antibiotic: 1 }),
      ];
      for (const plate of all) b.control(plate, 1800);
      b.run(...all);
    },
  },
  {
    id: 'semillas',
    name: 'Semillas y luz',
    note: 'Judías con luz, a oscuras y con la luz de un lado, y un girasol. Pasan dos días por segundo.',
    build: (b) => {
      const all = (
        [
          ['Con luz', {}],
          ['A oscuras', { light: 0 }],
          ['Luz de lado', { from: 1 }],
          ['Girasol', { species: 1 }],
        ] as const
      ).map(([name, params], i) =>
        b.rest('biology.plant', [-0.6 + i * 0.4, 0, 0], { name, anchored: true, params }),
      );
      for (const pot of all) b.control(pot, 172_800);
      b.run(...all);
    },
  },
  {
    id: 'elodea',
    name: 'Burbujas de oxígeno',
    note: 'Sube la lámpara con la rueda y cuenta las burbujas. La de la derecha está en agua sin CO₂.',
    build: (b) => {
      b.control(waterweed(b, -0.4), 40);
      b.control(waterweed(b, 0.35, 'Sin CO₂', 0), 40);
    },
  },
];
