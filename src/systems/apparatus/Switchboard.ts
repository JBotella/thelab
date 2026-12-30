import { dampFactor } from '@/core/math';
import type { BoardFlows } from '@/systems/electricity/devices';
import { Apparatus, type ApparatusReading, type ModelOf, type Surroundings } from './types';

/** s entre dos puntos de la gráfica, y los que caben. */
const EVERY = 2;
const SLOTS = 150;
/** s que tarda en asentarse lo que marca: sin ello, el tiempo que queda bailaría. */
const SETTLE = 0.6;
/** W por debajo de los que la batería ni sube ni baja. */
const IDLE = 0.5;
const FULL = 0.999;
/** W por debajo de los que una salida no está alimentando nada. */
const SERVED = 1;

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const list = (names: readonly number[]) =>
  names.length === 1 ? `la salida ${names[0]}` : `las salidas ${names.join(' y ')}`;

/** La pantalla de un cuadro eléctrico: lo que se produce, lo que se gasta y lo que queda. */
export class Switchboard extends Apparatus<ModelOf<'switchboard'>> {
  private flows: BoardFlows | null = null;
  private charging = 0;
  private produced = 0;
  private consumed = 0;
  /** h del cielo que lleva la salida 1 dando corriente sin cortes. */
  private served = 0;
  private wait = 0;
  private history: (readonly [number, number])[] = [];

  step(dt: number, world: Surroundings): void {
    const { id } = this.entity;
    const reading = world.isActive(id) ? world.readingOf(id) : null;
    this.flows = reading?.board ?? null;
    const isServed = this.flows !== null && this.flows.on[0]! && this.flows.loads[0]! > SERVED;
    this.served = isServed ? this.served + (dt * Math.max(1, world.rules.pace)) / 3600 : 0;
    if (!this.flows) return;
    const made = sum(this.flows.sources);
    const spent = sum(this.flows.loads);
    this.charging += (made - spent - this.charging) * dampFactor(1 / SETTLE, dt);
    this.produced += (made * dt) / 3600;
    this.consumed += (spent * dt) / 3600;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait += EVERY;
    this.history = [...this.history, [made, spent] as const].slice(-SLOTS);
  }

  private statusOf({ stored, on, waiting }: BoardFlows): string | undefined {
    if (!stored) return 'Sin batería: solo hay corriente mientras haya sol o viento';
    const cut = on.flatMap((has, i) => (has || (waiting && i === 2) ? [] : [i + 1]));
    if (cut.length > 0) return `Queda poca batería: ha cortado ${list(cut)}`;
    if (stored.now / stored.full > FULL && this.charging > IDLE)
      return `Batería llena: sobran ${Math.round(this.charging)} W`;
    return undefined;
  }

  get reading(): ApparatusReading {
    const { flows, charging, produced, consumed, history } = this;
    const stored = flows?.stored ?? null;
    const level = stored && stored.now / stored.full;
    const status = flows ? this.statusOf(flows) : 'Únelo con cables y ponlo en marcha';
    const room = stored && (charging > 0 ? stored.full - stored.now : stored.now);
    return {
      quantities: [
        { key: 'made', label: 'Produce', value: flows && sum(flows.sources), unit: 'W' },
        { key: 'spent', label: 'Gasta', value: flows && sum(flows.loads), unit: 'W' },
        { key: 'level', label: 'Batería', value: level === null ? null : level * 100, unit: '%' },
        { key: 'produced', label: 'Producido', value: produced, unit: 'Wh' },
        { key: 'consumed', label: 'Gastado', value: consumed, unit: 'Wh' },
        { key: 'served', label: 'Salida 1 sin cortes', value: this.served, unit: 'h' },
      ],
      ...(status ? { status } : {}),
      ...(flows && {
        balance: {
          sources: flows.sources,
          loads: flows.loads,
          on: flows.on,
          waiting: flows.waiting,
          level,
          left:
            room !== null && room > 0 && Math.abs(charging) > IDLE
              ? (room / Math.abs(charging)) * 3600
              : null,
          charging,
          history,
          span: EVERY * SLOTS,
          slots: SLOTS,
        },
      }),
    };
  }
}
