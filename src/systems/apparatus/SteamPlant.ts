import { clamp } from '@/core/math';
import { KELVIN, saturation } from '@/systems/gases/pressure';
import { Apparatus, type ApparatusReading, type ModelOf, type Surroundings } from './types';

/** J/(L·°C) del agua y de la caldera que la lleva. */
const HEAT = 5000;
/** W que pierde la caldera por cada °C, en una de serie, que lleva un quemador de tantos W. */
const LOSS = 0.4;
const STANDARD = 8000;
/** °C que el condensador está por encima del aire. */
const COLD = 15;
/** Parte de lo que permite el calor (Carnot) que consigue una pequeña como esta. */
const REACHES = 0.55;
/** Parte de su presión de trabajo con la que da toda su potencia. */
const KNEE = 0.7;
/** Parte del vapor que pasa aunque no se le pida corriente: mantiene la turbina girando. */
const IDLE = 0.03;
/** J por kg de gas, lo que llega de ellos al agua, y kg de CO₂ por kg de gas. */
const GAS = 50e6;
const BOILER = 0.9;
const CARBON = 2.75;
/** rad/s de su eje a toda presión: más deprisa no se vería girar. */
const SPIN = 22;

/**
 * Central de vapor: el fuego hierve el agua, el vapor mueve la turbina y el condensador lo vuelve a
 * hacer agua. El regulador deja pasar solo el vapor que pide la corriente, y el quemador baja al
 * llegar a la presión de trabajo.
 */
export class SteamPlant extends Apparatus<ModelOf<'steamPlant'>> {
  private celsius = this.model.celsius;
  /** Pa por encima de los de fuera. */
  private gauge = 0;
  private given = 0;
  private efficiency: number | null = null;
  private burned = 0;
  private status: string | undefined;
  /** De 0 a 1: lo que arde. */
  fire = 0;
  /** rad que ha girado su eje. */
  angle = 0;

  step(dt: number, world: Surroundings): void {
    const { burner, litres, limit, power } = this.model;
    const { entity } = this;
    if (!world.isActive(entity.id)) {
      this.fire = 0;
      return;
    }
    const { air, temperature } = world.rules;
    const work = limit * 1e5;
    this.gauge = Math.max(0, saturation(this.celsius) - world.airPressure);
    const share = this.gauge / work;
    // El regulador del quemador lo baja poco a poco al acercarse a su presión.
    const room = clamp((0.98 - share) / 0.08, 0, 1);
    this.fire = air > 0 ? (world.controlOf(entity) / 100) * room : 0;

    const [hot, cold] = [this.celsius + KELVIN, temperature + COLD + KELVIN];
    const useful = REACHES * Math.max(0, 1 - cold / hot);
    const steam = burner * Math.min(1, share / KNEE);
    const most = Math.min(power, steam * useful);
    world.generate(entity.id, most);

    const reading = world.readingOf(entity.id);
    this.given = reading ? Math.max(0, -reading.voltage * reading.current) : 0;
    const asked = most > 0 ? Math.min(1, this.given / most) : 0;
    const idle = steam * IDLE;
    const used = useful > 0 ? Math.max(idle, (most * asked) / useful) : 0;
    this.efficiency = this.given > 1 && used > 0 ? this.given / (used / BOILER) : null;
    const lost = LOSS * (burner / STANDARD) * (this.celsius - temperature);
    this.celsius += ((burner * this.fire - used - lost) * dt) / (litres * HEAT);
    this.burned += (burner * this.fire * dt) / BOILER / GAS;
    this.angle += SPIN * Math.sqrt(Math.min(1, share)) * dt;
    this.status =
      air > 0
        ? this.gauge <= 0
          ? 'Calentando el agua'
          : share < KNEE && this.fire > 0.9
            ? 'Subiendo la presión'
            : undefined
        : 'Sin aire, el fuego no arde';
  }

  get reading(): ApparatusReading {
    const { status, efficiency, burned } = this;
    return {
      quantities: [
        { key: 'power', label: 'Entrega', value: this.given, unit: 'W', digits: 3 },
        { key: 'pressure', label: 'Presión', value: this.gauge / 1e5, unit: 'bar', digits: 3 },
        { key: 'celsius', label: 'Vapor', value: this.celsius, unit: '°C', digits: 3 },
        {
          key: 'efficiency',
          label: 'Aprovecha',
          value: efficiency === null ? null : efficiency * 100,
          unit: '%',
          digits: 3,
        },
        { key: 'fuel', label: 'Gas quemado', value: burned * 1000, unit: 'g', digits: 3 },
        { key: 'carbon', label: 'CO₂', value: burned * CARBON * 1000, unit: 'g', digits: 3 },
      ],
      ...(status ? { status } : {}),
    };
  }
}
