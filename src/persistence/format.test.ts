import { terminalsOf } from '@/systems/electricity/terminals';
import { rotate } from '@/core/math';
import { expect, it } from 'vitest';
import { createConnection } from '@/entities/connections';
import { DEFAULT_PROGRAM } from '@/entities/program';
import { createEntity, listParts } from '@/entities/registry';
import type { WorldDocument } from '@/entities/types';
import { CURRENT_VERSION, parseLab, serializeLab } from './format';

const withAllParts = (): WorldDocument => {
  const all = listParts().map(({ type }) => createEntity(type));
  return {
    schemaVersion: 8,
    connections: {},
    running: [],
    controls: {},
    programs: {},
    id: 'prueba',
    name: 'Prueba',
    simulation: { gravity: [0, -9.81, 0] },
    entities: Object.fromEntries(all.map((entity) => [entity.id, entity])),
  };
};

/** Guarda, modifica el JSON a mano y vuelve a leer. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- se estropea a propósito
function tamper(change: (world: any) => void) {
  const file = JSON.parse(serializeLab(withAllParts(), 1));
  change(file.world);
  return () => parseLab(JSON.stringify(file));
}
const first = (world: { entities: object }) => Object.values(world.entities)[0];

it('guardar y cargar devuelve exactamente lo mismo', () => {
  const world = withAllParts();
  expect(parseLab(serializeLab(world, 123))).toEqual({
    app: 'the-lab',
    savedAt: 123,
    damaged: 0,
    world,
  });
});

it('rechaza archivos dañados o ajenos con un mensaje', () => {
  expect(() => parseLab('hola')).toThrow('no es JSON');
  expect(() => parseLab('{"app":"otra"}')).toThrow('no es de THE LAB');
  expect(tamper((w) => (w.id = '../../x'))).toThrow('identificador');
  expect(tamper((w) => (first(w).transform.position = [0, null, 0]))).toThrow('posición');
  expect(tamper((w) => (first(w).type = 'nave.espacial'))).toThrow('nave.espacial');
  expect(tamper((w) => (w.schemaVersion = CURRENT_VERSION + 1))).toThrow('más nueva');
});

it('completa los parámetros que falten y respeta los límites', () => {
  const { world } = tamper((w) => (first(w).params = { width: 1e9 }))();
  expect(first(world).params).toEqual({ width: 20, height: 1, depth: 1 });
});

it('abre laboratorios de la versión 1', () => {
  const { world } = tamper((w) => {
    w.schemaVersion = 1;
    for (const entity of Object.values<{ anchored?: boolean }>(w.entities)) delete entity.anchored;
  })();
  expect(world.schemaVersion).toBe(CURRENT_VERSION);
  expect(first(world).anchored).toBe(false);
});

it('los laboratorios sin electricidad se abren con los mandos de serie', () => {
  const { world } = tamper((w) => {
    w.schemaVersion = 3;
    delete w.controls;
  })();
  expect(world.controls).toEqual({});
});

it('guarda cables y mandos, y un cable dañado no impide abrir el resto', () => {
  const { entities } = withAllParts();
  const idOf = (type: string) => Object.values(entities).find((e) => e.type === type)!.id;
  const [battery, supply] = [idOf('electric.battery'), idOf('electric.supply')];
  const wire = createConnection('wire', battery, supply, { terminals: ['+', '-'] });
  const world: WorldDocument = {
    ...withAllParts(),
    entities,
    connections: { [wire.id]: wire },
    controls: { [supply]: 24 },
  };
  expect(parseLab(serializeLab(world, 1)).world).toEqual(world);

  const broken = { ...wire, terminals: ['+', 'x'] as const };
  const file = serializeLab({ ...world, connections: { [wire.id]: broken } }, 1);
  const opened = parseLab(file);
  expect(opened.damaged).toBe(1);
  expect(opened.world).toEqual({ ...world, connections: {} });
  const excessive = serializeLab({ ...world, controls: { [supply]: 1e9, [battery]: 3 } }, 1);
  expect(parseLab(excessive).world.controls).toEqual({ [supply]: 60 });
});

it('guarda el clima y las luces', () => {
  const base = withAllParts();
  const simulation = {
    ...base.simulation,
    hour: 20,
    pace: 600,
    date: '2026-12-30',
    place: { name: 'Madrid', latitude: 40.42, longitude: -3.7, zone: 'Europe/Madrid' },
    wind: 7,
    gusts: 0.6,
    clouds: 0.5,
    rain: 12,
    lights: { hall: false, yard: true },
  };
  const world: WorldDocument = { ...base, simulation };
  expect(parseLab(serializeLab(world, 1)).world).toEqual(world);
});

it('un cable puede ir de un borne a otro de la misma pieza, y el laboratorio se vuelve a abrir', () => {
  const panel = createEntity('electric.solar');
  const [a, b] = terminalsOf(panel).map(({ id }) => id) as [string, string];
  const loop = createConnection('wire', panel.id, panel.id, { terminals: [a, b] });
  const world: WorldDocument = {
    ...withAllParts(),
    entities: { [panel.id]: panel },
    connections: { [loop.id]: loop },
  };
  expect(parseLab(serializeLab(world, 1))).toMatchObject({ damaged: 0, world });
});

it('conserva los programas y rechaza los que no entiende', () => {
  const world = withAllParts();
  const chip = Object.values(world.entities).find(({ type }) => type === 'automation.controller')!;
  const program = DEFAULT_PROGRAM.map((rule) => ({ ...rule, mode: 'blink' as const, seconds: 2 }));
  const programmed = { ...world, programs: { [chip.id]: program } };
  expect(parseLab(serializeLab(programmed, 1)).world.programs).toEqual({ [chip.id]: program });

  const idOfChip = (w: WorldDocument) =>
    Object.values(w.entities).find(({ type }) => type === 'automation.controller')!.id;
  const withRule = (rule: object) =>
    tamper((w) => (w.programs = { [idOfChip(w)]: [{ ...DEFAULT_PROGRAM[0], ...rule }] }));
  expect(withRule({ mode: 'explotar' })).toThrow('programa');
  expect(withRule({ conditions: [{ signal: 'E9', on: true }] })).toThrow('programa');
  const { programs } = withRule({ seconds: -5 })().world;
  const [rules] = Object.values(programs);
  expect(rules).toHaveLength(4);
  expect(rules![0]!.seconds).toBe(0.1);
});

it('los laboratorios sin automatización se abren sin programas', () => {
  const { world } = tamper((w) => {
    w.schemaVersion = 4;
    delete w.programs;
  })();
  expect(world.programs).toEqual({});
});

it('lo que había en las mesas de precisión y de taller se va con ellas a la pared este', () => {
  const [part, tool] = [
    createEntity('primitive.box', { transform: { position: [-4, 1, -7] } }),
    createEntity('primitive.box', { transform: { position: [-7, 1, 7] } }),
  ];
  const world = {
    ...withAllParts(),
    entities: { [part.id]: part, [tool.id]: tool },
    connections: {},
  };
  const text = JSON.stringify(
    JSON.parse(serializeLab(world, 1), (key, value: unknown) =>
      key === 'schemaVersion' ? 7 : value,
    ),
  );
  const moved = parseLab(text).world.entities;
  const at = (id: string) => moved[id]!.transform.position.map((v) => +v.toFixed(3));
  expect(at(part.id)).toEqual([11, 1, 3.4]);
  expect(at(tool.id)).toEqual([11, 1, 0.5]);
});

it('lo que había en las mesas de química y electrónica se va con ellas a su sala', () => {
  const at = (x: number, y: number, z: number) =>
    createEntity('primitive.box', { transform: { position: [x, y, z] } });
  const [vessel, post, chip, crate] = [at(11, 1, 5), at(11, 3.5, 5), at(-6, 1, 7), at(0, 1, 7)];
  const fixed = createConnection('spring', vessel.id, null, { anchorB: [11, 0.92, 5] });
  const held = createConnection('weld', post.id, vessel.id);
  const old = (id: string) =>
    JSON.parse(
      serializeLab(
        {
          ...withAllParts(),
          id,
          entities: Object.fromEntries([vessel, post, chip, crate].map((e) => [e.id, e])),
          connections: { [fixed.id]: fixed, [held.id]: held },
        },
        1,
      ),
      (key, value: unknown) => (key === 'schemaVersion' ? 5 : value),
    ) as object;
  const { world } = parseLab(JSON.stringify(old('viejo')));
  const placeOf = ({ id }: { id: string }) => {
    const [x, , z] = world.entities[id]!.transform.position;
    return [x.toFixed(2), z.toFixed(2)];
  };
  // De la nave a su sala, y de aquella sala a la del fondo, girando para quedar de cara a la puerta.
  expect(placeOf(vessel)).toEqual(['1.65', '-16.30']);
  expect(placeOf(post)).toEqual(['1.65', '-16.30']);
  expect(placeOf(chip)).toEqual(['-6.60', '-16.30']);
  expect(placeOf(crate)).toEqual(['0.00', '7.00']);
  const front = (id: string) => rotate(world.entities[id]!.transform.rotation, [-1, 0, 0]);
  expect(front(vessel.id)[2]).toBeCloseTo(1);
  expect(front(chip.id)[0]).toBeCloseTo(1);
  const [x, y, z] = world.connections[fixed.id]!.anchorB;
  expect([x, y, z].map((v) => v.toFixed(2))).toEqual(['1.65', '0.92', '-16.30']);

  const lesson = parseLab(JSON.stringify(old('leccion-x'))).world;
  expect(lesson.entities[vessel.id]!.transform.position[0]).toBe(11);
});
