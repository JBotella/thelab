import { Cholesky } from '@/core/cholesky';
import { distance } from '@/core/math';
import type { ConnectionId, ConnectionRecord } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import type { ElectricalModel, EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { cableEnd, controlOf, isCable, portOf, toWorld } from './terminals';

/** Ω·m del cobre. */
const COPPER = 1.72e-8;
/** Un cable nunca va del todo recto. */
const SLACK = 1.1;
/** Siemens a tierra en cada nudo: lo que no está conectado a nada también tiene solución. */
const LEAK = 1e-7;
/** Ω de un contacto cerrado. */
const CONTACT = 1e-3;
/** Por debajo de esta carga, la tensión de una batería cae hasta cero. */
const LOW_CHARGE = 0.1;
/** Parte de la tensión que pierde un transformador a plena carga. */
const TRANSFORMER_DROP = 0.05;
const MAX_MODE_CHANGES = 8;

/** Lo que se mide en dos bornes. */
export interface Measure {
  /** V entre el primer borne y el segundo. */
  readonly voltage: number;
  /** A que entran por el primero: negativa si la pieza alimenta al circuito. */
  readonly current: number;
}

export interface ElectricalReading extends Measure {
  /** De 0 a 1; solo las baterías. */
  readonly charge?: number;
  /** Solo los transformadores: lo que toman, siendo lo demás lo que entregan. */
  readonly input?: Measure;
}

/** Cómo empuja un motor: hacia `speed`, con `gain` N·m por cada rad/s que le falte. */
export interface MotorCommand {
  readonly speed: number;
  readonly gain: number;
}

type MotorModel = Extract<ElectricalModel, { kind: 'motor' }>;

interface Element {
  readonly id: EntityId;
  readonly model: ElectricalModel;
  /** Nudos de cada pareja de bornes. */
  readonly ports: readonly (readonly [number, number])[];
  /** Entre los bornes principales, en S, y corriente que introduce por el primero, en A. */
  conductance: number;
  injected: number;
  /** Transformador: tensión de salida por cada voltio de entrada. */
  ratio: number;
  /** Posición de su mando. */
  control: number;
  /** Fuente que ha llegado a su corriente máxima. */
  limited: boolean;
  /** Batería: culombios que le quedan. */
  charge: number;
  /** Motor: rad/s de su eje. */
  spin: number;
  /** Motor: resistencia del resto del circuito, vista desde sus bornes. */
  outside: number;
}

interface Wire {
  readonly ports: readonly [readonly [number, number]];
  readonly conductance: number;
}

/** V·s/rad, que equivale a N·m/A: une la parte eléctrica del motor con la mecánica. */
const motorConstant = ({ voltage, speed }: MotorModel) => voltage / speed;

/** Ω. Parado y a su tensión nominal, da su par máximo. */
const motorResistance = (model: MotorModel) =>
  Math.abs((motorConstant(model) * model.voltage) / model.torque);

const isUsable = (model: ElectricalModel) =>
  model.kind !== 'motor' || (Math.abs(model.speed) > 1e-3 && model.torque > 0);

/** Los bornes principales son los últimos: en un transformador, la salida. */
const mainPort = ({ ports }: Element) => ports[ports.length - 1]!;

/**
 * Circuito de un mecanismo, resuelto por análisis nodal. Todo se reduce a conductancias y fuentes
 * de corriente, así que la matriz es simétrica y solo se vuelve a factorizar si cambia una
 * conductancia: al accionar un mando o cuando una fuente llega a su límite.
 *
 * Las tensiones son valores eficaces: no distingue entre corriente continua y alterna.
 */
export class Circuit {
  private readonly elements = new Map<EntityId, Element>();
  /** Un cable de enchufe lleva dos hilos. */
  private readonly cables = new Map<ConnectionId, readonly Wire[]>();
  private readonly size: number;
  private factor: Cholesky | null = null;
  private potentials: Float64Array;

  constructor(
    entities: readonly EntityRecord[],
    connections: readonly ConnectionRecord[],
    private readonly parts = new Map(entities.map((entity) => [entity.id, entity])),
  ) {
    const nodes = new Map<string, number>();
    const wired = new Set<EntityId>();
    const nodeOf = (id: EntityId, terminal: string) => {
      const key = `${id}:${terminal}`;
      if (!nodes.has(key)) nodes.set(key, nodes.size);
      return nodes.get(key)!;
    };

    for (const link of connections) {
      const from = parts.get(link.a);
      const to = link.b === null ? undefined : parts.get(link.b);
      if (!isCable(link) || !link.terminals || !from || !to) continue;
      const [start, end] = link.terminals;
      const ends = [cableEnd(link, from, start), cableEnd(link, to, end)] as const;
      const ports = [portOf(from, start), portOf(to, end)] as const;
      if (!ends[0] || !ends[1] || !ports[0] || !ports[1]) continue;
      const length = distance(
        toWorld(from.transform, ends[0].point),
        toWorld(to.transform, ends[1].point),
      );
      const resistance = (COPPER * Math.max(length * SLACK, 0.01)) / (link.params.section! * 1e-6);
      const wire = (a: string, b: string): Wire => ({
        ports: [[nodeOf(from.id, a), nodeOf(to.id, b)]],
        conductance: 1 / resistance,
      });
      this.cables.set(
        link.id,
        link.kind === 'cord'
          ? [wire(ports[0][0].id, ports[1][0].id), wire(ports[0][1].id, ports[1][1].id)]
          : [wire(start, end)],
      );
      wired.add(from.id).add(to.id);
    }

    for (const { id, type, params } of entities) {
      const electrical = getPart(type).electrical?.(params);
      if (!electrical || !wired.has(id) || !isUsable(electrical.model)) continue;
      const { model, ports } = electrical;
      this.elements.set(id, {
        id,
        model,
        ports: ports.map(([a, b]) => [nodeOf(id, a.id), nodeOf(id, b.id)] as const),
        conductance: 0,
        injected: 0,
        ratio: 0,
        control: 0,
        limited: false,
        charge: model.kind === 'battery' ? model.capacity * 3600 : 0,
        spin: 0,
        outside: Infinity,
      });
    }
    this.size = nodes.size;
    this.potentials = new Float64Array(this.size);
  }

  /** La pieza tiene algún cable. */
  has(id: EntityId): boolean {
    return this.elements.has(id);
  }

  setControls(world: Pick<WorldDocument, 'controls'>): void {
    for (const element of this.elements.values()) {
      element.control = controlOf(world, this.parts.get(element.id)!);
    }
  }

  /** Velocidad del eje de un motor. Si no mueve nada, `null`: gira libre. */
  setSpin(id: EntityId, spin: number | null): void {
    const element = this.elements.get(id);
    if (element?.model.kind !== 'motor') return;
    element.spin = spin ?? this.voltageOf(mainPort(element)) / motorConstant(element.model);
  }

  step(dt: number): void {
    if (this.size === 0) return;
    // Una fuente puede pasar de mandar la tensión a mandar la corriente, y eso cambia al resto.
    for (let i = 0; i < MAX_MODE_CHANGES; i++) {
      this.solve();
      if (!this.updateLimits()) break;
    }
    for (const element of this.elements.values()) {
      if (element.model.kind !== 'battery') continue;
      const charge = element.charge + this.currentOf(element) * dt;
      element.charge = Math.min(element.model.capacity * 3600, Math.max(0, charge));
    }
  }

  readingOf(id: EntityId): ElectricalReading | null {
    const element = this.elements.get(id);
    if (!element) return null;
    const { model, charge, ports, ratio } = element;
    const main = { voltage: this.voltageOf(mainPort(element)), current: this.currentOf(element) };
    if (model.kind === 'battery') return { ...main, charge: charge / (model.capacity * 3600) };
    if (model.kind !== 'transformer') return main;
    const input = { voltage: this.voltageOf(ports[0]!), current: -ratio * main.current };
    return { ...main, input };
  }

  /** A que lleva un cable, sin importar el sentido. */
  cableCurrent(id: ConnectionId): number {
    const wires = this.cables.get(id) ?? [];
    return Math.max(
      0,
      ...wires.map(({ ports, conductance }) => Math.abs(this.voltageOf(ports[0]) * conductance)),
    );
  }

  /**
   * Incluye la resistencia del resto del circuito: así el motor físico ya cuenta con que su
   * tensión bajará al pedir más corriente, y no oscila.
   */
  motorCommand(id: EntityId): MotorCommand {
    const element = this.elements.get(id);
    if (element?.model.kind !== 'motor' || !Number.isFinite(element.outside)) {
      return { speed: 0, gain: 0 };
    }
    const { outside, model } = element;
    const constant = motorConstant(model);
    const supplied = this.voltageOf(mainPort(element)) + this.currentOf(element) * outside;
    return {
      speed: supplied / constant,
      gain: constant ** 2 / (motorResistance(model) + outside),
    };
  }

  private voltageOf([a, b]: readonly [number, number]): number {
    return this.potentials[a]! - this.potentials[b]!;
  }

  private currentOf(element: Element): number {
    const { ports, conductance, injected, ratio } = element;
    const supplied = ratio === 0 ? 0 : this.voltageOf(ports[0]!) * ratio;
    return (this.voltageOf(mainPort(element)) - supplied) * conductance - injected;
  }

  private describe(element: Element): Pick<Element, 'conductance' | 'injected' | 'ratio'> {
    const { model, control } = element;
    const source = (voltage: number, resistance: number) => ({
      conductance: 1 / resistance,
      injected: voltage / resistance,
      ratio: 0,
    });
    switch (model.kind) {
      case 'resistor':
        return source(0, model.resistance);
      case 'switch':
        return { conductance: control > 0 ? 1 / CONTACT : 0, injected: 0, ratio: 0 };
      case 'battery': {
        const level = element.charge / (model.capacity * 3600);
        return source(model.voltage * Math.min(1, level / LOW_CHARGE), model.resistance);
      }
      case 'supply':
        return element.limited
          ? { conductance: 0, injected: model.limit, ratio: 0 }
          : source(model.voltage ?? control, CONTACT);
      case 'transformer': {
        const resistance = (TRANSFORMER_DROP * Math.max(control, 1) ** 2) / model.power;
        return { conductance: 1 / resistance, injected: 0, ratio: control / model.input };
      }
      case 'motor':
        return source(motorConstant(model) * element.spin, motorResistance(model));
    }
  }

  private solve(): void {
    for (const element of this.elements.values()) {
      const { conductance, injected, ratio } = this.describe(element);
      if (conductance !== element.conductance || ratio !== element.ratio) this.factor = null;
      Object.assign(element, { conductance, injected, ratio });
    }
    const factor = (this.factor ??= this.factorize());
    const injected = new Float64Array(this.size);
    for (const element of this.elements.values()) {
      const [a, b] = mainPort(element);
      injected[a]! += element.injected;
      injected[b]! -= element.injected;
    }
    this.potentials = factor.solve(injected);
  }

  private factorize(): Cholesky {
    const { size } = this;
    const matrix = new Float64Array(size * size);
    for (let i = 0; i < size; i++) matrix[i * size + i] = LEAK;
    /**
     * Por `conductance` pasa una corriente proporcional a una combinación de tensiones. Sumar su
     * producto consigo misma mantiene la matriz simétrica y conserva la potencia.
     */
    const stamp = (weights: readonly (readonly [number, number])[], conductance: number) => {
      for (const [i, wi] of weights) {
        for (const [j, wj] of weights) matrix[i * size + j]! += conductance * wi * wj;
      }
    };
    for (const { ports, conductance, ratio } of this.elements.values()) {
      const [a, b] = ports[ports.length - 1]!;
      const [inA, inB] = ports[0]!;
      const input =
        ratio === 0
          ? []
          : ([
              [inA, -ratio],
              [inB, ratio],
            ] as const);
      stamp([[a, 1], [b, -1], ...input], conductance);
    }
    for (const wires of this.cables.values()) {
      for (const { ports, conductance } of wires) {
        const [a, b] = ports[0];
        stamp(
          [
            [a, 1],
            [b, -1],
          ],
          conductance,
        );
      }
    }
    const factor = new Cholesky(matrix, size);
    for (const element of this.elements.values()) {
      if (element.model.kind === 'motor') {
        element.outside = this.outsideOf(mainPort(element), element.model, factor);
      }
    }
    return factor;
  }

  /** Resistencia equivalente de Thévenin de todo lo demás. */
  private outsideOf([a, b]: readonly [number, number], model: MotorModel, factor: Cholesky) {
    const probe = new Float64Array(this.size);
    probe[a]! += 1;
    probe[b]! -= 1;
    const response = factor.solve(probe);
    // Lo medido es la del motor en paralelo con la del resto.
    const own = motorResistance(model);
    const total = response[a]! - response[b]!;
    const outside = (total * own) / (own - total);
    // Sin camino de vuelta solo queda la fuga de los nudos.
    return outside > 0 && outside < 0.1 / LEAK ? outside : Infinity;
  }

  private updateLimits(): boolean {
    let changed = false;
    for (const element of this.elements.values()) {
      const { model, control } = element;
      if (model.kind !== 'supply') continue;
      const limited = element.limited
        ? this.voltageOf(mainPort(element)) < (model.voltage ?? control)
        : -this.currentOf(element) > model.limit;
      if (limited !== element.limited) changed = true;
      element.limited = limited;
    }
    return changed;
  }
}
