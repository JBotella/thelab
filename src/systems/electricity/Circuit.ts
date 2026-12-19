import { Cholesky } from '@/core/cholesky';
import { distance } from '@/core/math';
import type { ConnectionId, ConnectionRecord } from '@/entities/connections';
import { DEFAULT_PROGRAM } from '@/entities/program';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import {
  Branch,
  Controller,
  createDevice,
  Fatigue,
  MotorDevice,
  SensorContact,
  type Device,
  type ElectricalReading,
  type MotorCommand,
} from './devices';
import { cableEnd, controlOf, isCable, portOf, toWorld } from './terminals';

/** Ω·m del cobre. */
const COPPER = 1.72e-8;
/** Un cable nunca va del todo recto. */
const SLACK = 1.1;
/** A/mm² que acaban fundiendo un cable. */
const MELTING_DENSITY = 100;
/** Siemens a tierra en cada nudo: lo que no está conectado a nada también tiene solución. */
const LEAK = 1e-7;
/** Veces que se repite un paso porque alguna pieza ha cambiado de estado. */
const MAX_ROUNDS = 30;

/** Un cable de enchufe lleva dos hilos. */
class Cable {
  readonly fatigue = new Fatigue();

  constructor(
    readonly link: ConnectionRecord,
    private readonly resistance: number,
    readonly wires: readonly Branch[],
  ) {}

  prepare(): void {
    for (const wire of this.wires) wire.set(this.fatigue.broken ? 0 : 1 / this.resistance);
  }

  /** A, sin importar el sentido. */
  get current(): number {
    return Math.max(...this.wires.map(({ current }) => Math.abs(current)));
  }

  finish(dt: number): boolean {
    const density = this.current / this.link.params.section!;
    return this.fatigue.apply({ load: (density / MELTING_DENSITY) ** 2, limit: 1, time: 4 }, dt);
  }
}

/** Lo que el jugador acciona sin rehacer el mecanismo. */
export interface Settings extends Pick<WorldDocument, 'controls' | 'programs'> {
  /** Pulsador que mantiene apretado. */
  readonly pressed: EntityId | null;
}

/** Lo último que se ha estropeado: una pieza o un cable. */
export type Failure = { readonly entity: EntityId } | { readonly cable: ConnectionId };

/**
 * Circuito de un mecanismo, resuelto por análisis nodal. Todo se reduce a conductancias y fuentes
 * de corriente, así que la matriz es simétrica y solo se vuelve a factorizar si cambia una
 * conductancia: al accionar un mando o cuando una pieza cambia de estado.
 *
 * Las tensiones son valores eficaces: no distingue entre corriente continua y alterna.
 */
export class Circuit {
  private readonly devices = new Map<EntityId, Device>();
  private readonly cables = new Map<ConnectionId, Cable>();
  private readonly branches: readonly Branch[];
  private readonly size: number;
  private factor: Cholesky | null = null;
  /** Conductancia y relación de cada rama en la última factorización. */
  private readonly factored: Float64Array;
  private failures: Failure[] = [];

  constructor(
    entities: readonly EntityRecord[],
    connections: readonly ConnectionRecord[],
    private readonly parts = new Map(entities.map((entity) => [entity.id, entity])),
  ) {
    const nodes = new Map<string, number>();
    const nodeOf = (id: EntityId, terminal: string) => {
      const key = `${id}:${terminal}`;
      if (!nodes.has(key)) nodes.set(key, nodes.size);
      return nodes.get(key)!;
    };
    const wired = new Set<EntityId>();
    for (const link of connections) {
      const cable = isCable(link) && this.layCable(link, nodeOf);
      if (!cable) continue;
      this.cables.set(link.id, cable);
      wired.add(link.a).add(link.b!);
    }
    for (const { id, type, params } of entities) {
      const electrical = wired.has(id) && getPart(type).electrical?.(params);
      if (!electrical) continue;
      const ports = electrical.ports.map(([a, b]) => [nodeOf(id, a.id), nodeOf(id, b.id)] as const);
      const device = createDevice(electrical.model, ports);
      if (device) this.devices.set(id, device);
    }
    this.size = nodes.size;
    this.branches = [
      ...[...this.devices.values()].flatMap(({ branches }) => branches),
      ...[...this.cables.values()].flatMap(({ wires }) => wires),
    ];
    this.factored = new Float64Array(this.branches.length * 2);
  }

  private layCable(
    link: ConnectionRecord,
    nodeOf: (id: EntityId, terminal: string) => number,
  ): Cable | null {
    const from = this.parts.get(link.a);
    const to = link.b === null ? undefined : this.parts.get(link.b);
    if (!link.terminals || !from || !to) return null;
    const [start, end] = link.terminals;
    const [first, last] = [cableEnd(link, from, start), cableEnd(link, to, end)];
    const [portA, portB] = [portOf(from, start), portOf(to, end)];
    if (!first || !last || !portA || !portB) return null;
    const length = distance(
      toWorld(from.transform, first.point),
      toWorld(to.transform, last.point),
    );
    const resistance = (COPPER * Math.max(length * SLACK, 0.01)) / (link.params.section! * 1e-6);
    const wire = (a: string, b: string) => new Branch([nodeOf(from.id, a), nodeOf(to.id, b)]);
    const wires =
      link.kind === 'cord'
        ? [wire(portA[0].id, portB[0].id), wire(portA[1].id, portB[1].id)]
        : [wire(start, end)];
    return new Cable(link, resistance, wires);
  }

  /** La pieza tiene algún cable. */
  has(id: EntityId): boolean {
    return this.devices.has(id);
  }

