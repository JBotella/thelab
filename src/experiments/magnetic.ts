import { quatFromEuler } from '@/core/math';
import type { EntityRecord } from '@/entities/types';
import type { Bench, Experiment } from './Bench';

/** Largo de los hilos de prueba. */
const WIRE = 0.5;
const ALONG_Z = quatFromEuler(0, Math.PI / 2, 0);
const UP = quatFromEuler(0, 0, Math.PI / 2);
const DOWN = quatFromEuler(0, 0, -Math.PI / 2);

/** Una brújula debajo de un hilo que va de norte a sur, con su fuente. */
export function oersted(b: Bench, voltage: number) {
  const supply = b.rest('electric.supply', [-0.6, 0, 0], {
    anchored: true,
    params: { width: 0.28, height: 0.17, depth: 0.22, limit: 30 },
  });
  const wire = b.hang(
    'magnet.wire',
    [0.1, 0.065, 0],
    { name: 'Hilo', anchored: true, params: { length: WIRE, radius: 0.006 } },
    ALONG_Z,
  );
  for (const z of [-0.2, 0.2]) b.frame([0.03, 0.055, 0.01], [0.1, 0.0275, z], 'plastic-white');
  const compass = b.rest('magnet.compass', [0.1, 0, 0], {
    name: 'Brújula',
    anchored: true,
    params: { radius: 0.07 },
  });
  b.join('wire', supply, '+', wire, '+');
  b.join('wire', wire, '-', supply, '-');
  b.control(supply, voltage);
  return { supply, wire, compass };
}

/** Un rotor con sus dos imanes al lado, si se le ponen. */
export function rotorSet(b: Bench, x: number, z: number, withMagnets: boolean, name = 'Rotor') {
  const rotor = b.rest('magnet.rotor', [x, 0, z], { name, anchored: true });
  if (withMagnets) for (const side of [-1, 1]) bringMagnet(b, [x + side * 0.075, z]);
  return rotor;
}

/** Un imán de pie en su soporte, a la altura de la bobina, con el norte hacia la derecha. */
export function bringMagnet(
  b: Bench,
  [x, z]: readonly [number, number],
  name = 'Imán',
): EntityRecord {
  b.frame([0.05, 0.055, 0.03], [x, 0.0275, z], 'plastic-white');
  return b.hang('magnet.bar', [x, 0.07, z], {
    name,
    anchored: true,
    params: { length: 0.07, radius: 0.015, kind: 2 },
  });
}

export const magnetic: readonly Experiment[] = [
  {
    id: 'limaduras',
    name: 'Dibujar el campo',
    note: 'Las limaduras se ponen en la dirección del campo. A la izquierda los imanes se atraen; a la derecha se repelen.',
    build: (b) => {
      for (const [x, turned] of [
        [-0.45, false],
        [0.45, true],
      ] as const) {
        b.rest('magnet.filings', [x, 0, 0], { anchored: true, params: { width: 0.7, depth: 0.5 } });
        for (const side of [-1, 1]) {
          const flipped = turned && side > 0;
          b.rest(
            'magnet.bar',
            [x + side * 0.14, 0, 0],
            { anchored: true, params: { length: 0.12, radius: 0.012, kind: 1 } },
            flipped ? quatFromEuler(0, Math.PI, 0) : undefined,
          );
        }
      }
    },
  },
  {
    id: 'oersted',
    name: 'Corriente y brújula',
    note: 'Sube la tensión de la fuente con la rueda: la corriente del hilo desvía la aguja.',
    build: (b) => {
      const { supply } = oersted(b, 0);
      b.run(supply);
    },
  },
  {
    id: 'tubos',
    name: 'Caída frenada',
    note: 'Pulsa P: los dos imanes son iguales, pero en el tubo de cobre el suyo baja despacio, sin tocarlo.',
    build: (b) => {
      for (const [x, materialId, name] of [
        [-0.3, 'copper', 'cobre'],
        [0.3, 'acrylic', 'plástico'],
      ] as const) {
        const [height, low] = [0.7, 0.16];
        b.hang('primitive.tube', [x, low + height / 2, 0], {
          name: `Tubo de ${name}`,
          anchored: true,
          materialId,
          params: { radius: 0.024, height, thickness: 0.005 },
        });
        b.frame([0.03, low + height, 0.03], [x, (low + height) / 2, -0.045]);
        b.hang(
          'magnet.bar',
          [x, low + height + 0.03, 0],
          { name: `Imán del ${name}`, params: { length: 0.03, radius: 0.012, kind: 2 } },
          UP,
        );
      }
    },
  },
  {
    id: 'levitar',
    name: 'Imán que flota',
    note: 'Pulsa P: los polos iguales se repelen, y el imán de arriba se queda en el aire.',
    build: (b) => {
      b.rest('primitive.tube', [0, 0, 0], {
        name: 'Tubo',
        anchored: true,
        materialId: 'acrylic',
        params: { radius: 0.025, height: 0.4, thickness: 0.005 },
      });
      const params = { length: 0.03, radius: 0.018, kind: 0 };
      b.hang('magnet.bar', [0, 0.016, 0], { name: 'Imán de abajo', anchored: true, params }, UP);
      b.hang('magnet.bar', [0, 0.25, 0], { name: 'Imán que flota', params }, DOWN);
    },
  },
  {
    id: 'electroiman',
    name: 'Grúa magnética',
    note: 'Pulsa P y sube la tensión con la rueda: el electroimán levanta el acero. A cero, lo suelta.',
    build: (b) => {
      const supply = b.rest('electric.supply', [-0.6, 0, 0], {
        anchored: true,
        params: { width: 0.28, height: 0.17, depth: 0.22 },
      });
      b.frame([0.04, 0.5, 0.04], [0.45, 0.25, 0]);
      b.frame([0.49, 0.04, 0.04], [0.225, 0.5, 0]);
      const coil = b.hang('magnet.coil', [0.1, 0.42, 0], { name: 'Electroimán', anchored: true });
      b.frame([0.12, 0.31, 0.12], [0.1, 0.155, 0], 'wood');
      b.rest('primitive.cylinder', [0.1, 0.31, 0], {
        name: 'Acero',
        materialId: 'steel',
        params: { radius: 0.03, height: 0.04 },
      });
      b.join('wire', supply, '+', coil, '+');
      b.join('wire', coil, '-', supply, '-');
      b.control(supply, 0);
    },
  },
  {
    id: 'motor',
    name: 'Motor y dinamo',
    note: 'El rotor de la izquierda es un motor. La correa mueve el de la derecha, que hace de dinamo: mira los voltios que da.',
    build: (b) => {
      const supply = b.rest('electric.supply', [-0.75, 0, 0.2], {
        anchored: true,
        params: { width: 0.28, height: 0.17, depth: 0.22 },
      });
      const [motor, dynamo] = [
        rotorSet(b, -0.2, 0, true, 'Motor'),
        rotorSet(b, 0.3, 0, true, 'Dinamo'),
      ];
      const pulley = (on: EntityRecord) =>
        b.mount('mechanics.pulley', on, { params: { radius: 0.03, height: 0.02 } });
      b.link('belt', pulley(motor), pulley(dynamo));
      const meter = b.rest('measure.multimeter', [0.75, 0, 0.1], {
        name: 'Voltímetro',
        anchored: true,
      });
      b.join('wire', supply, '+', motor, '+');
      b.join('wire', motor, '-', supply, '-');
      b.join('wire', dynamo, '+', meter, 'a');
      b.join('wire', meter, 'b', dynamo, '-');
      b.control(supply, 6);
      b.run(supply, meter);
    },
  },
];
