import type { Bench, Experiment } from './Bench';

/** Una fuente y un contador que la mira: la punta de su tubo queda a `away` m. */
export function counting(b: Bench, x: number, isotope: number, away: number, name = '') {
  const label = name ? ` ${name}` : '';
  const geiger = b.rest('quantum.geiger', [x + 0.12 + away, 0, 0], {
    name: `Geiger${label}`,
    anchored: true,
  });
  const source = b.rest('quantum.source', [x, 0, 0], {
    name: `Fuente${label}`,
    anchored: true,
    params: { isotope, radius: 0.018 },
  });
  return { geiger, source };
}

export const photocell = (b: Bench, x = 0) =>
  b.rest('quantum.photocell', [x, 0, 0], { name: 'Célula', anchored: true });

export const quantum: readonly Experiment[] = [
  {
    id: 'rayos',
    name: 'Alfa, beta y gamma',
    note: 'Tres fuentes y tres contadores, con un papel en medio: solo para los alfa. Cambia las pantallas en el inspector.',
    build: (b) => {
      for (const [i, name] of ['alfa', 'beta', 'gamma'].entries()) {
        const x = -0.85 + i * 0.65;
        // Los alfa no llegan ni a 4 cm: el contador va casi pegado.
        const away = i === 0 ? 0.036 : 0.1;
        counting(b, x, i, away, name);
        b.rest('quantum.shield', [x + (i === 0 ? 0.0282 : 0.06), 0, 0], {
          name: `Pantalla ${name}`,
          anchored: true,
          params: { height: 0.06 },
        });
      }
    },
  },
  {
    id: 'mitad',
    name: 'La vida media',
    note: 'Protactinio recién hecho: cada 70 segundos marca la mitad. Pulsa E en la fuente para preparar otro.',
    build: (b) => {
      counting(b, -0.1, 3, 0.05);
    },
  },
  {
    id: 'niebla',
    name: 'Ver lo invisible',
    note: 'A la izquierda, lo que nos cruza cada segundo. A la derecha, una fuente de americio en el centro.',
    build: (b) => {
      b.rest('quantum.cloud', [-0.4, 0, 0], { name: 'Cámara vacía', anchored: true });
      const cloud = b.rest('quantum.cloud', [0.4, 0, 0], { name: 'Cámara', anchored: true });
      b.rest('quantum.source', [0.4, cloud.transform.position[1] - 0.009, 0], {
        name: 'Americio',
        anchored: true,
        params: { radius: 0.012 },
      });
    },
  },
  {
    id: 'rendijas',
    name: 'Grano a grano',
    note: 'La luz llega de fotón en fotón, y aun así forma franjas. A la derecha se mira por qué rendija pasa cada uno.',
    build: (b) => {
      for (const [x, watched, name] of [
        [-0.55, 0, 'Sin mirar'],
        [0.55, 1, 'Mirando'],
      ] as const) {
        b.control(
          b.rest('quantum.slits', [x, 0, 0], { name, anchored: true, params: { watched } }),
          300,
        );
      }
    },
  },
  {
    id: 'fotoelectrico',
    name: 'Luz que arranca electrones',
    note: 'Cambia el color con la rueda, de rojo a violeta: hasta que no llega a cierto color, no sale nada.',
    build: (b) => {
      photocell(b);
    },
  },
];
