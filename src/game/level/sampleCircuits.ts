import type { Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { rescaleEntity } from '@/editor/transform';
import { createConnection, type CableKind, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import { IDLE_RULE, type Program } from '@/entities/program';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { benchScaleOf } from '@/entities/benchScale';
import { ELECTRONICS, HALF_D, HALF_W, roomCenter } from './dimensions';

const UP: Vec3 = [0, 1, 0];
/** Tablero de la mesa de electrónica. */
const TOP = 0.924;
/** Lo que sobresale el revestimiento de las paredes a la altura de los enchufes. */
const PANEL = 0.06;
const OUTLET_HEIGHT = 1.06;
/** La pared que tiene detrás la mesa. */
const BACK = ELECTRONICS.z[0];
/** Centro de la mesa. */
const CENTER = roomCenter(ELECTRONICS)[0];

const place = (type: string, point: Vec3, normal: Vec3, scale = 1, options: EntityOptions = {}) =>
  placePart(
    rescaleEntity(createEntity(type, options), scale),
    { target: null, point, normal },
    { yaw: 0, grid: null },
    [],
  ).entity;

const join = (
  kind: CableKind,
  a: EntityRecord,
  from: string,
  b: EntityRecord,
  to: string,
): ConnectionRecord => createConnection(kind, a.id, b.id, { terminals: [from, to] });

/** El pulsador enciende y apaga el LED verde; mientras luce, el rojo parpadea. */
const SAMPLE_PROGRAM: Program = [
  { ...IDLE_RULE, mode: 'toggle', conditions: [{ signal: 'E1', on: true }] },
  { ...IDLE_RULE, mode: 'blink', conditions: [{ signal: 'S1', on: true }], seconds: 0.5 },
  IDLE_RULE,
  IDLE_RULE,
];

/**
 * Enchufes en las paredes y tres circuitos en la mesa de electrónica: una bombilla con batería e
 * interruptor, otra enchufada a través de un transformador y un microcontrolador con dos LED.
 */
export function createSampleCircuits(): {
  entities: EntityRecord[];
  connections: ConnectionRecord[];
  programs: WorldDocument['programs'];
} {
  const outlet = (x: number, z: number, normal: Vec3) =>
    place('electric.outlet', [x, OUTLET_HEIGHT, z], normal);
  const onBench = (type: string, x: number, z: number, options?: EntityOptions) =>
    place(type, [CENTER - x, TOP, BACK + z], UP, benchScaleOf([{ type }]), options);

  const battery = onBench('electric.battery', 0.55, 1.05);
  const toggle = onBench('electric.switch', 0.35, 1.25);
  const bulb = onBench('electric.bulb', 0.15, 1.05);

  const source = outlet(CENTER + 0.35, BACK + PANEL, [0, 0, 1]);
  const transformer = onBench('electric.transformer', -0.2, 1.05);
  const lamp = onBench('electric.bulb', -0.45, 1.2);

  const supply = onBench('electric.battery', 1.5, 1);
  const chip = onBench('automation.controller', 1.22, 1.05);
  const button = onBench('automation.button', 1.4, 1.28);
  const green = onBench('electronic.led', 0.86, 1.05, { params: { color: 1 } });
  const red = onBench('electronic.led', 0.86, 1.25, { params: { color: 0 } });
  const resistors = [1.05, 1.25].map((z) => onBench('electric.resistor', 1, z));

  return {
    programs: { [chip.id]: SAMPLE_PROGRAM },
    entities: [
      supply,
      chip,
      button,
      green,
      red,
      ...resistors,
      battery,
      toggle,
      bulb,
      source,
      transformer,
      lamp,
      outlet(-0.5, HALF_D - PANEL, [0, 0, -1]),
      outlet(HALF_W - PANEL, 3.5, [-1, 0, 0]),
      outlet(0.6, PANEL - HALF_D, [0, 0, 1]),
    ],
    connections: [
      join('wire', supply, '+', chip, '+'),
      join('wire', supply, '-', chip, '-'),
      join('wire', chip, '+', button, 'a'),
      join('wire', button, 'b', chip, 'E1'),
      ...[green, red].flatMap((led, i) => [
        join('wire', chip, `S${i + 1}`, resistors[i]!, 'a'),
        join('wire', resistors[i]!, 'b', led, '+'),
        join('wire', led, '-', chip, '-'),
      ]),
      join('wire', battery, '+', toggle, 'a'),
      join('wire', toggle, 'b', bulb, 'a'),
      join('wire', bulb, 'b', battery, '-'),
      join('cord', source, '+', transformer, 'in+'),
      join('cord', transformer, 'out+', lamp, 'a'),
    ],
  };
}
