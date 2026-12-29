import { quatFromEuler, type Vec3 } from '@/core/math';
import type { Bench, Experiment } from './Bench';

/** Altura del rayo de una barrera de 40 cm apoyada en la mesa. */
const BEAM = 0.352;

/** Un péndulo que corta el rayo de su barrera. `length`: del punto de giro al centro de la bola. */
export function pendulum(b: Bench, x: number, length: number, name: string, tilt = 0.17) {
  const pivot: Vec3 = [x, BEAM + length, 0];
  const radius = 0.03;
  const gate = b.rest('measure.photogate', [x, 0, 0], {
    name: `Barrera ${name}`,
    anchored: true,
    params: { flag: 6, shows: 2 },
  });
  // El soporte, a un lado: el péndulo oscila de atrás adelante.
  const top = pivot[1] + 0.02;
  b.frame([0.03, top + 0.02, 0.03], [x + 0.24, (top + 0.02) / 2, 0]);
  const arm = b.frame([0.28, 0.03, 0.03], [x + 0.115, top, 0]);
  const ball = b.hang(
    'primitive.sphere',
    [x, pivot[1] - length * Math.cos(tilt), length * Math.sin(tilt)],
    { name: `Péndulo ${name}`, materialId: 'steel', params: { radius } },
  );
  const toward: Vec3 = [0, radius * Math.cos(tilt), -radius * Math.sin(tilt)];
  b.link(
    'rope',
    ball,
    arm,
    { anchorA: toward, anchorB: [x - (x + 0.115), -0.02, 0] },
    { diameter: 2, strength: 500 },
  );
  return { gate, ball };
}

/** Fuente, resistencia y un amperímetro ya puesto en el camino. Falta, o no, el voltímetro. */
export function ohmCircuit(b: Bench, resistance: number, withVoltmeter: boolean) {
  const supply = b.rest('electric.supply', [-0.55, 0, 0], {
    anchored: true,
    params: { width: 0.3, height: 0.18, depth: 0.24 },
  });
  const load = b.rest('electric.resistor', [0.45, 0, 0.1], {
    name: 'Resistencia misteriosa',
    anchored: true,
    params: { length: 0.2, radius: 0.035, resistance, power: 200 },
  });
  const amps = b.rest('measure.multimeter', [0, 0, 0.1], {
    name: 'Amperímetro',
    anchored: true,
    params: { mode: 1 },
  });
  const volts = b.rest('measure.multimeter', [0.45, 0, -0.35], {
    name: 'Voltímetro',
    anchored: true,
    params: { mode: 0 },
  });
  b.join('wire', supply, '+', amps, 'a');
  b.join('wire', amps, 'b', load, 'a');
  b.join('wire', load, 'b', supply, '-');
  if (withVoltmeter) {
    b.join('wire', volts, 'a', load, 'a');
    b.join('wire', volts, 'b', load, 'b');
  }
  return { supply, load, amps, volts };
}

export const measuring: readonly Experiment[] = [
  {
    id: 'pendulos',
    name: 'Péndulos',
    note: 'Ponlos en marcha con E: cada barrera marca lo que tarda su péndulo en ir y volver.',
    build: (b) => {
      [0.25, 0.5, 1].forEach((length, i) =>
        pendulum(b, i * 0.75 - 0.75, length, `de ${length * 100} cm`),
      );
    },
  },
  {
    id: 'caida',
    name: 'Medir la gravedad',
    note: 'Pulsa P: la caja cruza las dos barreras. Lo que gana de velocidad entre las dos, partido por el tiempo, es g.',
    build: (b) => {
      const turned = quatFromEuler(Math.PI / 2, 0, 0);
      b.frame([0.05, 1.5, 0.05], [0, 0.75, -0.4]);
      for (const [y, name] of [
        [1.15, 'Barrera de arriba'],
        [0.45, 'Barrera de abajo'],
      ] as const) {
        const params = { flag: 8, shows: 1 };
        b.hang('measure.photogate', [0, y, -0.152], { name, anchored: true, params }, turned);
      }
      const side = { width: 0.08, height: 0.08, depth: 0.08 };
      b.hang('primitive.box', [0, 1.4, 0], {
        name: 'Lo que cae',
        materialId: 'steel',
        params: side,
      });
      b.rest('primitive.box', [0, 0, 0], {
        name: 'Alfombrilla',
        anchored: true,
        materialId: 'foam',
        params: { width: 0.3, height: 0.03, depth: 0.3 },
      });
    },
  },
  {
    id: 'ohm',
    name: 'Ley de Ohm',
    note: 'Cambia la tensión de la fuente con la rueda y apunta las dos medidas en el cuaderno.',
    build: (b) => {
      const { supply } = ohmCircuit(b, 47, true);
      b.run(supply);
    },
  },
  {
    id: 'empuje',
    name: 'Empuje del agua',
    note: 'Pulsa P: el dinamómetro de la derecha marca menos, porque el agua empuja hacia arriba.',
    build: (b) => {
      b.frame([0.04, 1.1, 0.04], [-0.45, 0.55, -0.25]);
      b.frame([0.04, 1.1, 0.04], [0.45, 0.55, -0.25]);
      b.frame([0.94, 0.04, 0.04], [0, 1.1, -0.25]);
      b.frame([0.04, 0.04, 0.25], [-0.25, 1.1, -0.125]);
      b.frame([0.04, 0.04, 0.25], [0.25, 1.1, -0.125]);
      for (const [x, name] of [
        [-0.25, 'En el aire'],
        [0.25, 'En el agua'],
      ] as const) {
        const meter = b.hang('measure.dynamometer', [x, 0.93, 0], {
          name: `Dinamómetro: ${name.toLowerCase()}`,
          anchored: true,
        });
        const load = b.hang('primitive.cylinder', [x, 0.22, 0], {
          name,
          materialId: 'aluminium',
          params: { radius: 0.05, height: 0.12 },
        });
        b.link(
          'rope',
          load,
          meter,
          { anchorA: [0, 0.06, 0], anchorB: [0, -0.15, 0] },
          { diameter: 2, strength: 1000 },
        );
      }
      b.rest('chemistry.beaker', [0.25, 0, 0], {
        anchored: true,
        params: { radius: 0.13, height: 0.4, fill: 85 },
      });
    },
  },
  {
    id: 'presion',
    name: 'Presión del agua',
    note: 'Sube o baja un manómetro: cada 10 cm de agua son casi 1 kPa más, sea cual sea el ancho del vaso.',
    build: (b) => {
      [0.1, 0.25, 0.45].forEach((depth, i) => {
        const x = i * 0.62 - 0.55;
        b.rest('chemistry.beaker', [x, 0, 0.1], {
          anchored: true,
          params: { radius: [0.14, 0.1, 0.08][i]!, height: 0.6, fill: 95 },
        });
        // La punta queda a esa profundidad: el agua llega casi al borde.
        b.hang('measure.manometer', [x, 0.558 - depth + 0.38 * 0.75, 0.1], {
          name: `Manómetro a ${depth * 100} cm`,
          anchored: true,
          params: { height: 0.75, reach: 0.24 },
        });
      });
    },
  },
];
