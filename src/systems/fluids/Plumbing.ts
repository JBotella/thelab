import { distance, type Vec3 } from '@/core/math';
import type { ConnectionId, ConnectionRecord } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, HydraulicModel } from '@/entities/types';
import { lineEnd } from '@/systems/network/lines';
import { Branch, Network } from '@/systems/network/Network';
import { toWorld } from '@/systems/electricity/terminals';
import {
  createHydraulicDevice,
  Hydro,
  lossOf,
  NO_PUSH,
  Piston,
  Spout,
  Tank,
  Turbine,
  WATER,
  type HydraulicDevice,
  type HydraulicReading,
  type PistonCommand,
} from './devices';
import { Passage } from './Passage';

/** Pa·s del agua. */
const VISCOSITY = 1e-3;
/** Rozamiento de una tubería lisa, y lo que estorban sus dos extremos. */
const FRICTION = 0.02;
const ENDS_LOSS = 1.5;
/** Una tubería nunca va del todo recta. */
const SLACK = 1.1;
/** m³/s por Pa que pierde cada nudo: lo que no está conectado a nada también tiene solución. */
const LEAK = 1e-14;
const MAX_ROUNDS = 40;
/** m³/s por Pa que deja pasar un pistón que no lleva nada. */
const UNLOADED = 1e-3;

/** Busca el equilibrio de una red de tuberías. */
function settle(network: Network, passages: readonly Passage[]): void {
  for (let round = 0; round < MAX_ROUNDS; round++) {
    network.solve();
    let changed = false;
    for (const passage of passages) changed = passage.settle() || changed;
    if (!changed) break;
  }
}

/** Lo que la instalación necesita saber del resto del mundo en cada paso. */
export interface Surroundings {
  readonly gravity: number;
  /** Altura en el mundo de un punto de una pieza. */
  heightOf(entity: EntityRecord, point: Vec3): number;
  controlOf(entity: EntityRecord): number;
  /** Parte de su tensión nominal que recibe una pieza; null si no tiene cables. */
  supplyOf(entity: EntityRecord): number | null;
  /** m/s a los que avanza un cilindro, o rad/s de una turbina. */
  speedOf(entity: EntityRecord): number;
}

interface Member {
  readonly entity: EntityRecord;
  readonly device: HydraulicDevice;
  readonly model: HydraulicModel;
  readonly nodes: readonly number[];
  readonly mouths: readonly Vec3[];
  /** Punto que fija su altura: el fondo de un depósito o la punta de un caño. */
  readonly base: Vec3;
}

/** Agua que sale al aire. */
export interface Jet {
  readonly id: EntityId;
  readonly point: Vec3;
  /** m³/s */
  readonly flow: number;
}

/**
 * Tuberías de un mecanismo. Igual que un circuito, con presiones en lugar de tensiones. La presión
 * incluye la altura (ρ·g·y), así que el agua va sola de más arriba a más abajo.
 *
 * Las tuberías están siempre llenas: no se simula el aire de dentro.
 */
export class Plumbing {
  private readonly members = new Map<EntityId, Member>();
  private readonly pipes = new Map<ConnectionId, Passage>();
  private readonly network: Network;
  private readonly passages: readonly Passage[];
  /** Del último paso, para poder dar medidas. */
  private gravity = 0;
  private readonly heights = new Map<EntityId, number>();

  constructor(entities: readonly EntityRecord[], connections: readonly ConnectionRecord[]) {
    const parts = new Map(entities.map((entity) => [entity.id, entity]));
    const nodes = new Map<string, number>();
    const nodeOf = (id: EntityId, mouth: string) => {
      const key = `${id}:${mouth}`;
      if (!nodes.has(key)) nodes.set(key, nodes.size);
      return nodes.get(key)!;
    };
    for (const link of connections) {
      const [from, to] = [parts.get(link.a), parts.get(link.b ?? '')];
      if (link.kind !== 'pipe' || !link.terminals || !from || !to) continue;
      const [start, end] = link.terminals;
      const [first, last] = [lineEnd(link, from, start), lineEnd(link, to, end)];
      if (!first || !last) continue;
      const pipe = new Passage([nodeOf(from.id, start), nodeOf(to.id, end)]);
      // Por una boca pequeña no cabe una tubería mayor.
      const diameter = Math.min(link.params.diameter! / 1000, first.size * 2, last.size * 2);
      const straight = distance(
        toWorld(from.transform, first.point),
        toWorld(to.transform, last.point),
      );
      const length = Math.max(straight * SLACK, 0.01);
      pipe.set({
        linear: (128 * VISCOSITY * length) / (Math.PI * diameter ** 4),
        quadratic: lossOf(
          (Math.PI * diameter ** 2) / 4,
          (FRICTION * length) / diameter + ENDS_LOSS,
        ),
      });
      this.pipes.set(link.id, pipe);
    }
    const piped = new Set(nodes.keys());
    for (const entity of entities) {
      const hydraulic = getPart(entity.type).hydraulic?.(entity.params);
      if (!hydraulic) continue;
      const { mouths, model, base } = hydraulic;
      const own = mouths.map(({ id }) => nodeOf(entity.id, id));
      const connected = mouths.map(({ id }) => piped.has(`${entity.id}:${id}`));
      this.members.set(entity.id, {
        entity,
        model,
        device: createHydraulicDevice(model, own, connected),
        nodes: own,
        mouths: mouths.map(({ position }) => position),
        base: base ?? mouths[0]!.position,
      });
    }
    const devices = [...this.members.values()].map(({ device }) => device);
    this.passages = [...this.pipes.values(), ...devices.flatMap(({ passages }) => passages)];
    this.network = new Network(
      nodes.size,
      [...this.passages.map(({ branch }) => branch), ...devices.flatMap(({ extra }) => extra)],
      LEAK,
    );
  }

