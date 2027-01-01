import type { Bench, Experiment } from './Bench';

/** Una jeringa apoyada de frente. */
export const syringe = (b: Bench, x: number) =>
  b.rest('gas.syringe', [x, 0, 0], {
    name: 'Jeringa',
    anchored: true,
    params: { radius: 0.06, length: 0.5 },
  });

/** Un vaso con agua, dentro de una campana. */
export function waterInJar(b: Bench, x: number) {
  const jar = b.rest('gas.belljar', [x, 0, 0], {
    name: 'Campana',
    anchored: true,
    params: { radius: 0.18, height: 0.42 },
  });
  const plate = 0.18 * 0.12;
  const water = b.rest('chemistry.beaker', [x, plate, 0], {
    name: 'Agua',
    params: { radius: 0.06, height: 0.14, substance: 0, fill: 45 },
  });
  return { jar, water };
}

export const gases: readonly Experiment[] = [
  {
    id: 'boyle',
    name: 'Apretar un gas',
    note: 'Mueve el émbolo con la rueda y apunta en el cuaderno el volumen y la presión.',
    build: (b) => {
      syringe(b, 0);
    },
  },
  {
    id: 'hervir',
    name: 'Hervir en frío',
    note: 'Pulsa P y enciende la bomba con E: el agua hierve a 20 °C, y se enfría.',
    build: (b) => {
      waterInJar(b, -0.25);
      b.rest('measure.manometer', [0.45, 0, 0], {
        name: 'Aire de la sala',
        anchored: true,
        params: { height: 0.4, reach: 0.18 },
      });
    },
  },
  {
    id: 'pluma',
    name: 'Espuma y plomo',
    note: 'Pulsa P: a la derecha no hay aire, y la espuma cae tan deprisa como el plomo.',
    build: (b) => {
      for (const [x, start, where] of [
        [-0.35, 0, 'con aire'],
        [0.35, 1, 'sin aire'],
      ] as const) {
        b.rest('gas.belljar', [x, 0, 0], {
          name: `Campana ${where}`,
          anchored: true,
          params: { radius: 0.2, height: 1.2, start },
        });
        // Sin aire: la bomba sigue encendida, o volvería a entrar.
        if (start) b.control(b.entities.at(-1)!, 1);
        b.hang('primitive.box', [x - 0.07, 1.12, 0], {
          name: `Espuma ${where}`,
          materialId: 'foam',
          params: { width: 0.09, height: 0.005, depth: 0.12 },
        });
        b.hang('primitive.sphere', [x + 0.08, 1.12, 0], {
          name: `Plomo ${where}`,
          materialId: 'lead',
          params: { radius: 0.02 },
        });
      }
    },
  },
  {
    id: 'globos',
    name: 'Hinchar globos',
    note: 'Apunta a una bombona y abre su llave con la rueda del ratón: el globo se hincha. Ciérrala antes de que reviente.',
    build: (b) => {
      for (const [x, gas, color, name] of [
        [-0.35, 0, 0, 'helio'],
        [0.35, 3, 1, 'CO₂'],
      ] as const) {
        b.rest('gas.bottle', [x, 0, 0], {
          name: `Bombona de ${name}`,
          anchored: true,
          params: { gas, height: 0.42 },
        });
        b.rest('chemistry.balloon', [x, 0.421, 0], {
          name: `Globo de ${name}`,
          params: { gas: 1, color, radius: 0.13 },
        });
      }
    },
  },
  {
    id: 'vapor',
    name: 'Máquina de vapor',
    note: 'Ya está en marcha: espera a que suba la presión y mira cómo mueve la rueda.',
    build: (b) => {
      const engine = b.rest('gas.steam', [0.1, 0, 0], { name: 'Máquina', anchored: true });
      b.mount('primitive.cylinder', engine, {
        name: 'Volante',
        materialId: 'steel',
        params: { radius: 0.12, height: 0.02 },
      });
      b.run(engine);
    },
  },
  {
    id: 'moleculas',
    name: 'Un gas por dentro',
    note: 'Cambia la temperatura con la rueda: a la izquierda hay helio y a la derecha, CO₂.',
    build: (b) => {
      for (const [x, gas, name] of [
        [-0.35, 0, 'helio'],
        [0.35, 3, 'CO₂'],
      ] as const) {
        b.rest('gas.particles', [x, 0, 0], {
          name: `Moléculas de ${name}`,
          anchored: true,
          params: { gas, side: 0.36 },
        });
      }
    },
  },
];
