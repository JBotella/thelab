import { distance, type Vec3 } from '@/core/math';
import type { ConnectionId, ConnectionRecord } from '@/entities/connections';
import { DEFAULT_PROGRAM } from '@/entities/program';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import {
  Battery,
  Controller,
  createDevice,
  Fatigue,
  MotorDevice,
  Regulator,
  Resistor,
  SensorContact,
  Solar,
  Switchboard,
  WindSource,
  type Device,
  type ElectricalReading,
  type MotorCommand,
} from './devices';
import { Branch, Network } from '@/systems/network/Network';
import type { SimulationRules } from '@/entities/simulation';
import { cableEnd, controlOf, isCable, portOf, toWorld } from './terminals';

/** Ω·m del cobre. */
const COPPER = 1.72e-8;
/** Un cable nunca va del todo recto. */
const SLACK = 1.1;
/** A/mm² que acaban fundiendo un cable. */
const MELTING_DENSITY = 100;
/** Siemens a tierra en cada nudo: lo que no está conectado a nada también tiene solución. */
const LEAK = 1e-7;
/** Ω entre los bornes de algo empapado, y V a partir de los que eso lo cortocircuita. */
const SOAKED = 5;
export const DANGEROUS = 50;
/** Por lo que se sigue el cable de un cuadro hasta sus baterías. */
const THROUGH: ReadonlySet<string> = new Set(['battery', 'fuse', 'switch', 'diode']);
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
  /** La pieza tiene punta: pincha un globo. */
  readonly isSharp?: (id: EntityId) => boolean;
  /** Reglas físicas del laboratorio; si no, las normales. */
  readonly rules?: SimulationRules;
  /** Viento en un punto del mundo, en m/s; si falta, el mismo en todas partes. */
  readonly windAt?: (point: Vec3) => Vec3;
  /** Sopla en algún sitio, aunque no haga viento. */
  readonly isBlowing?: () => boolean;
  /** Pa que hay en un punto, si está dentro de una campana de vacío; si no, null. */
  readonly vacuumAt?: (point: Vec3) => number | null;
}

/** Lo último que se ha estropeado: una pieza o un cable. */
export type Failure =
  | {
      readonly entity: EntityId;
      /** °C, si ha sido por el calor. */ readonly celsius?: number;
      /** Se ha mojado con corriente. */ readonly wet?: boolean;
    }
  | { readonly cable: ConnectionId };

/**
 * Circuito de un mecanismo. Solo se vuelve a factorizar al accionar un mando o cuando una pieza
 * cambia de estado.
 *
 * Los enchufes dan su valor eficaz, como si fuera continua: a 50 Hz no cabría una onda en los pasos
 * de la simulación. La alterna que se ve es la del generador, que va a cámara lenta.
 */