  configure(settings: Settings): void {
    for (const [id, device] of this.devices) {
      const entity = this.parts.get(id)!;
      device.control =
        id === settings.pressed
          ? (getPart(entity.type).control?.max ?? 0)
          : controlOf(settings, entity);
      if (device instanceof Controller) device.program = settings.programs[id] ?? DEFAULT_PROGRAM;
    }
  }

  setDetecting(id: EntityId, detecting: boolean): void {
    const device = this.devices.get(id);
    if (device instanceof SensorContact) device.detecting = detecting;
  }

  /** Velocidad del eje de un motor. Si no mueve nada, `null`: gira libre. */
  setSpin(id: EntityId, spin: number | null): void {
    const device = this.devices.get(id);
    if (device instanceof MotorDevice) device.setSpin(spin);
  }

  step(dt: number): void {
    if (this.size === 0) return;
    for (const device of this.devices.values()) device.prepare(dt);
    for (const cable of this.cables.values()) cable.prepare();
    for (let round = 0; round < MAX_ROUNDS; round++) {
      this.solve();
      let changed = false;
      for (const device of this.devices.values()) changed = device.settle() || changed;
      if (!changed) break;
    }
    for (const [entity, device] of this.devices) {
      if (device.finish(dt)) this.failures.push({ entity });
    }
    for (const [id, cable] of this.cables) if (cable.finish(dt)) this.failures.push({ cable: id });
  }

  /** Lo que se ha estropeado desde la última vez que se preguntó. */
  takeFailures(): Failure[] {
    const { failures } = this;
    if (failures.length > 0) this.failures = [];
    return failures;
  }

  /** Arregla una pieza y sus cables. */
  repair(id: EntityId): void {
    this.devices.get(id)?.fatigue.repair();
    for (const { fatigue, link } of this.cables.values()) {
      if (link.a === id || link.b === id) fatigue.repair();
    }
  }

  readingOf(id: EntityId): ElectricalReading | null {
    const device = this.devices.get(id);
    if (!device) return null;
    const cables = [...this.cables.values()];
    const broken =
      device.fatigue.broken ||
      cables.some(({ link, fatigue }) => fatigue.broken && (link.a === id || link.b === id));
    return { ...device.read(), broken };
  }

  /** La pieza en sí, sin contar sus cables. */
  isBroken(id: EntityId): boolean {
    return this.devices.get(id)?.fatigue.broken ?? false;
  }

  /** A que lleva un cable, sin importar el sentido; null si se ha fundido. */
  cableCurrent(id: ConnectionId): number | null {
    const cable = this.cables.get(id);
    if (!cable) return 0;
    return cable.fatigue.broken ? null : cable.current;
  }

  motorCommand(id: EntityId): MotorCommand {
    const device = this.devices.get(id);
    return device instanceof MotorDevice ? device.command : { speed: 0, gain: 0 };
  }

  private solve(): void {
    const { branches, factored } = this;
    if (
      !this.factor ||
      branches.some((b, i) => b.conductance !== factored[i * 2] || b.ratio !== factored[i * 2 + 1])
    ) {
      this.factor = this.factorize();
    }
    const injected = new Float64Array(this.size);
    for (const branch of branches) {
      injected[branch.nodes[0]]! += branch.injected;
      injected[branch.nodes[1]]! -= branch.injected;
    }
    const potentials = this.factor.solve(injected);
    for (const branch of branches) {
      const { nodes, input, ratio, conductance } = branch;
      branch.voltage = potentials[nodes[0]]! - potentials[nodes[1]]!;
      branch.inputVoltage = potentials[input[0]]! - potentials[input[1]]!;
      branch.current =
        (branch.voltage - branch.inputVoltage * ratio) * conductance - branch.injected;
    }
  }

  private factorize(): Cholesky {
    const { size } = this;
    const matrix = new Float64Array(size * size);
    for (let i = 0; i < size; i++) matrix[i * size + i] = LEAK;
    this.branches.forEach(({ nodes, input, conductance, ratio }, index) => {
      this.factored[index * 2] = conductance;
      this.factored[index * 2 + 1] = ratio;
      if (conductance === 0) return;
      // Por la rama pasa una corriente proporcional a una combinación de tensiones. Sumar su
      // producto consigo misma mantiene la matriz simétrica y conserva la potencia.
      const weights = [
        [nodes[0], 1],
        [nodes[1], -1],
        ...(ratio === 0 ? [] : [[input[0], -ratio] as const, [input[1], ratio] as const]),
      ] as const;
      for (const [i, wi] of weights) {
        for (const [j, wj] of weights) matrix[i * size + j]! += conductance * wi * wj;
      }
    });
    const factor = new Cholesky(matrix, size);
    for (const device of this.devices.values()) {
      if (device instanceof MotorDevice) device.outside = this.outsideOf(device, factor);
    }
    return factor;
  }

  /** Resistencia equivalente de Thévenin de todo lo que no es el motor. */
  private outsideOf({ branches: [{ nodes }], resistance }: MotorDevice, factor: Cholesky): number {
    const probe = new Float64Array(this.size);
    probe[nodes[0]]! += 1;
    probe[nodes[1]]! -= 1;
    const response = factor.solve(probe);
    // Lo medido es la del motor en paralelo con la del resto.
    const total = response[nodes[0]]! - response[nodes[1]]!;
    const outside = (total * resistance) / (resistance - total);
    // Sin camino de vuelta solo queda la fuga de los nudos.
    return outside > 0 && outside < 0.1 / LEAK ? outside : Infinity;
  }
}
