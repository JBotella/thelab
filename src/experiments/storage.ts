import { Bench } from './Bench';

/** m a los que está el depósito de arriba. */
export const TOWER = 5;

/**
 * Una casa que guarda energía con agua: la placa da luz y llena la batería, y con lo que sobra una
 * bomba sube agua a una torre. De noche, el agua baja por una central. El origen, en el suelo.
 */
export function createWaterStorage() {
  const b = new Bench();
  const fixed = (name: string, params: Record<string, number>) => ({
    name,
    anchored: true,
    params,
  });
  const low = b.rest(
    'fluid.tank',
    [-2.4, 0, -0.9],
    fixed('Depósito de abajo', { radius: 0.35, height: 0.5, fill: 70, float: 10 }),
  );
  const pump = b.rest(
    'fluid.pump',
    [-1.3, 0, -1.2],
    fixed('Bomba', { pressure: 0.8, flow: 3, voltage: 12 }),
  );
  b.frame([0.8, TOWER, 0.8], [0, TOWER / 2, -1.5], 'concrete');
  const high = b.rest(
    'fluid.tank',
    [0, TOWER, -1.5],
    fixed('Depósito de arriba', { radius: 0.3, height: 0.45, fill: 0 }),
  );
  const plant = b.rest('electric.hydro', [1.7, 0, -1], fixed('Central de agua', { flow: 2.5 }));
  b.control(plant, 0);
  b.join('pipe', low, 'abajo', pump, 'a');
  b.join('pipe', pump, 'b', high, 'arriba');
  b.join('pipe', high, 'abajo', plant, 'a');
  b.join('pipe', plant, 'b', low, 'arriba');

  const board = b.rest('electric.switchboard', [0, 0, 0.9], fixed('Cuadro', { surplus: 1 }));
  const panel = b.rest('electric.solar', [-1.9, 0, 1.4], fixed('Placa', { width: 1.6, depth: 1 }));
  const battery = b.rest(
    'electric.battery',
    [1.4, 0, 1],
    fixed('Batería', { capacity: 2, charge: 93 }),
  );
  const lamp = b.rest('electric.bulb', [0.3, 0, 2.3], fixed('Luz', { power: 60 }));
  for (const [piece, port] of [
    [battery, 'battery'],
    [panel, 'sun'],
    [plant, 'water'],
  ] as const) {
    b.join('wire', piece, '+', board, `${port}+`);
    b.join('wire', piece, '-', board, `${port}-`);
  }
  b.join('wire', board, 'out1+', lamp, 'a');
  b.join('wire', lamp, 'b', board, 'out1-');
  // El flotador de abajo hace de interruptor: sin agua que subir, la bomba no gasta.
  b.join('wire', board, 'out3+', low, 'a');
  b.join('wire', low, 'b', pump, '+');
  b.join('wire', pump, '-', board, 'out3-');
  return b.fragment;
}
