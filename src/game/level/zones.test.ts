import { expect, it } from 'vitest';
import { lightZones } from '@/entities/simulation';
import { ANNEX, DOME, FIELDS, roomCenter, SIDE_ROOMS, TUNNEL_HALL } from './dimensions';
import { createWorkshop } from './workshop';
import { outbuildingAt, windShare, zoneAt } from './zones';

const level = createWorkshop();

it('cada sala es su zona, y lo que no tiene techo es el patio', () => {
  expect(SIDE_ROOMS.map((room) => zoneAt(roomCenter(room)))).toEqual([
    'electronics',
    'chemistry',
    'physics',
    'storage',
  ]);
  expect(zoneAt([0, 1, 0])).toBe('hall');
  expect(zoneAt([0, 1, 20])).toBe('yard');
  expect(zoneAt([0, 9, 0])).toBe('yard');
  expect(zoneAt([0, 6, -12])).toBe('upper');
  expect(zoneAt([16, 6, 4])).toBe('upper');
  expect(zoneAt([DOME.x, 1, DOME.z])).toBe('dome');
  expect(zoneAt([DOME.x + 5, 1, DOME.z - 2])).toBe('dome');
  expect(zoneAt([DOME.x, 9, DOME.z])).toBe('yard');
  expect(zoneAt([DOME.x + 5, 6, DOME.z])).toBe('yard');
  expect(zoneAt([ANNEX.x[0] + 1, 8, ANNEX.z[1] - 1])).toBe('annex');
  expect(zoneAt([ANNEX.x[1] + 1, 1, ANNEX.door.z])).toBe('yard');
  const { x, z, hall, door } = FIELDS;
  expect(zoneAt([door.x, 8, z[1] - 1])).toBe('fields');
  expect(zoneAt([x[1] - 1, 1, z[0] + 1])).toBe('fields');
  expect(zoneAt([x[0] + 1, 1, z[0] + 1])).toBe('darkrooms');
  expect(zoneAt([x[0] + 1, 6, z[0] + 1])).toBe('yard');
  expect(zoneAt([door.x, 1, z[1] + 1])).toBe('yard');
  const { x: across, z: along, height } = TUNNEL_HALL;
  expect(zoneAt([across[0] + 1, height - 1, along[1] - 1])).toBe('tunnel');
  expect(zoneAt([across[1] + 1, 1, along[1] - 1])).toBe('yard');
  // Cada sala, con su luz.
  const rooms = [hall[0] + 1, x[0] + 1, x[1] - 1].flatMap((at) =>
    z.map((end, i) => outbuildingAt([at, 1, end + (i === 0 ? 1 : -1)])),
  );
  expect(rooms).toEqual([2, 2, 3, 4, 5, 6]);
  // El camino que rodea la nave.
  expect(zoneAt([0, 1, -20])).toBe('yard');
  expect(zoneAt([22, 1, 0])).toBe('yard');
});

it('cada zona tiene luminarias que se apagan con ella y un interruptor que se alcanza', () => {
  for (const zone of lightZones) {
    expect(level.pieces.some((piece) => piece.zone === zone)).toBe(true);
    expect(level.stations.some((s) => s.kind === 'light' && s.zone === zone)).toBe(true);
  }
});

it('el viento sopla fuera y solo entra por la persiana abierta', () => {
  expect(windShare([20, 1, 20], 0)).toBe(1);
  expect(windShare([-36, 1, -10], 4)).toBe(0);
  expect(windShare([4, 1, 4], 0)).toBe(0);
  expect(windShare([4, 1, 4], 4)).toBe(1);
  expect(windShare([4, 3, 4], 2)).toBe(0);
  expect(windShare([4, 1, -4], 4)).toBeCloseTo(0.5);
  expect(windShare([-6, 1, 4], 4)).toBe(0);
  expect(windShare([2, 1, -12], 4)).toBe(0);
});