export class Circuit {
  private readonly devices = new Map<EntityId, Device>();
  private readonly cables = new Map<ConnectionId, Cable>();
  /** Por donde pasa la corriente si se moja cada pieza. */
  private readonly puddles = new Map<EntityId, Branch>();
  private readonly wet = new Set<EntityId>();
  private readonly network: Network;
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
      if (!device) continue;
      this.devices.set(id, device);
      if (ports[0]) this.puddles.set(id, new Branch(ports[0]));
    }
    for (const [id, device] of this.devices)
      if (device instanceof Switchboard) device.batteries = this.batteriesOf(id);
    const branches = [
      ...[...this.devices.values()].flatMap(({ branches }) => branches),
      ...[...this.cables.values()].flatMap(({ wires }) => wires),
      ...this.puddles.values(),
    ];
    this.network = new Network(nodes.size, branches, LEAK);
  }

  /** Las baterías unidas a los bornes de batería de un cuadro, aunque haya un fusible en medio. */
  private batteriesOf(board: EntityId): Battery[] {
    const links = [...this.cables.values()].map(({ link }) => link);
    const found = new Set<EntityId>([board]);
    const pending = links.flatMap(({ a, b, terminals }) =>
      [a, b!].flatMap((id, i) =>
        id === board && terminals![i]!.startsWith('battery') ? [[a, b!][1 - i]!] : [],
      ),
    );
    for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
      const entity = this.parts.get(id)!;
      const kind = getPart(entity.type).electrical?.(entity.params).model.kind;
      if (found.has(id) || !kind || !THROUGH.has(kind)) continue;
      found.add(id);
      for (const { a, b } of links) if (a === id || b === id) pending.push(a === id ? b! : a);
    }
    return [...found].flatMap((id) => {
      const device = this.devices.get(id);
      return device instanceof Battery ? [device] : [];
    });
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

  /** Se le ha echado agua, o ya se ha secado. */
  setWet(id: EntityId, isWet: boolean): void {
    if (isWet) this.wet.add(id);
    else this.wet.delete(id);
  }

  /** El termostato de un horno pide corriente, o la corta. */
  setDemanded(id: EntityId, demanded: boolean): void {
    const device = this.devices.get(id);
    if (device instanceof Resistor) device.demanded = demanded;
  }

  setDetecting(id: EntityId, detecting: boolean): void {
    const device = this.devices.get(id);
    if (device instanceof SensorContact) device.detecting = detecting;
  }

  /** W/m² que le llegan a una placa solar. */
  setLight(id: EntityId, light: number): void {
    const device = this.devices.get(id);
    if (device instanceof Solar) device.light = light;
  }

  /** W que puede dar ahora un aerogenerador o una central. */
  setWatts(id: EntityId, watts: number): void {
    const device = this.devices.get(id);
    if (device instanceof WindSource) device.watts = watts;
  }

  /** Velocidad del eje de un motor. Si no mueve nada, `null`: gira libre. */
  /** T que cruzan la bobina de un rotor sin imanes. */
  setFlux(id: EntityId, flux: number): void {
    const device = this.devices.get(id);
    if (device instanceof MotorDevice) device.flux = flux;
  }

  setSpin(id: EntityId, spin: number | null): void {
    const device = this.devices.get(id);
    if (device instanceof MotorDevice) device.setSpin(spin);
  }

  step(dt: number): void {
    if (this.devices.size === 0) return;
    for (const device of this.devices.values()) device.prepare(dt);
    for (const cable of this.cables.values()) cable.prepare();
    for (const [id, puddle] of this.puddles) puddle.set(this.wet.has(id) ? 1 / SOAKED : 0);
    for (let round = 0; round < MAX_ROUNDS; round++) {
      this.solve();
      let changed = false;
      for (const device of this.devices.values()) changed = device.settle() || changed;
      if (!changed) break;
    }
    for (const [entity, device] of this.devices) {
      if (device.finish(dt)) this.failures.push({ entity });
    }
    for (const id of this.wet) this.shortOut(id);
    for (const [id, cable] of this.cables) if (cable.finish(dt)) this.failures.push({ cable: id });
  }

  /** Con poca tensión, el agua apenas molesta. Un enchufe no se estropea: ya salta él solo. */
  private shortOut(id: EntityId): void {
    const [device, puddle] = [this.devices.get(id), this.puddles.get(id)];
    if (!device || !puddle || device.fatigue.broken) return;
    const entity = this.parts.get(id)!;
    if (getPart(entity.type).electrical?.(entity.params).model.kind === 'supply') return;
    if (Math.abs(puddle.voltage) < DANGEROUS) return;
    device.fatigue.fail();
    this.failures.push({ entity: id, wet: true });
  }

  /** Lo que se ha estropeado desde la última vez que se preguntó. */
  takeFailures(): Failure[] {
    const { failures } = this;
    if (failures.length > 0) this.failures = [];
    return failures;
  }

  /** Rompe una pieza por algo de fuera, como el calor. */
  spoil(id: EntityId): void {
    this.devices.get(id)?.fatigue.fail();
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

  /** Pide vatios a un regulador. Devuelve la parte de su tensión que le llega; 0 sin cables. */
  askPower(id: EntityId, watts: number): number {
    const device = this.devices.get(id);
    if (!(device instanceof Regulator)) return 0;
    // Poco a poco: si no, a plena potencia la tensión y los motores se perseguirían.
    device.asked += (watts - device.asked) * 0.15;
    return device.share;
  }

  motorCommand(id: EntityId): MotorCommand {
    const device = this.devices.get(id);
    return device instanceof MotorDevice ? device.command : { speed: 0, gain: 0 };
  }

  /** Un motor con regulador: N·m que da si se le pide una parte `effort` de su par, de -1 a 1. */
  driveMotor(id: EntityId, effort: number, spin: number): number {
    const device = this.devices.get(id);
    // Aunque se haya puesto con el signo cambiado, un coche avanza hacia delante.
    return device instanceof MotorDevice
      ? Math.abs(device.drive(effort, spin)) * Math.sign(effort)
      : 0;
  }

  private solve(): void {
    if (!this.network.solve()) return;
    for (const device of this.devices.values()) {
      if (device instanceof MotorDevice) device.outside = this.outsideOf(device);
    }
  }

  /** Resistencia equivalente de Thévenin de todo lo que no es el motor. */
  private outsideOf({ branches: [{ nodes }], resistance }: MotorDevice): number {
    // Lo medido es la del motor en paralelo con la del resto.
    const total = this.network.resistanceBetween(nodes);
    const outside = (total * resistance) / (resistance - total);
    // Sin camino de vuelta solo queda la fuga de los nudos.
    return outside > 0 && outside < 0.1 / LEAK ? outside : Infinity;
  }
}