  step(dt: number, world: Surroundings): void {
    if (this.members.size === 0) return;
    const { gravity } = world;
    this.gravity = gravity;
    const prepared = [...this.members.values()].map((member) => {
      const { entity } = member;
      const conditions = {
        dt,
        gravity,
        heights: member.mouths.map((mouth) => world.heightOf(entity, mouth)),
        base: world.heightOf(entity, member.base),
        control: world.controlOf(entity),
        supply: world.supplyOf(entity),
        speed: world.speedOf(entity),
      };
      this.heights.set(entity.id, conditions.heights[0]!);
      member.device.prepare(conditions);
      return { device: member.device, conditions };
    });
    settle(this.network, this.passages);
    for (const { device, conditions } of prepared) device.finish?.(conditions, this.network);
  }

  readingOf(id: EntityId): HydraulicReading | null {
    const member = this.members.get(id);
    if (!member) return null;
    const { device, model, nodes } = member;
    const weight = WATER * this.gravity;
    if (device instanceof Tank && model.kind === 'tank') {
      const { flow, level, volume } = device;
      return { flow, level, volume, pressure: weight * level * model.height };
    }
    // De una bomba interesa la de salida; de lo demás, la de entrada.
    const node = nodes[model.kind === 'pump' ? 1 : 0]!;
    const pressure = this.network.potentialOf(node) - weight * (this.heights.get(id) ?? 0);
    const power = device instanceof Turbine ? device.power : undefined;
    const available = device instanceof Hydro ? device.power : undefined;
    return { flow: device.flow, pressure, power, available };
  }

  /** Las centrales de agua, y los W de corriente que puede dar cada una. */
  get plants(): (readonly [EntityId, number])[] {
    return [...this.members].flatMap(([id, { device }]) =>
      device instanceof Hydro ? [[id, device.power] as const] : [],
    );
  }

  /** De 0 a 1; null si no es un depósito. */
  levelOf(id: EntityId): number | null {
    const device = this.members.get(id)?.device;
    return device instanceof Tank ? device.level : null;
  }

  /** Echa agua en un depósito por arriba. */
  pour(id: EntityId, volume: number): void {
    const device = this.members.get(id)?.device;
    if (device instanceof Tank) device.pour(volume);
  }

  /** m³ que aparta lo que flota o se hunde en un depósito. */
  displace(id: EntityId, volume: number): void {
    const device = this.members.get(id)?.device;
    if (device instanceof Tank) device.displace(volume);
  }

  /** m³/s que lleva una tubería, de `a` a `b`. */
  pipeFlow(id: ConnectionId): number {
    return this.pipes.get(id)?.flow ?? 0;
  }

  /** Puntos por los que sale agua al aire, respecto a su pieza. */
  get jets(): Jet[] {
    return [...this.members].flatMap(([id, { device, base }]) =>
      device instanceof Spout && device.flow > 1e-6 ? [{ id, point: base, flow: device.flow }] : [],
    );
  }

  /**
   * m/s a los que saldría un cilindro si no llevara nada; con el agua cortada, ninguno. Parado no
   * se puede saber por su presión: es la misma con la válvula abierta que recién cerrada. Se prueba
   * en una copia de la instalación.
   */
  freeSpeed(id: EntityId): number {
    const piston = this.members.get(id)?.device;
    if (!(piston instanceof Piston)) return 0;
    const passages = this.passages.map((passage) => passage.clone());
    const branches = passages.map(({ branch }) => branch);
    for (const { device } of this.members.values()) {
      for (const { nodes, conductance, injected } of device.extra) {
        const branch = new Branch(nodes);
        if (device !== piston) branch.set(conductance, injected);
        branches.push(branch);
      }
    }
    const through = new Branch(piston.extra[0].nodes);
    through.set(UNLOADED);
    settle(new Network(this.network.size, [...branches, through], LEAK), passages);
    return through.current / piston.area;
  }

  pistonCommand(id: EntityId): PistonCommand {
    const device = this.members.get(id)?.device;
    return device instanceof Piston || device instanceof Turbine ? device.command : NO_PUSH;
  }
}
