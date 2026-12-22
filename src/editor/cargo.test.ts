import { expect, it } from 'vitest';
import { createEntity } from '@/entities/registry';
import { placeFragment } from './placeFragment';

const car = createEntity('vehicle.kart', { transform: { position: [0, 0.451, 0] } });
const options = { yaw: 0, grid: 0.05, scale: 1, magnet: true };

it.each(['motor.combustion', 'motor.traction', 'electric.pack', 'primitive.box'])(
  '%s, al ponerlo en un coche desde la biblioteca, queda sujeto a él',
  (type) => {
    const hit = { target: car, point: [0, 0.253, 0.74], normal: [0, 1, 0] } as const;
    const piece = createEntity(type);
    const { fragment } = placeFragment(
      { entities: [piece], connections: [], controls: {}, programs: {} },
      hit,
      options,
      [car],
    );
    expect(fragment.connections).toMatchObject([{ kind: 'weld', a: piece.id, b: car.id }]);
  },
);
